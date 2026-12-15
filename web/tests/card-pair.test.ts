import test from 'node:test'
import assert from 'node:assert/strict'
import {cardsForPair} from '../src/card-pair'
import type {Phrase} from '../src/phrases'
import type {PersonalCard} from '../src/personal-cards'
const shared:Phrase={id:'hello',category:'essentials',en:'Hello',vi:'Xin chào',zh:'你好'}
const personal:PersonalCard={id:'trip',source:'es',original:'Hola',translations:{fr:{text:'Bonjour',origin:'user'},en:{text:'Hello',origin:'user'}},useInTranslate:false,createdAt:'2026-12-15',updatedAt:'2026-12-15'}
test('built-in cards respect reverse and non-English directions',()=>{
 assert.deepEqual(cardsForPair([shared],[],'vi','en').map(({original,text})=>[original,text]),[['Xin chào','Hello']])
 assert.deepEqual(cardsForPair([shared],[],'zh','vi').map(({original,text})=>[original,text]),[['你好','Xin chào']])
})
test('unsupported built-in pairs never substitute another language; personal cards match both sides',()=>{
 assert.equal(cardsForPair([shared],[personal],'ja','ko').length,0)
 assert.deepEqual(cardsForPair([shared],[personal],'fr','es').map(({original,text})=>[original,text]),[['Bonjour','Hola']])
 assert.deepEqual(cardsForPair([shared],[personal],'es','fr').map(({original,text})=>[original,text]),[['Hola','Bonjour']])
 assert.equal(cardsForPair([shared],[personal],'es','es').length,0)
})
