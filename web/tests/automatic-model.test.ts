import test from 'node:test'
import assert from 'node:assert/strict'
import {chooseInstalled} from '../src/automatic-model.ts'
test('automatic selection never chooses a missing download',()=>{
 assert.equal(chooseInstalled('en','vi',{}),undefined)
 assert.equal(chooseInstalled('en','vi',{opus:true}),'opus')
 assert.equal(chooseInstalled('en','vi',{multilingual:true}),'multilingual')
})
test('both English–Vietnamese downloads use the observed stronger candidate in either direction',()=>{
 assert.equal(chooseInstalled('en','vi',{opus:true,multilingual:true}),'multilingual')
 assert.equal(chooseInstalled('vi','en',{opus:true,multilingual:true}),'multilingual')
})
