import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
// @ts-expect-error private dev-server module
import { openWorkstation } from '../workstation-store.mjs'

test('jobs survive restart and stale workers cannot submit',()=>{
 const dir=mkdtempSync(join(tmpdir(),'workstation-'));const path=join(dir,'store.sqlite');let s=openWorkstation(path)
 try {const j=s.enqueue('draft',{seed:'A sentence'});s.close();s=openWorkstation(path)
 assert.equal(s.snapshot().jobs[0].id,j.id);assert.equal(s.claim(['critic'],'critic').job,null)
 const c=s.claim(['draft'],'draft-1').job;assert.equal(c.attempt,1);assert.equal(s.claim(['draft'],'draft-2').job,null)
 assert.throws(()=>s.complete(j.id,'wrong',{}),/lease/);s.action(j.id,'cancel');assert.throws(()=>s.complete(j.id,c.lease,{}),/lease/);assert.equal(s.snapshot().evidence.length,0)
 }finally{s.close();rmSync(dir,{recursive:true})}
})
test('imports deduplicate, failed translations skip meaning checks, releases require current human acceptance',()=>{
 const s=openWorkstation(':memory:');try {
 const entries=[{original:'Hello',translation:'Xin chào',from:'en',to:'vi',model:'test'},{original:'Failed',translation:null,from:'en',to:'vi',error:'OOM'}]
 const a=s.importBatch('sample',entries);assert.equal(s.importBatch('again',entries).id,a.id)
 const ids=s.snapshot().evidence.map((e:any)=>e.id);assert.equal(s.assess(ids).count,1);assert.equal(s.assess(ids).count,0)
 const j=s.claim(['meaning'],'critic').job
 assert.throws(()=>s.complete(j.id,j.lease,{worker:'critic',model:'test',revision:'v1',verdict:'approved',notes:'OK'}),/verdict/)
 s.complete(j.id,j.lease,{worker:'critic',model:'test',revision:'v1',verdict:'no-issue-detected',notes:'Meaning preserved'})
 assert.throws(()=>s.release('candidate',ids),/human/)
 for(const id of ids)s.decide(id,'accepted','Developer','Checked individually')
 s.release('candidate',ids);assert.equal(s.snapshot().releases.length,1)
 s.decide(ids[0],'rejected','Developer','Correction');assert.throws(()=>s.release('new',ids),/human/);assert.equal(s.snapshot().decisions.length,3)
 }finally{s.close()}
})
test('invalid imports roll back and failed jobs require explicit retry',()=>{
 const s=openWorkstation(':memory:');try {
 assert.throws(()=>s.importBatch('bad',[{original:'x',from:'en',to:'vi',translation:null}]),/error/);assert.equal(s.snapshot().batches.length,0)
 const j=s.enqueue('draft',{seed:'x'});s.action(j.id,'pause');assert.equal(s.claim(['draft'],'worker').job,null)
 s.action(j.id,'resume');const c=s.claim(['draft'],'worker').job;s.complete(j.id,c.lease,undefined,'Provider unavailable')
 assert.equal(s.snapshot().jobs[0].state,'failed');s.action(j.id,'retry');assert.equal(s.claim(['draft'],'worker').job.attempt,2)
 }finally{s.close()}
})
test('browser evaluation requires one output per frozen case',()=>{
 const s=openWorkstation(':memory:');try {
 s.enqueue('browser-evaluation',{from:'en',to:'vi',model:'checkpoint',revision:'hash',testSet:'frozen-v1',deviceProfile:'Safari',route:'model-only',cases:[{original:'Where?'}]})
 const c=s.claim(['browser-evaluation'],'browser').job
 assert.throws(()=>s.complete(c.id,c.lease,{worker:'browser',model:'checkpoint',revision:'hash',outputs:[]}),/per frozen case/)
 s.complete(c.id,c.lease,{worker:'browser',model:'checkpoint',revision:'hash',outputs:[{translation:'Ở đâu?'}]});assert.equal(s.snapshot().evidence.find((row:any)=>row.data.kind==='browser-evaluation').data.payload.route,'model-only')
 }finally{s.close()}
})

test('expired worker leases requeue, full exports preserve immutable evidence and audit',()=>{
 const dir=mkdtempSync(join(tmpdir(),'workstation-'));const path=join(dir,'store.sqlite');const s=openWorkstation(path)
 try {
 const job=s.enqueue('draft',{seed:'x'});const first=s.claim(['draft'],'one').job
 // Simulate a worker process that disappeared before heartbeating.
 const admin=new DatabaseSync(path);admin.prepare('UPDATE jobs SET lease_until=0 WHERE id=?').run(job.id);admin.close()
 assert.equal(s.snapshot().jobs[0].state,'queued');const second=s.claim(['draft'],'two').job
 assert.throws(()=>s.complete(job.id,first.lease,{}),/lease/)
 s.complete(job.id,second.lease,{worker:'two',model:'draft-model',revision:'v1',card:{en:'Hello',vi:'Xin chào',zh:'你好'}})
 const exported=s.snapshot(true);assert.equal(exported.evidence.length,1);assert.ok(exported.audit.length>=4)
 assert.throws(()=>s.complete(job.id,second.lease,{}),/lease/)
 }finally{s.close();rmSync(dir,{recursive:true})}
})

test('second opinions are separate jobs and require a completed primary assessment',()=>{
 const s=openWorkstation(':memory:');try {
 s.importBatch('Spanish sample',[{original:'Where is the station?',translation:'¿Dónde está la estación?',from:'en',to:'es'}])
 const id=s.snapshot().evidence[0].id
 assert.equal(s.assess([id],'secondary').count,0)
 assert.equal(s.assess([id]).count,1)
 const primary=s.claim(['meaning'],'primary').job
 s.complete(primary.id,primary.lease,{worker:'primary',model:'judge-a',revision:'v1',verdict:'no-issue-detected',notes:'Fixture assessment, not a native review.'})
 assert.equal(s.assess([id],'secondary').count,1);assert.equal(s.assess([id],'secondary').count,0)
 const secondary=s.claim(['meaning'],'secondary').job
 assert.equal(secondary.payload.stage,'secondary');assert.equal(secondary.payload.primaryModel,'judge-a')
 assert.equal(secondary.payload.entry.to,'es');assert.equal(secondary.payload.screen.meaning,'not-assessed')
 assert.throws(()=>s.complete(secondary.id,secondary.lease,{worker:'secondary',model:'judge-a',revision:'v1',verdict:'no-issue-detected',notes:'Same judge'}),/different model/)
 assert.throws(()=>s.release('unreviewed',[id]),/human/)
 }finally{s.close()}
})
