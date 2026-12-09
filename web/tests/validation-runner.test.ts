import test from 'node:test'
import assert from 'node:assert/strict'
import {openWorkstation} from '../workstation-store.mjs'
import {runMeaningBatch,validateAssessment,providerConfig} from '../../dataset/agents/meaning-runner.mjs'
import {createValidationController} from '../validation-controller.mjs'
const env={REVIEW_API_KEY:'test-secret',REVIEW_API_BASE:'https://provider.invalid/v1',REVIEW_MODEL:'judge-a',REVIEW_SECONDARY_MODEL:'judge-b'}
const assessment=()=>({verdict:'no-issue-detected',severity:'none',notes:'Meaning appears preserved.',languageCompetence:'adequate',errors:[],dimensions:Object.fromEntries(['meaning','omissions','additions','negation','entities','numbers','register'].map(key=>[key,'preserved']))})
function setup(){const store=openWorkstation(':memory:');store.importBatch('test',[{original:'Hello',translation:'Xin chào',from:'en',to:'vi'}]);const id=store.snapshot().evidence[0].id;store.assess([id]);return {store,id}}
test('bounded live workflow runs distinct blind judges, records usage and never grants human approval',async()=>{
 const {store,id}=setup(),calls:any[]=[]
 const result=await runMeaningBatch({store,env,maxJobs:2,evidenceIds:[id],chat:async(input:any)=>{calls.push(input);return {model:input.model,data:{...assessment(),notes:calls.length===1?'private-primary-rationale':'Independent second opinion'},usage:{prompt_tokens:100,completion_tokens:50,total_tokens:150},finishReason:'stop'}}})
 assert.equal(result.completed,2);assert.equal(result.providerCalls,2);assert.equal(result.usage.total_tokens,300)
 assert.deepEqual(calls.map(row=>row.model),['judge-a','judge-b']);assert.ok(!calls[1].user.includes('private-primary-rationale'))
 const snapshot=store.snapshot();assert.equal(snapshot.decisions.length,0);assert.equal(snapshot.releases.length,0)
 const judged=snapshot.evidence.filter((row:any)=>row.data.kind==='meaning');assert.equal(judged.length,2);assert.ok(judged.every((row:any)=>row.data.result.requiresHumanReview))
 store.close()
})
test('invalid or contradictory provider assessments cannot become confident passes',async()=>{
 assert.throws(()=>validateAssessment({...assessment(),verdict:'approved'}),/schema/)
 assert.equal(validateAssessment({...assessment(),languageCompetence:'uncertain'}).verdict,'uncertain')
 assert.equal(validateAssessment({...assessment(),severity:'major'}).verdict,'uncertain')
 const {store}=setup();const result=await runMeaningBatch({store,env,maxJobs:2,chat:async()=>({data:{verdict:'approved'}})})
 assert.equal(result.failed,1);assert.equal(result.providerCalls,1);assert.equal(store.snapshot().jobs[0].state,'failed');assert.equal(store.snapshot().evidence.filter((row:any)=>row.data.kind==='meaning').length,0);const source=store.snapshot().evidence.find((row:any)=>row.data.kind==='imported-translation').id;assert.equal(store.assess([source]).count,0);assert.equal(store.assess([source],'secondary').count,0);store.close()
})
test('input budget, model isolation and cancellation prevent unbounded calls and preserve failed jobs',async()=>{
 const {store}=setup();let calls=0
 const result=await runMeaningBatch({store,env,maxJobs:1,maxChars:100,chat:async()=>{calls++;return {data:assessment()}}})
 assert.equal(calls,0);assert.equal(result.failed,1);store.close()
 const next=setup(),abort=new AbortController()
 const stopped=runMeaningBatch({store:next.store,env,maxJobs:2,signal:abort.signal,chat:async({signal}:any)=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});abort.abort()})})
 const summary=await stopped;assert.equal(summary.stopped,true);assert.equal(summary.providerCalls,1);assert.equal(next.store.snapshot().jobs[0].state,'failed');next.store.close()
})
test('scope never consumes other evidence, and configuration/status never exposes the key',async()=>{
 const {store,id}=setup();store.importBatch('other',[{original:'Other',translation:'Khác',from:'en',to:'vi'}]);const other=store.snapshot().evidence.find((row:any)=>row.id!==id).id;store.assess([other])
 await runMeaningBatch({store,env,maxJobs:1,evidenceIds:[id],secondOpinion:false,chat:async()=>({data:assessment()})})
 assert.equal(store.snapshot().jobs.find((row:any)=>row.payload.evidenceId===other).state,'queued')
 const controller=createValidationController({store,env,chat:async()=>({data:assessment()})});assert.ok(!JSON.stringify(controller.status()).includes('test-secret'));assert.equal(providerConfig({...env,REVIEW_SECONDARY_MODEL:'judge-a'}).ready,false);assert.ok(!JSON.stringify(providerConfig({...env,REVIEW_MODEL:'gsk_hidden_credential'})).includes('gsk_hidden_credential'))
 assert.throws(()=>controller.start({maxJobs:51}),/1–50/);assert.equal(controller.status().run.state,'idle');controller.close();store.close()
})

