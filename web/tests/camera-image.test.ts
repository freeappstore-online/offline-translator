import test from 'node:test'
import assert from 'node:assert/strict'
import { cropBox } from '../src/camera-image'
test('crop selections use image coordinates, support reversed dragging and stay within the source',()=>{
 const size={width:1200,height:800}
 assert.deepEqual(cropBox({x:900.2,y:700.1},{x:100.8,y:30.9},size),{x0:100,y0:30,x1:901,y1:701})
 assert.deepEqual(cropBox({x:-50,y:-2},{x:2000,y:900},size),{x0:0,y0:0,x1:1200,y1:800})
 assert.equal(cropBox({x:10,y:10},{x:15,y:300},size),undefined)
 assert.equal(cropBox({x:NaN,y:10},{x:300,y:300},size),undefined)
})
