// Development-only browser fixture. Not imported by the production entry point.
import React from 'react'
import {createRoot} from 'react-dom/client'
import {CameraTranslation} from '../src/CameraTranslation'
import '../src/index.css'
import {seedWorkspaceSession} from '../src/workspace-session'
const state={calls:[] as string[],fail:false,delay:0}
Object.assign(window,{cameraFixture:state})
export function mountCameraFixture(snapshot?:{image:string;size:{width:number;height:number};regions:unknown[]}){
 if(snapshot){seedWorkspaceSession('camera:image',snapshot.image);seedWorkspaceSession('camera:size',snapshot.size);seedWorkspaceSession('camera:regions',snapshot.regions);seedWorkspaceSession('camera:original',{image:snapshot.image,size:snapshot.size})}
 document.body.innerHTML='<div id="camera-fixture" style="height:calc(100dvh - 20px);max-width:1600px;margin:10px auto;padding:0 20px;display:flex;flex-direction:column"></div>'
 createRoot(document.getElementById('camera-fixture')!).render(<CameraTranslation initialPair={{from:'en',to:'vi'}} onPairChange={()=>{}} engine="multilingual" onTranslate={async(text,_from,_to,_engine,signal)=>{state.calls.push(text);if(text.length>500)throw new Error('Fixture rejected oversized input');if(state.delay)await new Promise(r=>setTimeout(r,state.delay));signal.throwIfAborted();if(state.fail)throw new Error('Fixture translation model unavailable');return {text:text.trim()==='Menu'?'Thực đơn':'[Fixture VI] '+text+' — bản dịch dùng để kiểm tra bố cục, không phải đánh giá chất lượng mô hình.',source:'Controlled browser fixture'}}}/> )
}
