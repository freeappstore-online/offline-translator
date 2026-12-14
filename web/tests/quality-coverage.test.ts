import test from 'node:test'
import assert from 'node:assert/strict'
import {languageCodes} from '../src/languages'
import {modelFor} from '../src/model-options'
import {ocrLanguages,ocrLanguageBytes} from '../src/ocr-languages'
import {packagesForPair,recommendedPackages} from '../src/package-plan'
import {speechModels} from '../src/speech-model'
import {recognitionScore,recognitionScriptIssue} from '../src/recognition-quality'
import {qualityCases} from '../src/quality-cases'
test('fixed 12-language scope has complete directional text, speech and OCR package coverage',()=>{
 assert.equal(languageCodes.length,12);let pairs=0
 for(const from of languageCodes){assert.ok(ocrLanguages[from]);assert.ok(ocrLanguageBytes[from]>0)
  for(const to of languageCodes.filter(code=>code!==from)){pairs++;assert.ok(modelFor('multilingual',from,to));const rows=packagesForPair(from,to,0),keys=recommendedPackages(from,to);assert.ok(keys.includes('ocr-'+from));assert.ok(keys.includes('ocr-'+to));assert.ok(keys.includes('speech'));assert.ok(keys.every(key=>rows.some(row=>row.key===key)));assert.equal(qualityCases(from,to).length,4);for(const item of qualityCases(from,to)){assert.ok(item.original&&item.reference);assert.equal(item.referenceStatus,'assistant-authored-unreviewed')}}
 }
 assert.equal(pairs,132);assert.ok(speechModels.enhanced.bytes>speechModels.compact.bytes)
})
test('recognition scores preserve accents, handle scripts and distinguish missing words',()=>{
 assert.equal(recognitionScore('Tiếng Việt','Tiếng Việt').characterErrorRate,0)
 assert.ok(recognitionScore('Việt','Viet').characterErrorRate>0)
 assert.equal(recognitionScore('火车站','火车').characterErrors,1)
 assert.equal(recognitionScore('do not eat peanuts','do eat peanuts').wordErrors,1)
 assert.equal(recognitionScore('مرحبا','').characterErrorRate,1)
 assert.throws(()=>recognitionScore('','hello'))
})

test('unexpected-script sentences do not auto-enter the translation pipeline',()=>{
 assert.ok(recognitionScriptIssue('hi','The railway station is over there.'))
 assert.ok(recognitionScriptIssue('hi','ریلویزٹیشن کہا ہے میں ممفلی نہیں کھا دہا ہوں'))
 assert.equal(recognitionScriptIssue('hi','रेलवे स्टेशन कहाँ है?'),undefined)
 assert.equal(recognitionScriptIssue('ar','John AB123'),undefined)
 assert.equal(recognitionScriptIssue('hi','Christopher Johnson'),undefined)
 assert.equal(recognitionScriptIssue('zh','123'),undefined)
 assert.equal(recognitionScriptIssue('ja','駅はどこですか？'),undefined)
})
