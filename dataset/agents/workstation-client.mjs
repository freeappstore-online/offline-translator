#!/usr/bin/env node
// Provider-independent worker bridge. Never invokes an AI model.
import { readFileSync } from 'node:fs'
import { loadEnvFiles } from './lib.mjs'
loadEnvFiles()
const [command,...args]=process.argv.slice(2)
const option=name=>{const index=args.indexOf(`--${name}`);return index<0?undefined:args[index+1]}
const base=process.env.WORKSTATION_URL || 'http://127.0.0.1:5173'
if (!/^http:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/.test(base)) throw new Error('WORKSTATION_URL must be a local HTTP origin.')
let route,body
switch(command){
 case 'status':route='';break
 case 'claim':route='/claim';body={worker:option('worker'),kinds:option('kinds')?.split(',')};break
 case 'heartbeat':route='/heartbeat';body={id:option('id'),lease:option('lease')};break
 case 'complete':route='/complete';body={id:option('id'),lease:option('lease'),result:JSON.parse(readFileSync(option('file'),'utf8'))};break
 case 'fail':route='/complete';body={id:option('id'),lease:option('lease'),error:option('error')};break
 default:console.error('Usage: workstation-client.mjs status | claim --worker NAME --kinds draft,critic | heartbeat --id ID --lease TOKEN | complete --id ID --lease TOKEN --file result.json | fail --id ID --lease TOKEN --error MESSAGE');process.exit(1)
}
try {
 const res=await fetch(`${base}/__review/workflow${route}`,{method:body?'POST':'GET',headers:{'content-type':'application/json','x-review-passphrase':process.env.REVIEW_PASSPHRASE||'local-review'},body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)})
 const value=await res.json();if(!res.ok)throw new Error(value.error||`HTTP ${res.status}`)
 if(command==='status') console.log(JSON.stringify({jobs:value.jobs.length,queued:value.jobs.filter(j=>j.state==='queued').length,evidence:value.evidence.length,connection:value.workerConnection},null,2))
 else console.log(JSON.stringify(value,null,2))
}catch(e){console.error(e.message);process.exitCode=1}
