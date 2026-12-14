import {useEffect,useRef,useState} from 'react'
import {modelFor,type Language} from './model-options'
import {translateWithModel,releaseTranslation} from './downloaded-translation'
import {isLanguage} from './languages'
import {buildFingerprint} from './translation-log'
import {buildTranslationLookup} from './translation-lookup'
import {screenTranslation} from '../../dataset/evaluation/checks.mjs'
export function WorkstationBrowserRunner({request,onDone}:{request:(path:string,init?:RequestInit)=>Promise<any>;onDone:()=>Promise<void>}) {
 const [busy,setBusy]=useState(false),[status,setStatus]=useState(''),[limit,setLimit]=useState(1)
 const controller=useRef<AbortController|null>(null)
 useEffect(()=>()=>controller.current?.abort(),[])
 async function post(route:string,body:unknown){return request('/__review/workflow/'+route,{method:'POST',body:JSON.stringify(body)})}
 async function run(){
  setBusy(true);const abort=new AbortController();controller.current=abort
  let current:{id:string;lease:string}|undefined,heartbeat:ReturnType<typeof setInterval>|undefined
  try{
   for(let i=0;i<limit;i++){
    abort.signal.throwIfAborted()
    const claimed=await post('claim',{worker:'local-browser',kinds:['browser-evaluation']});const job=claimed.job
    if(!job){setStatus('No queued browser evaluations remain.');break}
    current=job;const payload=job.payload
    heartbeat=setInterval(()=>void post('heartbeat',{id:job.id,lease:job.lease}).catch(()=>abort.abort()),60000)
    if(!isLanguage(payload.from)||!isLanguage(payload.to))throw new Error('Unsupported language in evaluation job.')
    const model=modelFor(payload.model.includes('m2m100')?'multilingual':'opus',payload.from,payload.to)
    if(!model||model.id!==payload.model||model.revision!==payload.revision||payload.dtype!=='q8')throw new Error('Job does not match the shipped pinned q8 runtime.')
    const hybrid=payload.route==='hybrid'?buildTranslationLookup((await request('/__review/queue')).phrases,[]):undefined
    const outputs=[]
    for(let n=0;n<payload.cases.length;n++){
     abort.signal.throwIfAborted();const test=payload.cases[n];let runtime
     setStatus(`Job ${i+1}/${limit} · ${payload.from} → ${payload.to} · case ${n+1}/${payload.cases.length}`)
     const started=performance.now()
     try{
      const hit=hybrid?.(test.original,payload.from as Language,payload.to as Language)
      const translation=hit?.text??await translateWithModel(model,test.original,payload.from,payload.to,abort.signal,message=>setStatus(`Job ${i+1}/${limit} · ${payload.from} → ${payload.to} · ${message}`),value=>{runtime=value},payload.decodingBeams===3?3:1)
      const entry={original:test.original,translation,from:payload.from,to:payload.to}
      outputs.push({caseId:test.id,translation,elapsedMs:performance.now()-started,runtime,execution:hit?hit.kind:'WASM worker',at:new Date().toISOString(),screen:screenTranslation(entry),reference:test.reference,referenceStatus:test.referenceStatus})
     }catch(error){if(abort.signal.aborted)throw error;outputs.push({caseId:test.id,error:String(error),elapsedMs:performance.now()-started,at:new Date().toISOString()})}
    }
    await post('complete',{id:job.id,lease:job.lease,result:{worker:'local-browser',model:model.id,revision:model.revision,outputs,appBuild:buildFingerprint,runtime:'Transformers.js 4.3.2 / q8 / single-thread WASM',browser:navigator.userAgent,device:{hardwareConcurrency:navigator.hardwareConcurrency},startedAt:job.updated,completedAt:new Date().toISOString()}})
    clearInterval(heartbeat);heartbeat=undefined;current=undefined;await onDone();if(outputs.every(output=>'error' in output)){setStatus('Stopped after a technical failure. Inspect saved evidence before retrying remaining jobs.');break}setStatus(`Completed ${i+1} browser evaluation jobs.`)
   }
  }catch(error){if(current)await post('complete',{id:current.id,lease:current.lease,error:String(error)}).catch(()=>{});setStatus(abort.signal.aborted?'Browser evaluation stopped. Completed evidence is retained.':String(error))}
  finally{if(heartbeat)clearInterval(heartbeat);controller.current=null;releaseTranslation();setBusy(false);await onDone()}
 }
 return <section className="my-4 space-y-3 rounded-xl border border-line bg-paper p-4"><h3 className="font-semibold">Run queued browser evaluations here</h3><p className="text-sm text-muted">Uses this browser and the actual offline runtime. Model-only jobs bypass cards. The pinned model may download on first use. Keep this page open. No AI judge is called.</p><label className="block text-sm">Maximum jobs this run<input className="ml-3 w-20 rounded-lg border border-line p-2" type="number" min={1} max={50} value={limit} disabled={busy} onChange={e=>setLimit(Math.max(1,Math.min(50,Number(e.target.value)||1)))}/></label><button className="min-h-11 rounded-full border border-line px-4" onClick={()=>busy?controller.current?.abort():void run()}>{busy?'Stop browser evaluations':'Run queued browser evaluations'}</button>{status&&<p role="status" className="text-sm">{status}</p>}</section>
}
