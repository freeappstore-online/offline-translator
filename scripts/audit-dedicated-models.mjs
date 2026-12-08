#!/usr/bin/env node
/** Read-only audit: never rewrites the executable registry or downloads model weights. */
import {readFile,writeFile} from 'node:fs/promises'
const inventory=JSON.parse(await readFile(new URL('../web/src/dedicated-models.json',import.meta.url),'utf8'))
const results=[]
for(const row of inventory.models){
 try {
  const response=await fetch(`https://huggingface.co/api/models/${row.id}/revision/${row.revision}?blobs=true`,{signal:AbortSignal.timeout(30000)})
  if(!response.ok)throw new Error(`HTTP ${response.status}`)
  const metadata=await response.json(),files=new Map(metadata.siblings.map(file=>[file.rfilename,file]))
  const missing=row.files.filter(file=>!files.has(file)),bytes=row.files.reduce((sum,file)=>sum+(files.get(file)?.size??0),0)
  results.push({pair:row.pair,id:row.id,revision:row.revision,status:missing.length||bytes!==row.bytes?'artifact-mismatch':'artifact-match',bytes,expectedBytes:row.bytes,missing})
 }catch(error){results.push({pair:row.pair,id:row.id,revision:row.revision,status:'lookup-failed',error:String(error)})}
}
const report={checkedAt:new Date().toISOString(),purpose:'Pinned artifact presence/size audit only; not runtime or meaning validation.',results}
const output=process.argv.indexOf('--output')
if(output>=0){if(!process.argv[output+1])throw new Error('Supply an output filename.');await writeFile(process.argv[output+1],JSON.stringify(report,null,2)+'\n')}
console.log(JSON.stringify(report,null,2))
if(results.some(row=>row.status!=='artifact-match'))process.exitCode=1
