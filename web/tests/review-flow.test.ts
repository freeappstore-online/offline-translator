import test from 'node:test'
import assert from 'node:assert/strict'
import {reviewRows,nextReviewSelection,type ReviewEvidence} from '../src/review-flow'
const source=(id:string):ReviewEvidence=>({id,created:'2026-12-09',data:{kind:'imported-translation',entry:{original:'Hello',translation:'Xin chào'}}})
test('guided selection excludes failed translations, blocked jobs and completed reviews',()=>{
 const evidence=[source('pending'),source('failed'),source('paused'),{...source('error'),data:{kind:'imported-translation',entry:{error:'OOM',translation:null}}},source('done'),{id:'a',created:'1',data:{kind:'meaning',payload:{evidenceId:'done'},result:{model:'one',verdict:'revise'}}},{id:'b',created:'2',data:{kind:'meaning',payload:{evidenceId:'done',stage:'secondary',primaryEvidenceId:'a'},result:{model:'two',verdict:'revise'}}}] as ReviewEvidence[]
 const jobs=['failed','paused'].map(id=>({id,created:'now',kind:'meaning',state:id,payload:{evidenceId:id}}))
 const rows=reviewRows(evidence,jobs,[])
 assert.equal(rows.length,5);assert.deepEqual(nextReviewSelection(rows),['pending']);assert.equal(rows.find(row=>row.row.id==='done')?.flagged,true)
})
test('selection is bounded to 25 source translations',()=>assert.equal(nextReviewSelection(reviewRows(Array.from({length:40},(_,i)=>source(String(i))),[],[]),100).length,25))
