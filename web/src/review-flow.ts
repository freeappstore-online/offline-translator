import {meaningSummary} from './validation-summary'
export type ReviewEvidence={id:string;created:string;data:{kind:string;entry?:Record<string,unknown>;result?:Record<string,unknown>;payload?:Record<string,unknown>;batchId?:string}}
export type ReviewJob={id:string;kind:string;state:string;created:string;error?:string;payload:Record<string,unknown>}
export type ReviewDecision={evidence_id:string;action:string;reviewer:string;notes:string}
export function reviewRows(evidence:readonly ReviewEvidence[],jobs:readonly ReviewJob[],decisions:readonly ReviewDecision[]){
 const grouped=new Map<string,ReviewEvidence[]>()
 for(const row of evidence)if(row.data.kind==='meaning'){const id=String(row.data.payload?.evidenceId||'');const group=grouped.get(id)||[];group.push(row);grouped.set(id,group)}
 return evidence.filter(row=>row.data.kind==='imported-translation'&&row.data.entry).map(row=>{
  const entry=row.data.entry!,summary=meaningSummary(grouped.get(row.id)||[],row.id),decision=decisions.find(item=>item.evidence_id===row.id)
  const valid=!entry.error&&typeof entry.translation==='string'&&Boolean(entry.translation.trim())
  const neededStage=summary.primary?'secondary':'primary'
  const job=jobs.filter(item=>item.kind==='meaning'&&item.payload.evidenceId===row.id&&(item.payload.stage||'primary')===neededStage).sort((a,b)=>b.created.localeCompare(a.created))[0]
  const state=!valid?'translation-error':summary.secondary?'ready':job?.state==='running'?'running':job?.state==='failed'?'failed':job?.state==='paused'?'paused':job?.state==='cancelled'?'cancelled':'pending'
  const flagged=Boolean(summary.secondary&&(summary.primary?.data.result?.verdict!=='no-issue-detected'||summary.secondary.data.result?.verdict!=='no-issue-detected'))
  return {row,entry,summary,decision,job,state,flagged,canRun:valid&&!summary.secondary&&!['failed','paused','cancelled'].includes(state)}
 }).sort((a,b)=>b.row.created.localeCompare(a.row.created))
}
export function nextReviewSelection(rows:ReturnType<typeof reviewRows>,count=5){return rows.filter(row=>row.canRun&&row.state!=='running').slice(0,Math.min(25,Math.max(0,count))).map(row=>row.row.id)}
