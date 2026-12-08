#!/usr/bin/env node
import {reviewEnv,chatJson} from './lib.mjs'
import {providerConfig,runMeaningBatch} from './meaning-runner.mjs'
const args=process.argv.slice(2),option=(name,fallback)=>{const at=args.indexOf('--'+name);return at<0?fallback:args[at+1]}
const env=reviewEnv();if(option('model'))env.REVIEW_MODEL=option('model')
const base=env.WORKSTATION_URL||'http://127.0.0.1:5173'
if(!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(base))throw new Error('A local workstation origin is required.')
const maxJobs=Number(option('max-jobs','2')),maxChars=Number(option('max-input-chars','20000')),maxTokens=Number(option('max-output-tokens','3000'))
if(!args.includes('--execute')){console.log(JSON.stringify({mode:'configuration-check-only',...providerConfig(env),maxJobs,maxChars,maxTokens,providerCalls:0},null,2));process.exit(0)}
async function post(route,body){const r=await fetch(base+'/__review/workflow/'+route,{method:'POST',headers:{'content-type':'application/json','x-review-passphrase':env.REVIEW_PASSPHRASE||'local-review'},body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});const value=await r.json();if(!r.ok)throw new Error(value.error||`HTTP ${r.status}`);return value}
const store={claim:(kinds,worker,scope)=>post('claim',{kinds,worker,scope}),heartbeat:(id,lease)=>post('heartbeat',{id,lease}),complete:(id,lease,result,error)=>post('complete',{id,lease,result,error}),assess:(evidenceIds,stage)=>post('assess',{evidenceIds,stage})}
const controller=new AbortController();process.once('SIGINT',()=>controller.abort());process.once('SIGTERM',()=>controller.abort())
try{const result=await runMeaningBatch({store,chat:chatJson,env,maxJobs,maxChars,maxTokens,secondOpinion:!args.includes('--no-secondary'),evidenceIds:option('evidence-id')?[option('evidence-id')]:undefined,signal:controller.signal});console.log(JSON.stringify(result,null,2));if(result.failed)process.exitCode=1}catch(error){console.error(String(error));process.exitCode=1}