test('transient errors retry at most once and retain attempt counts',async()=>{
 const {store}=setup();let calls=0
 const result=await runMeaningBatch({store,env,maxJobs:1,chat:async()=>{calls++;if(calls===1)throw Object.assign(new Error('rate limit'),{status:429,retryAfter:0.001});return {data:assessment(),usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}}}})
 assert.equal(calls,2);assert.equal(result.providerCalls,2);assert.equal(result.completed,1)
 assert.equal(store.snapshot().evidence.find((row:any)=>row.data.kind==='meaning').data.result.providerAttempts,2);store.close()
})

test('provider authentication failures never echo response bodies or credential values',async()=>{
 const {chatJson}=await import('../../dataset/agents/lib.mjs'),original=globalThis.fetch
 globalThis.fetch=async()=>new Response('Incorrect API key: test-secret',{status:401})
 try{await assert.rejects(chatJson({system:'JSON',user:'test',model:'judge-a',apiKey:'test-secret',apiBase:'https://provider.invalid/v1'}),(error:any)=>error.status===401&&!String(error).includes('test-secret'))}finally{globalThis.fetch=original}
})

import {meaningSummary} from '../src/validation-summary'
test('review summaries flag disagreement and exclude stale or same-model second opinions',()=>{
 const primary={id:'primary',created:'2026-12-08T02:00:00Z',data:{kind:'meaning',payload:{evidenceId:'source',stage:'primary'},result:{model:'a',verdict:'revise',severity:'major'}}}
 const second={id:'secondary',created:'2026-12-08T03:00:00Z',data:{kind:'meaning',payload:{evidenceId:'source',stage:'secondary',primaryModel:'a',primaryEvidenceId:'primary'},result:{model:'b',verdict:'no-issue-detected',severity:'none'}}}
 assert.match(meaningSummary([primary,second],'source').label,/disagreement/)
 assert.equal(meaningSummary([primary,{...second,data:{...second.data,payload:{...second.data.payload,primaryEvidenceId:'older'}}}],'source').secondary,undefined)
 assert.equal(meaningSummary([primary,{...second,data:{...second.data,result:{...second.data.result,model:'a'}}}],'source').secondary,undefined)
})

test('blank translations are technical failures and never enter paid/provider meaning review',()=>{
 const store=openWorkstation(':memory:');store.importBatch('blank',[{original:'Hello',translation:'   ',from:'en',to:'vi'}]);assert.equal(store.assess(store.snapshot().evidence.map((row:any)=>row.id)).count,0);store.close()
})

test('explicit stop is displayed as stopped and retains the interrupted job for manual retry',async()=>{
 const {store}=setup();let ready!:()=>void;const started=new Promise<void>(resolve=>{ready=resolve})
 const controller=createValidationController({store,env,chat:async({signal}:any)=>new Promise((_,reject)=>{signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});ready()})})
 controller.start({maxJobs:1});await started;controller.stop();await new Promise(resolve=>setImmediate(resolve))
 assert.equal(controller.status().run.state,'stopped');assert.equal(store.snapshot().jobs[0].state,'failed');controller.close();store.close()
})

test('guided start queues a missing second opinion for an already assessed source',async()=>{
 const {store,id}=setup()
 await runMeaningBatch({store,env,maxJobs:1,evidenceIds:[id],secondOpinion:false,chat:async(input:any)=>({model:input.model,data:assessment(),finishReason:'stop'})})
 const calls:string[]=[]
 const controller=createValidationController({store,env,chat:async(input:any)=>{calls.push(input.model);return {model:input.model,data:assessment(),finishReason:'stop'}}})
 controller.start({evidenceIds:[id],maxJobs:2,secondOpinion:true})
 for(let i=0;i<100&&controller.status().run.state==='running';i++)await new Promise(resolve=>setTimeout(resolve,5))
 assert.deepEqual(calls,['judge-b']);assert.equal(store.snapshot().decisions.length,0);controller.close();store.close()
})
