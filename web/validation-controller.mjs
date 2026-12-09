import {providerConfig,runMeaningBatch} from '../dataset/agents/meaning-runner.mjs'
/** Dev-server lifetime only. Job/evidence records remain durable in SQLite. */
export function createValidationController({store,chat,env=process.env,getEnv=()=>env}){
 let active,run={state:'idle'}
 const status=()=>({configuration:providerConfig(getEnv()),run})
 return {status,start(options={}){
  if(active)throw new Error('A validation batch is already running.')
  const runEnv=getEnv(),config=providerConfig(runEnv);if(!config.ready)throw new Error('Configure a key and two different reviewer models first.')
  const maxJobs=options.maxJobs??2
  if(!Number.isInteger(maxJobs)||maxJobs<1||maxJobs>50)throw new Error('Choose 1–50 assessment jobs.')
  if(options.evidenceIds!==undefined&&(!Array.isArray(options.evidenceIds)||!options.evidenceIds.length||options.evidenceIds.length>500))throw new Error('Choose 1–500 evidence IDs.')
  if(options.evidenceIds){store.assess(options.evidenceIds);if(options.secondOpinion!==false)store.assess(options.evidenceIds,'secondary')}
  const abort=new AbortController();active=abort
  run={state:'running',startedAt:new Date().toISOString(),maxJobs,maxProviderCalls:maxJobs*2,secondOpinion:options.secondOpinion!==false,attempted:0,completed:0,failed:0,providerCalls:0}
  void runMeaningBatch({store,chat,env:runEnv,maxJobs,evidenceIds:options.evidenceIds,secondOpinion:options.secondOpinion!==false,signal:abort.signal,onProgress:progress=>{run={...run,...progress}}}).then(summary=>{run={...run,...summary,state:summary.stopped?'stopped':summary.failed?'failed':'completed',finishedAt:new Date().toISOString()}}).catch(()=>{run={...run,state:'failed',error:'Validation could not complete. Inspect failed jobs.',finishedAt:new Date().toISOString()}}).finally(()=>{active=undefined})
  return status()
 },stop(){active?.abort();if(active)run={...run,state:'stopping'};return status()},close(){active?.abort()}}
}
