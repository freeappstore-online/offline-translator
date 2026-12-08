import test from 'node:test'
import assert from 'node:assert/strict'
import { dedicatedCoverage, dedicatedModels, dedicatedModelFor } from '../src/dedicated-registry'
import { languageCodes, isOpusPair } from '../src/languages'
import { modelFor } from '../src/model-options'
import { packagesForPair, translationForSelection, estimateSelection, sharedRuntimeBytes } from '../src/package-plan'
test('all 132 directions have one explicit availability state and no pivot is a direct model',()=>{
 const pairs=languageCodes.flatMap(from=>languageCodes.filter(to=>from!==to).map(to=>`${from}-${to}`))
 const inventory=[...dedicatedModels.map(row=>row.pair),...dedicatedCoverage.gaps.map(row=>row.pair)]
 assert.equal(new Set(inventory).size,132);assert.deepEqual(inventory.sort(),pairs.sort())
 for(const from of languageCodes)for(const to of languageCodes){const row=dedicatedModelFor(from,to),model=modelFor('opus',from,to);assert.equal(Boolean(model),Boolean(row));assert.equal(isOpusPair(from,to),Boolean(row));if(row){assert.equal(model?.id,row.id);assert.match(row.revision,/^[a-f0-9]{40}$/);assert.ok(row.bytes>50000000);assert.equal(row.files.length,6)}}
 assert.equal(modelFor('opus','zh','vi'),undefined)
 assert.ok(dedicatedCoverage.gaps.some(row=>row.pair==='zh-vi'&&row.status==='needs-browser-export'))
})
test('non-English direct packages use their actual direction, measured storage and exact model selection',()=>{
 const model=dedicatedModelFor('fr','de')!,items=packagesForPair('fr','de',0)
 assert.equal(items.find(row=>row.key==='fr-de')?.bytes,model.bytes)
 assert.ok(items.some(row=>row.key==='de-fr'))
 assert.deepEqual(translationForSelection(['fr-de'],'fr','de'),{engine:'opus',from:'fr',to:'de'})
 assert.equal(estimateSelection(items,['fr-de'],{}).total,model.bytes+sharedRuntimeBytes.onnx)
 assert.equal(estimateSelection(items,['fr-de'],{'fr-de':true},{onnx:true}).additional,0)
 assert.ok(!packagesForPair('zh','vi',0).some(row=>row.kind==='translation'&&row.key!=='multilingual'))
})

import {collectRuntimeResults,runtimeStatusFor} from '../src/model-runtime-evidence'
test('coverage accepts pinned imported model-only evidence, labels provenance and retains latest retry status',()=>{
 const model=dedicatedModelFor('fr','de')!,rows=collectRuntimeResults([
  {data:{kind:'imported-translation',entry:{model:model.id,at:'2026-12-08T01:00:00Z',translation:null,error:'network',experiment:{route:'model-only',modelRevision:model.revision}}}},
  {data:{kind:'imported-translation',entry:{model:model.id,at:'2026-12-08T02:00:00Z',translation:'Hallo',experiment:{route:'model-only',modelRevision:model.revision}}}},
  {data:{kind:'imported-translation',entry:{model:model.id,at:'2026-12-08T03:00:00Z',translation:'card',experiment:{route:'hybrid',modelRevision:model.revision}}}},
 ])
 assert.equal(rows.length,2);assert.equal(runtimeStatusFor(model,rows),'imported-output-passed')
 assert.equal(runtimeStatusFor({...model,revision:'other'},rows),'pending')
 assert.equal(runtimeStatusFor(model,[{model:model.id,revision:model.revision,outputs:[{translation:'   '}]}]),'smoke-has-errors')
 assert.equal(runtimeStatusFor(undefined,rows),'not-executable')
})
