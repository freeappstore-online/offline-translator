export type RuntimeResult = {model:string;revision:string;completedAt?:string;provenance?:'imported';outputs:{translation?:string;error?:string}[]}
export function collectRuntimeResults(evidence:readonly {data:{kind:string;entry?:Record<string,unknown>;result?:Record<string,unknown>}}[]):RuntimeResult[]{
 return evidence.flatMap(({data})=>{
  if(data.kind==='browser-evaluation'&&data.result)return [data.result as RuntimeResult]
  const entry=data.entry,experiment=entry?.experiment as Record<string,unknown>|undefined
  if(data.kind!=='imported-translation'||!entry||typeof entry.model!=='string'||!experiment||experiment.route!=='model-only'||typeof experiment.modelRevision!=='string')return []
  return [{model:entry.model,revision:experiment.modelRevision,completedAt:typeof entry.at==='string'?entry.at:undefined,provenance:'imported',outputs:[{translation:typeof entry.translation==='string'?entry.translation:undefined,error:typeof entry.error==='string'?entry.error:undefined}]}]
 })
}
export function runtimeStatusFor(model:{id:string;revision:string}|undefined,results:readonly RuntimeResult[]){
 if(!model)return 'not-executable'
 const result=results.filter(row=>row.model===model.id&&row.revision===model.revision).sort((a,b)=>(b.completedAt??'').localeCompare(a.completedAt??''))[0]
 if(!result)return 'pending'
 const success=result.outputs.length>0&&result.outputs.every(row=>Boolean(row.translation?.trim())&&!row.error)
 return `${result.provenance==='imported'?'imported-output':'smoke'}-${success?'passed':'has-errors'}`
}
