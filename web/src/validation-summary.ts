type Evidence={id:string;created:string;data:{kind:string;payload?:Record<string,unknown>;result?:Record<string,unknown>}}
export function meaningSummary(rows:readonly Evidence[],id:string){
 const reviews=rows.filter(row=>row.data.kind==='meaning'&&row.data.payload?.evidenceId===id).sort((a,b)=>b.created.localeCompare(a.created))
 const primary=reviews.find(row=>row.data.payload?.stage!=='secondary')
 if(!primary)return {label:'AI review pending',primary:undefined,secondary:undefined}
 const secondary=reviews.find(row=>row.data.payload?.stage==='secondary'&&row.data.result?.model!==primary.data.result?.model&&(row.data.payload.primaryEvidenceId?row.data.payload.primaryEvidenceId===primary.id:row.created>=primary.created&&row.data.payload.primaryModel===primary.data.result?.model))
 if(!secondary)return {label:'Primary assessed · independent second opinion pending',primary,secondary}
 const a=primary.data.result!,b=secondary.data.result!
 const label=a.verdict==='uncertain'||b.verdict==='uncertain'?'AI uncertainty · human review needed':a.verdict!==b.verdict||a.severity!==b.severity?'AI disagreement · human review needed':a.verdict==='no-issue-detected'?'Both AI reviews found no issue · human review pending':'Both AI reviews flagged issues · human review needed'
 return {label,primary,secondary}
}
