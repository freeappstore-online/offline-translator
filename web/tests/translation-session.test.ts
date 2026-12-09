import test from 'node:test'
import assert from 'node:assert/strict'
import {resultForDraft} from '../src/translation-session'
test('restoring another model cannot attach its old result to edited text',()=>{
 const previous={original:'Hello.',text:'Xin chào.',source:'OPUS-MT'}
 assert.equal(resultForDraft(previous,'Goodbye.'),undefined)
 assert.equal(resultForDraft(previous,'Hello.'),previous)
 assert.equal(resultForDraft(previous,'  Hello.  '),previous)
 assert.equal(resultForDraft(previous,''),undefined)
})
test('result identity preserves meaningful names, numbers and accents',()=>{
 const previous={original:'Tôi cần đến Huế lúc 7 giờ.',text:'I need to go to Hue at seven.',source:'M2M100'}
 assert.equal(resultForDraft(previous,'Tôi cần đến Huế lúc 8 giờ.'),undefined)
 assert.equal(resultForDraft(previous,'Toi can den Hue luc 7 gio.'),undefined)
 assert.equal(resultForDraft({text:'legacy',source:'old'},previous.original),undefined)
})
