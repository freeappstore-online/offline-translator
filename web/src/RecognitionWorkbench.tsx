import {useEffect,useRef,useState} from 'react'
import {languageCodes,languageCatalog,type Language} from './languages'
import {recognitionScore} from './recognition-quality'
import {speechModels} from './speech-model'
import {transcribeSpeech,releaseSpeech} from './speech-engine'
import {SpeechAudio} from './speech-audio'
import {recognizeImage,releaseOcr} from './ocr-engine'
import {buildFingerprint} from './translation-log'
const field='mt-1 w-full rounded-xl border border-line bg-paper p-3 text-ink'
/** Files stay on-device. Evaluation is explicit; references require reviewer provenance. */
export function RecognitionWorkbench(){
 const [language,setLanguage]=useState<Language>('en'),[file,setFile]=useState<File>(),[reference,setReference]=useState(''),[reviewer,setReviewer]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false),[rows,setRows]=useState<object[]>([])
 const abort=useRef<AbortController|null>(null)
 useEffect(()=>()=>{abort.current?.abort();releaseSpeech();void releaseOcr()},[])
 async function run(){
  if(!file||!reference.trim()||!reviewer.trim())return
  if(file.size>20*1024*1024){setStatus('Use a sample smaller than 20 MB.');return}
  const controller=new AbortController();abort.current=controller;setBusy(true);setRows([])
  const common={at:new Date().toISOString(),language,fileName:file.name,fileBytes:file.size,reference,referenceProvenance:reviewer,build:buildFingerprint,qualityStatus:'reference-comparison-only'}
  const results:object[]=[]
  try{
   if(file.type.startsWith('audio/')){
    const context=new AudioContext();let audio:AudioBuffer
    try{audio=await context.decodeAudioData(await file.arrayBuffer())}finally{await context.close()}
    if(audio.duration>60)throw new Error('Use a recording of at most 60 seconds.')
    const mono=new Float32Array(audio.length)
    for(let channel=0;channel<audio.numberOfChannels;channel++){const data=audio.getChannelData(channel);for(let i=0;i<data.length;i++)mono[i]+=data[i]/audio.numberOfChannels}
    const pcm=new SpeechAudio(audio.sampleRate,60);pcm.append(mono);const samples=pcm.samples()
    for(const profile of ['compact','enhanced'] as const){
     controller.signal.throwIfAborted();setStatus('Comparing '+profile+' speech recognition…')
     const result=await transcribeSpeech(samples.slice(),language,controller.signal,setStatus,undefined,profile)
     results.push({...common,stage:'speech',model:speechModels[profile],durationMs:audio.duration*1000,...result,score:recognitionScore(reference,result.text??'')});setRows([...results])
    }
   }else if(file.type.startsWith('image/')){
    const image=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result));reader.onerror=()=>reject(reader.error);reader.readAsDataURL(file)})
    const result=await recognizeImage(image,language,controller.signal,setStatus)
    results.push({...common,stage:'camera',model:'Tesseract.js 6.0.1 / best_int',text:result.text,confidence:result.confidence,preparationMs:result.preparationMs,inferenceMs:result.inferenceMs,score:recognitionScore(reference,result.text)})
    setRows(results)
   }else throw new Error('Choose a photo or a browser-decodable audio file.')
   setStatus('Comparison complete. Character error is useful across scripts; word error depends on word boundaries. This does not assess translation meaning.')
  }catch(error){setStatus(controller.signal.aborted?'Canceled':String(error))}finally{setBusy(false);releaseSpeech();void releaseOcr()}
 }
 function download(){const url=URL.createObjectURL(new Blob([JSON.stringify(rows,null,2)],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='recognition-quality.json';link.click();URL.revokeObjectURL(url)}
 return <section className="space-y-3 rounded-2xl border border-line bg-panel p-4 text-ink"><h2 className="text-xl font-bold">Recognition quality · 12 languages</h2><p className="text-sm text-muted">Compare the same recording with both speech models, or check OCR against corrected text. Files remain on this device. Running may download model files. Use real accents, noise, signs and names; keep holdout samples separate.</p><label className="block text-sm">Language<select disabled={busy} className={field} value={language} onChange={e=>setLanguage(e.target.value as Language)}>{languageCodes.map(code=><option key={code} value={code}>{languageCatalog[code].name}</option>)}</select></label><label className="block text-sm">Photo or audio sample<input disabled={busy} className={field} type="file" accept="image/*,audio/*" onChange={e=>setFile(e.target.files?.[0])}/></label><label className="block text-sm">Correct transcript<textarea disabled={busy} className={field} value={reference} onChange={e=>setReference(e.target.value)}/></label><label className="block text-sm">Reference reviewer and provenance<input disabled={busy} className={field} value={reviewer} onChange={e=>setReviewer(e.target.value)}/></label><div className="flex flex-wrap gap-2"><button className="min-h-11 rounded-full bg-accent px-4 text-on-accent disabled:opacity-50" disabled={busy||!file||!reference.trim()||!reviewer.trim()} onClick={()=>void run()}>Run local comparison</button>{busy&&<button onClick={()=>abort.current?.abort()}>Cancel</button>}<button className="min-h-11 rounded-full border border-line px-4 disabled:opacity-50" disabled={!rows.length} onClick={download}>Export evidence JSON</button></div><p role="status" className="text-sm text-muted">{status}</p>{rows.length>0&&<div className="space-y-2">{rows.map((raw,index)=>{const row=raw as {text?:string;stage?:string;score?:ReturnType<typeof recognitionScore>;inferenceMs?:number};return <article key={index} className="rounded-xl border border-line bg-paper p-3"><h3 className="font-semibold">{row.stage==='camera'?'Camera recognition':index===0?'Compact voice recognition':'Enhanced voice recognition'}</h3><p className="my-2 wrap-anywhere" lang={language}>{row.text}</p>{row.score&&<p className="text-sm text-muted">Character error: {(row.score.characterErrorRate*100).toFixed(1)}% · Word error: {(row.score.wordErrorRate*100).toFixed(1)}% · {Math.round(row.inferenceMs??0)} ms inference</p>}<details className="mt-2 text-xs text-muted"><summary className="min-h-11 cursor-pointer py-3">Reference and technical evidence</summary><pre className="max-h-64 overflow-auto whitespace-pre-wrap">{JSON.stringify(raw,null,2)}</pre></details></article>})}</div>}</section>
}
