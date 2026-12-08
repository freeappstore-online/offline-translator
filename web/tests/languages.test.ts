import test from 'node:test'
import assert from 'node:assert/strict'
import {languageCodes,languageCatalog,isLanguage} from '../src/languages'
import {dedicatedModelFor} from '../src/dedicated-registry'
import {modelFor} from '../src/model-options'
import {packagesForPair,recommendedPackages,estimateSelection} from '../src/package-plan'
import {buildApprovedIndex} from '../src/approved-phrases'
import {rankSuggestions} from '../src/suggest-phrases'
import {parsePersonalCards} from '../src/personal-cards'
import {screenTranslation} from '../../dataset/evaluation/checks.mjs'
import smoke from '../../dataset/evaluation/smoke-v1.json'
test('all 12 languages have complete metadata, native names and pinned model routing in 132 directions',()=>{
 assert.equal(languageCodes.length,12);assert.equal(languageCatalog.ar.direction,'rtl')
 for(const from of languageCodes){assert.ok(isLanguage(from));assert.ok(languageCatalog[from].speech);assert.ok(smoke.phrases[from]);for(const to of languageCodes){const m=modelFor('multilingual',from,to);assert.equal(Boolean(m),from!==to);if(m)assert.match(m.revision,/^[a-f0-9]{40}$/);assert.equal(Boolean(modelFor('opus',from,to)),Boolean(dedicatedModelFor(from,to)))}}
 assert.equal(isLanguage('__proto__'),false)
})
test('new language pairs cannot invent shared cards, templates, OPUS packs or OCR storage estimates',()=>{
 assert.equal(buildApprovedIndex([])('Hello','en','fr'),undefined)
 assert.deepEqual(rankSuggestions('hello',[],'fr'),[])
 for(const from of languageCodes)for(const to of languageCodes.filter(c=>c!==from)){
  const items=packagesForPair(from,to,1000),keys=recommendedPackages(from,to)
  assert.ok(keys.every(key=>items.some(item=>item.key===key)));assert.ok(Number.isFinite(estimateSelection(items,keys,{}).total))
  if(!['en','vi','zh'].includes(from)||!['en','vi','zh'].includes(to))assert.ok(!items.some(item=>item.kind==='phrases'))
 }
})
test('multilingual personal cards round trip without requiring nonexistent template translations',()=>{
 const card={id:'fr-es',source:'fr',original:'Bonjour',translations:{es:{text:'Hola',origin:'user'}},useInTranslate:false,createdAt:'now',updatedAt:'now'}
 assert.equal(parsePersonalCards(JSON.stringify([card]))[0].translations.es?.text,'Hola')
})
test('quality screening distinguishes failures, routing, scripts and literal errors without claiming meaning accuracy',()=>{
 const entry={from:'en',to:'ar',original:'Booking AB12 costs 25 dollars.',translation:'الحجز AB12 يكلف ٢٥ دولارًا.'}
 assert.deepEqual(screenTranslation(entry).flags,[])
 assert.ok(screenTranslation({...entry,translation:'Booking costs 26 dollars.'}).flags.includes('unexpected-target-script'))
 assert.ok(screenTranslation({...entry,translation:'الحجز يكلف ٢٦ دولارًا.'}).flags.includes('identifier-may-have-changed'))
 assert.equal(screenTranslation({...entry,translation:null,error:'OOM'}).status,'technical-failure')
 assert.equal(screenTranslation(entry).meaning,'not-assessed')
})
