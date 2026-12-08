import { screenTranslation, qualityPolicyVersion } from '../dataset/evaluation/checks.mjs'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID, createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

const now = () => new Date().toISOString()
const json = value => JSON.stringify(value)
const hash = value => createHash('sha256').update(json(value)).digest('hex')
function requireText(value, label, max = 20000) {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error(`${label} is required (maximum ${max} characters).`)
  return value.trim()
}
export function openWorkstation(path) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`PRAGMA journal_mode=WAL; PRAGMA foreign_keys=ON;
    CREATE TABLE IF NOT EXISTS jobs(id TEXT PRIMARY KEY, kind TEXT NOT NULL, state TEXT NOT NULL, payload TEXT NOT NULL, created TEXT NOT NULL, updated TEXT NOT NULL, attempt INTEGER NOT NULL DEFAULT 0, lease TEXT, lease_until INTEGER, error TEXT);
    CREATE TABLE IF NOT EXISTS evidence(id TEXT PRIMARY KEY, job_id TEXT, data TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS batches(id TEXT PRIMARY KEY, name TEXT NOT NULL, fingerprint TEXT UNIQUE NOT NULL, data TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS decisions(id TEXT PRIMARY KEY, evidence_id TEXT NOT NULL REFERENCES evidence(id), action TEXT NOT NULL, reviewer TEXT NOT NULL, notes TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS releases(id TEXT PRIMARY KEY, name TEXT NOT NULL, evidence_ids TEXT NOT NULL, created TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY, event TEXT NOT NULL, data TEXT NOT NULL, created TEXT NOT NULL);`)
  function audit(event, data) { db.prepare('INSERT INTO audit(event,data,created) VALUES(?,?,?)').run(event,json(data),now()) }
  function transaction(work) { db.exec('BEGIN IMMEDIATE'); try { const value=work(); db.exec('COMMIT'); return value } catch(e) { db.exec('ROLLBACK'); throw e } }
  function recover() { db.prepare("UPDATE jobs SET state='queued',lease=NULL,lease_until=NULL,updated=?,error='Worker lease expired; queued for retry.' WHERE state='running' AND lease_until < ?").run(now(),Date.now()) }
  function enqueue(kind,payload) {
    if (!['draft','critic','meaning','browser-evaluation'].includes(kind)) throw new Error('Unknown job kind.')
    if (kind==='draft') requireText(payload.seed,'Seed')
    if (kind==='critic') { requireText(payload.queueId,'Queue ID'); if (!payload.card) throw new Error('Card snapshot is required.') }
    if (kind==='browser-evaluation') {
      for (const field of ['from','to','model','revision','testSet','deviceProfile','route']) requireText(payload[field],field,300)
      if (payload.from===payload.to) throw new Error('Choose different languages.')
      if (!['model-only','hybrid'].includes(payload.route)) throw new Error('Invalid evaluation route.')
      if (!Array.isArray(payload.cases) || !payload.cases.length || payload.cases.length>500) throw new Error('Supply 1–500 frozen test cases.')
      payload.cases.forEach(c=>requireText(c.original,'Test sentence'))
    }
    payload = { ...payload, qualityPolicyVersion, queuedBy: 'developer', queuedAt: now() }
    const id=randomUUID(),at=now()
    db.prepare("INSERT INTO jobs(id,kind,state,payload,created,updated) VALUES(?,?,'queued',?,?,?)").run(id,kind,json(payload),at,at)
    audit('job.created',{id,kind}); return {id,kind,state:'queued'}
  }
  function snapshot(full = false) {
    recover()
    return {
      jobs:db.prepare(`SELECT * FROM jobs ORDER BY created DESC ${full ? '' : 'LIMIT 1000'}`).all().map(({lease,...r})=>({...r,payload:JSON.parse(r.payload)})),
      evidence:db.prepare(`SELECT * FROM evidence ORDER BY created DESC ${full ? '' : 'LIMIT 5000'}`).all().map(r=>({...r,data:JSON.parse(r.data)})),
      batches:db.prepare('SELECT id,name,created FROM batches ORDER BY created DESC').all(),
      decisions:db.prepare('SELECT * FROM decisions ORDER BY rowid DESC').all(),
      releases:db.prepare('SELECT * FROM releases ORDER BY created DESC').all().map(r=>({...r,evidenceIds:JSON.parse(r.evidence_ids)})),
      audit: full ? db.prepare('SELECT * FROM audit ORDER BY id').all().map(r=>({...r,data:JSON.parse(r.data)})) : undefined,
      workerConnection:'external-pull', schemaVersion:1,
    }
  }
  function action(id,action) {
    const job=db.prepare('SELECT * FROM jobs WHERE id=?').get(id)
    if (!job) throw new Error('Job not found.')
    const allowed={pause:['queued'],resume:['paused'],cancel:['queued','paused','running','failed'],retry:['failed']}
    if (!allowed[action]?.includes(job.state)) throw new Error('This job cannot perform that action.')
    const state={pause:'paused',resume:'queued',cancel:'cancelled',retry:'queued'}[action]
    db.prepare('UPDATE jobs SET state=?,updated=?,lease=NULL,lease_until=NULL,error=NULL WHERE id=?').run(state,now(),id)
    audit(`job.${action}`,{id}); return {id,state}
  }
  function claim(kinds,worker,scope = {}) { return transaction(()=>{
    recover(); requireText(worker,'Worker name',200)
    if (!Array.isArray(kinds)||!kinds.length||kinds.some(k=>!['draft','critic','meaning','browser-evaluation'].includes(k))) throw new Error('Supported job kinds required.')
    const ids=scope.evidenceIds
    if(ids!==undefined&&(!Array.isArray(ids)||!ids.length||ids.length>500||ids.some(id=>typeof id!=='string'||!id.trim())))throw new Error('Choose 1–500 evidence IDs.')
    const filter=ids?` AND kind='meaning' AND json_extract(payload,'$.evidenceId') IN (${ids.map(()=>'?').join(',')})`:''
    const job=db.prepare(`SELECT * FROM jobs WHERE state='queued' AND kind IN (${kinds.map(()=>'?').join(',')})${filter} ORDER BY created LIMIT 1`).get(...kinds,...(ids||[]))
    if (!job) return {job:null}
    const lease=randomUUID(),until=Date.now()+5*60*1000
    db.prepare("UPDATE jobs SET state='running',lease=?,lease_until=?,attempt=attempt+1,updated=? WHERE id=?").run(lease,until,now(),job.id)
    audit('job.claimed',{id:job.id,worker}); return {job:{...job,payload:JSON.parse(job.payload),lease,lease_until:until,attempt:job.attempt+1,state:'running'}}
  }) }
  function leased(id,lease) {
    const j=db.prepare('SELECT * FROM jobs WHERE id=?').get(id)
    if (!j||j.state!=='running'||j.lease!==lease||j.lease_until<Date.now()) throw new Error('Invalid or expired worker lease.')
    return j
  }
  function heartbeat(id,lease) { leased(id,lease); db.prepare('UPDATE jobs SET lease_until=?,updated=? WHERE id=?').run(Date.now()+300000,now(),id); return {ok:true} }
  function complete(id,lease,result,error) { return transaction(()=>{
    const job=leased(id,lease)
    if (error) {
      db.prepare("UPDATE jobs SET state='failed',error=?,updated=?,lease=NULL,lease_until=NULL WHERE id=?").run(requireText(error,'Error'),now(),id)
      if(job.kind==='meaning'&&result&&typeof result==='object'){for(const key of ['worker','model','revision'])requireText(result[key],key,300);db.prepare('INSERT INTO evidence VALUES(?,?,?,?)').run(randomUUID(),id,json({kind:'meaning-failure',payload:JSON.parse(job.payload),result:{...result,error:String(error)}}),now())}
    } else {
      if (!result||typeof result!=='object'||Array.isArray(result)) throw new Error('Result object required.')
      requireText(result.worker,'Result worker',200); requireText(result.model,'Result model',300)
      requireText(result.revision,'Model or evaluator revision',300)
      if (job.kind==='meaning') { const payload=JSON.parse(job.payload); if(payload.stage==='secondary' && result.model===payload.primaryModel) throw new Error('A second opinion requires a different model.') }
      if (['critic','meaning'].includes(job.kind)) {
        if (!['no-issue-detected','revise','reject','uncertain'].includes(result.verdict)) throw new Error('A supported verdict is required.')
        requireText(result.notes,'Assessment rationale')
      }
      if (job.kind==='draft') { for (const field of ['en','vi','zh']) requireText(result.card?.[field],`Card ${field}`) }
      if (job.kind==='browser-evaluation') {
        const payload=JSON.parse(job.payload)
        if (result.model !== payload.model || result.revision !== payload.revision) throw new Error('Browser result must match the queued model and revision.')
        if (!Array.isArray(result.outputs)||result.outputs.length!==payload.cases.length) throw new Error('One output per frozen case is required.')
        result.outputs.forEach(o=>{ if (!o||typeof o!=='object'||(!o.error&&typeof o.translation!=='string')) throw new Error('Each output needs a translation or technical error.') })
      }
      const evidenceId=randomUUID()
      // Worker assessment never writes phrases.json or creates human approval.
      db.prepare('INSERT INTO evidence VALUES(?,?,?,?)').run(evidenceId,id,json({kind:job.kind,payload:JSON.parse(job.payload),result}),now())
      db.prepare("UPDATE jobs SET state='completed',error=NULL,updated=?,lease=NULL,lease_until=NULL WHERE id=?").run(now(),id)
      if (job.kind==='browser-evaluation') {
        const payload=JSON.parse(job.payload)
        result.outputs.forEach((output,index)=>db.prepare('INSERT INTO evidence VALUES(?,?,?,?)').run(randomUUID(),id,json({kind:'imported-translation',parentEvidenceId:evidenceId,entry:{...output,original:payload.cases[index].original,from:payload.from,to:payload.to,model:payload.model,experiment:{modelRevision:payload.revision,route:payload.route,testSet:payload.testSet,deviceProfile:payload.deviceProfile,runtime:payload.runtime,dtype:payload.dtype},translation:output.translation??null}}),now()))
      }
      audit('evidence.recorded',{id:evidenceId,jobId:id})
    }
    audit(error?'job.failed':'job.completed',{id}); return {ok:true}
  }) }
  function importBatch(name,entries) { return transaction(()=>{
    requireText(name,'Batch name',200)
    if (!Array.isArray(entries)||!entries.length||entries.length>5000) throw new Error('Import 1–5,000 translation records.')
    entries.forEach(e=>{ requireText(e.original,'Original'); requireText(e.from,'Source language',100); requireText(e.to,'Target language',100); if (e.translation!==null&&typeof e.translation!=='string') throw new Error('Translation must be text or null.'); if (e.translation===null&&!e.error) throw new Error('A failed translation requires an error.') })
    const fingerprint=hash(entries),existing=db.prepare('SELECT id FROM batches WHERE fingerprint=?').get(fingerprint)
    if (existing) return {id:existing.id,duplicate:true}
    const id=randomUUID()
    db.prepare('INSERT INTO batches VALUES(?,?,?,?,?)').run(id,name,fingerprint,json(entries),now())
    for (const entry of entries) db.prepare('INSERT INTO evidence VALUES(?,?,?,?)').run(randomUUID(),null,json({kind:'imported-translation',batchId:id,entry,screen:screenTranslation(entry)}),now())
    audit('batch.imported',{id,count:entries.length}); return {id,count:entries.length}
  }) }
  function assess(evidenceIds, stage = 'primary') { return transaction(()=>{
    if (!['primary','secondary'].includes(stage)) throw new Error('Invalid assessment stage.')
    if (!Array.isArray(evidenceIds)||!evidenceIds.length||evidenceIds.length>500) throw new Error('Choose 1–500 results.')
    let count=0
    for(const id of new Set(evidenceIds)) {
      const row=db.prepare('SELECT data FROM evidence WHERE id=?').get(id); if(!row) throw new Error('Evidence not found.')
      const data=JSON.parse(row.data)
      if(data.kind!=='imported-translation'||screenTranslation(data.entry).status==='technical-failure') continue
      if(db.prepare("SELECT id FROM jobs WHERE kind='meaning' AND json_extract(payload,'$.evidenceId')=? AND COALESCE(json_extract(payload,'$.stage'),'primary')=? AND state IN ('queued','paused','running','completed','failed')").get(id,stage)) continue
      let primary,primaryEvidenceId
      if(stage==='secondary'){
        const row=db.prepare("SELECT e.id,e.data FROM evidence e JOIN jobs j ON e.job_id=j.id WHERE j.kind='meaning' AND json_extract(j.payload,'$.evidenceId')=? AND COALESCE(json_extract(j.payload,'$.stage'),'primary')='primary' AND j.state='completed' AND json_extract(e.data,'$.kind')='meaning' ORDER BY e.rowid DESC LIMIT 1").get(id)
        if(!row)continue
        primary=JSON.parse(row.data).result;primaryEvidenceId=row.id
      }
      enqueue('meaning',{evidenceId:id,stage,primaryModel:primary?.model,primaryEvidenceId,entry:data.entry,screen:screenTranslation(data.entry),rubric:'meaning, omissions, additions, negation, entities, numbers, register; critical/major/minor severity; no numerical accuracy probability'});count++
    }
    return {count}
  }) }
  function decide(evidenceId,action,reviewer,notes) {
    if(!db.prepare('SELECT id FROM evidence WHERE id=?').get(evidenceId)) throw new Error('Evidence not found.')
    if(!['accepted','needs-revision','rejected'].includes(action)) throw new Error('Invalid decision.')
    requireText(reviewer,'Reviewer',200);requireText(notes,'Review notes')
    const id=randomUUID();db.prepare('INSERT INTO decisions VALUES(?,?,?,?,?,?)').run(id,evidenceId,action,reviewer,notes,now());audit('review.recorded',{id,evidenceId,action});return {id}
  }
  function release(name,evidenceIds) { return transaction(()=>{
    requireText(name,'Release name',200)
    if(!Array.isArray(evidenceIds)||!evidenceIds.length||evidenceIds.length>5000) throw new Error('Select evidence for the release record.')
    for(const id of new Set(evidenceIds)) {
      const decision=db.prepare('SELECT action FROM decisions WHERE evidence_id=? ORDER BY rowid DESC LIMIT 1').get(id)
      if(decision?.action!=='accepted') throw new Error('Every included result requires a current human acceptance decision.')
    }
    const id=randomUUID();db.prepare('INSERT INTO releases VALUES(?,?,?,?)').run(id,name,json([...new Set(evidenceIds)]),now());audit('release.recorded',{id,name});return {id}
  }) }
  return {snapshot,enqueue,action,claim,heartbeat,complete,importBatch,assess,decide,release,close:()=>db.close()}
}
