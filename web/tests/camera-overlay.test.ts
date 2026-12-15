import test from 'node:test'
import assert from 'node:assert/strict'
import { extractOcrRegions, fitOverlayText, sampleOverlayColors } from '../src/camera-overlay'
test('OCR paragraph regions retain original coordinates and line highlights, and omit unusable regions',()=>{
 const box={x0:10,y0:20,x1:210,y1:80},line={x0:10,y0:20,x1:150,y1:40}
 const regions=extractOcrRegions([{paragraphs:[{text:'  Hello\nworld ',confidence:92,bbox:box,lines:[{bbox:line}]},{text:' ',confidence:0,bbox:box},{text:'invalid',confidence:2,bbox:{...box,x1:0}}]}])
 assert.equal(regions.length,1);assert.equal(regions[0].text,'Hello\nworld');assert.deepEqual(regions[0].box,box);assert.deepEqual(regions[0].lines,[line]);assert.equal(regions[0].confidence,92)
 assert.deepEqual(extractOcrRegions(null),[])
})
test('overlay wrapping fits long translations and CJK within the OCR region without dropping characters',()=>{
 const box={x0:0,y0:0,x1:160,y1:70},measure=(text:string,size:number)=>[...text].length*size*0.55
 for(const text of ['A much longer translated sentence than the original.','请问火车站在哪里？这个方向对吗？','averylongunbrokentokenwithoutspaces']){
  const result=fitOverlayText(text,box,measure)
  assert.ok(result.lines.length*result.lineHeight<=64)
  assert.ok(result.lines.every(line=>measure(line,result.size)<=152))
  assert.equal(result.lines.join('').replace(/\s/g,''),text.replace(/\s/g,''))
 }
})
test('widely separated OCR lines become separate overlay areas while wrapped lines stay together',()=>{
 const lines=[{text:'First sign',bbox:{x0:10,y0:10,x1:200,y1:40}},{text:'Second sign',bbox:{x0:10,y0:200,x1:200,y1:230}}]
 const regions=extractOcrRegions([{paragraphs:[{text:'First sign\nSecond sign',confidence:90,bbox:{x0:10,y0:10,x1:200,y1:230},lines}]}])
 assert.deepEqual(regions.map(region=>region.text),['First sign','Second sign'])
 assert.deepEqual(regions[0].box,lines[0].bbox)
 const wrapped=extractOcrRegions([{paragraphs:[{text:'First sign\nSecond sign',confidence:90,bbox:{x0:10,y0:10,x1:200,y1:80},lines:[lines[0],{...lines[1],bbox:{x0:10,y0:50,x1:200,y1:80}}]}]}])
 assert.equal(wrapped.length,1)
})
test('short translations retain source text scale instead of inflating to fill a paragraph',()=>{
 const box={x0:0,y0:0,x1:500,y1:240},line={x0:0,y0:0,x1:300,y1:24}
 const result=fitOverlayText('A short translation',box,(text,size)=>text.length*size*0.55,[line])
 assert.ok(result.size<=24);assert.ok(result.paddingY>0)
})

test('photo colours replace theme panels and keep light text on dark backgrounds',()=>{
 const pixels=new Uint8ClampedArray(40*40*4)
 for(let i=0;i<pixels.length;i+=4){pixels[i]=8;pixels[i+1]=40;pixels[i+2]=120;pixels[i+3]=255}
 assert.deepEqual(sampleOverlayColors(pixels,40,40,{x0:2,y0:2,x1:38,y1:38}),{background:'rgb(8,40,120)',foreground:'#ffffff'})
 for(let i=0;i<pixels.length;i+=4){pixels[i]=248;pixels[i+1]=245;pixels[i+2]=235}
 assert.equal(sampleOverlayColors(pixels,40,40,{x0:0,y0:0,x1:40,y1:40}).foreground,'#171717')
})
