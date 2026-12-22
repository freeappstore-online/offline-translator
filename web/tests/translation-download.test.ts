import test from 'node:test'
import assert from 'node:assert/strict'
import {parseTranslationDownload,translationBundle,translationHTML} from '../src/translation-download.ts'
import {mergeSavedTranslations,type SavedTranslation} from '../src/saved-translations.ts'
const entry:SavedTranslation={id:'one',original:'Where is the train station?',translation:'Ga tàu ở đâu?',from:'en',to:'vi',timestamp:'2026-12-22T10:00:00Z',source:'Phrase card',reviewWarning:true}
test('portable downloads retain wording, language direction, provenance and warning',()=>{
 const restored=parseTranslationDownload(JSON.stringify(translationBundle([entry])))
 assert.equal(restored[0].original,entry.original);assert.equal(restored[0].translation,entry.translation);assert.equal(restored[0].from,'en');assert.equal(restored[0].to,'vi');assert.equal(restored[0].source,'Phrase card');assert.equal(restored[0].reviewWarning,true);assert.notEqual(restored[0].id,entry.id)
})
test('HTML downloads are self-contained, indexed and escape untrusted text',()=>{
 const html=translationHTML([{...entry,original:'<img src=x onerror=alert(1)>',translation:'</script><script>alert(1)</script>'},{...entry,id:'two',from:'ar',to:'en',original:'مرحبا',translation:'Hello'}])
 assert.match(html,/href="#entry-en-vi-0"/);assert.match(html,/dir="rtl"/);assert.match(html,/Content-Security-Policy/);assert.ok(!html.includes('<img src=x'));assert.ok(!html.includes('<script>alert(1)</script>'));assert.ok(html.includes('\\u003c/script\\u003e'));assert.equal((html.match(/<script /g)??[]).length,1)
})
test('imports reject log files, unsupported formats, missing text, oversized originals and invalid directions',()=>{
 for(const value of [{entries:[entry]},translationBundle([{...entry,from:'xx'} as unknown as SavedTranslation]),translationBundle([{...entry,to:'en'}]),translationBundle([{...entry,original:'x'.repeat(501)}]),translationBundle([{...entry,translation:''}]),translationBundle([{...entry,timestamp:'bad'}]),{...translationBundle([entry]),version:2}])assert.throws(()=>parseTranslationDownload(JSON.stringify(value)))
})
test('reimport merges exact bilingual duplicates while preserving different translations',()=>{
 const imported=parseTranslationDownload(JSON.stringify(translationBundle([entry,{...entry,id:'two',translation:'Nhà ga ở đâu?'}])))
 const merged=mergeSavedTranslations([entry],imported);assert.equal(merged.length,2);assert.ok(merged.some(e=>e.id==='one'));assert.ok(merged.some(e=>e.translation==='Nhà ga ở đâu?'))
})

test('HTML import reads only inert JSON data and roundtrips exact text without building an HTML document',()=>{
 const original={...entry,translation:'A < B & </script> stays literal.'}
 const imported=parseTranslationDownload(translationHTML([original]));assert.equal(imported[0].translation,original.translation)
 assert.throws(()=>parseTranslationDownload('<img src="https://example.invalid/track"><script>not a download</script>'))
})
