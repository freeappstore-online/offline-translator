import { useEffect, useRef, useState } from 'react'
import { engines, type Engine, type Language } from './model-options'
import { LanguagePicker } from './LanguagePicker'
import { recognizeImage, releaseOcr } from './ocr-engine'
import { renderTranslatedPhoto } from './camera-export'
import { fitOverlayText, type OcrRegion } from './camera-overlay'
import { ReadAloud } from './ReadAloud'
import { t } from './i18n'
import { logOcr } from './ocr-log'
const control = 'min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-sm disabled:opacity-50'
const action = 'min-h-11 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent disabled:opacity-50'
function PhotoToolIcon({kind}: {kind: 'copy' | 'download'}) {return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{kind==='copy'?<><rect x="8" y="7" width="12" height="14" rx="1"/><path d="M16 3H4v14"/></>:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>}</svg>}
type Result = { text: string; source: string; personal?: boolean; reviewWarning?: boolean }
type Region = OcrRegion & { translation?: Result; error?: string }
export function CameraTranslation({ onTranslate, engine }: { engine: Engine; onTranslate: (text: string, from: Language, to: Language, engine: Engine, signal: AbortSignal, report: (status: string) => void) => Promise<Result> }) {
  const [from,setFrom]=useState<Language>('en'),[to,setTo]=useState<Language>('vi'),[model,setModel]=useState(engine)
  const [image,setImage]=useState(''),[size,setSize]=useState({width:0,height:0}),[regions,setRegions]=useState<Region[]>([]),[plainText,setPlainText]=useState(''),[status,setStatus]=useState('')
  const [exporting,setExporting]=useState(false)
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState<number>(),[view,setView]=useState<'original'|'recognized'|'translated'>('recognized'),[zoom,setZoom]=useState(false),[selected,setSelected]=useState<string>()
  const fontStack=useRef('')
  const request=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null),photo=useRef<HTMLInputElement>(null),run=useRef(0),measurement=useRef<CanvasRenderingContext2D|null>(null)
  useEffect(()=>()=>{run.current++;request.current?.abort();void releaseOcr()},[])
  const active=regions.find(region=>region.id===selected)
  const translated=regions.filter(region=>region.translation).length
  function clearTranslations(){setStatus('Language or model changed. Translate the image again.');setRegions(previous=>previous.map(({translation: _translation,error: _error,...region})=>region));setView('recognized')}
  async function recognize(value=image) {
    request.current?.abort();const id=++run.current,controller=new AbortController();request.current=controller
    setBusy(true);setRegions([]);setPlainText('');setSelected(undefined);setView('recognized');setStatus('Preparing camera recognition…');setProgress(undefined)
    const timer=window.setTimeout(()=>controller.abort(),180000)
    try {
      const result=await recognizeImage(value,from,controller.signal,(message,percent)=>{if(run.current===id){setStatus(message);setProgress(percent)}})
      if(run.current!==id)return
      setRegions(result.regions);setPlainText(result.text)
      setStatus(result.regions.length?'Text highlighted. Translating on the photo…':'Could not locate text on the photo. Try a clearer image.')
      logOcr({from,text:result.text,confidence:result.confidence,preparationMs:result.preparationMs,inferenceMs:result.inferenceMs})
      if(result.regions.length){
        clearTimeout(timer)
        // Paint recognition highlights before progressive translation overlays start.
        await new Promise<void>(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())))
        if(run.current!==id||controller.signal.aborted)return
        await translate(undefined,result.regions)
      }
    } catch(error){if(run.current===id){setStatus(controller.signal.aborted?'Camera recognition canceled.':String(error));logOcr({from,error:String(error)})}}
    finally{clearTimeout(timer);if(run.current===id){request.current=null;setBusy(false);setProgress(undefined)}}
  }
  async function choose(file?: File) {
    if(!file)return
    if(!/^image\//.test(file.type)||file.size>20*1024*1024){setStatus('Choose an image smaller than 20 MB.');return}
    request.current?.abort();const id=++run.current;setBusy(true);setImage('');setRegions([]);setPlainText('');setSelected(undefined);setStatus('Preparing image…');setZoom(false)
    const url=URL.createObjectURL(file)
    try {
      const bitmap=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not read this image. Try JPG or PNG.'));img.src=url})
      if(run.current!==id)return
      const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)
      const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare the image.')
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const value=canvas.toDataURL('image/png');setImage(value);setSize({width:canvas.width,height:canvas.height});await recognize(value)
    }catch(error){if(run.current===id){setStatus(String(error));setBusy(false)}}finally{URL.revokeObjectURL(url)}
  }
  async function translate(only?: string, snapshot=regions) {
    request.current?.abort();const id=++run.current,controller=new AbortController();request.current=controller;setBusy(true);setView('translated');setProgress(undefined)
    const pending=snapshot.filter(region=>only?region.id===only:!region.translation)
    let failures=0
    try {
      for(let index=0;index<pending.length;index++) {
        controller.signal.throwIfAborted();const region=pending[index]
        setStatus(t('Translating area {current} of {total}',{current:index+1,total:pending.length}))
        try {
          if(!region.text.trim())throw new Error(t('Enter text for this area before translating.'))
          if(region.text.length>500)throw new Error(t('This area is too long. Shorten its text to 500 characters or fewer.'))
          const result=await onTranslate(region.text,from,to,model,controller.signal,message=>{if(run.current===id)setStatus(t('Translating area {current} of {total}',{current:index+1,total:pending.length})+' · '+message)})
          if(run.current!==id)return;controller.signal.throwIfAborted()
          setRegions(previous=>previous.map(item=>item.id===region.id?{...item,translation:result,error:undefined}:item))
        }catch(error){if(controller.signal.aborted)throw error;failures++;if(run.current===id)setRegions(previous=>previous.map(item=>item.id===region.id?{...item,error:String(error)}:item))}
      }
      if(run.current===id)setStatus(failures?'Some areas could not be translated. Tap a highlighted area to inspect or retry.':'Translations are shown on the photo. Tap an area to inspect or edit.')
    }catch(error){if(run.current===id)setStatus(controller.signal.aborted?'Translation canceled. Completed areas are kept.':String(error))}
    finally{if(run.current===id){request.current=null;setBusy(false);setProgress(undefined)}}
  }
  function closeImage(){run.current++;request.current?.abort();request.current=null;void releaseOcr();setImage('');setRegions([]);setPlainText('');setSelected(undefined);setStatus('');setBusy(false);setProgress(undefined);setZoom(false);setExporting(false)}
  async function copyText(){
    const value=view==='original'||view==='recognized'?regions.map(region=>region.text).join('\n\n')||plainText:regions.filter(region=>region.translation).map(region=>region.translation!.text).join('\n\n')
    try{await navigator.clipboard.writeText(value);setStatus(view==='translated'&&translated<regions.length?'Copied completed translations. Some areas are not translated yet.':'Text copied.')}catch{setStatus('Could not copy text. Check clipboard permission and try again.')}
  }
  async function downloadTranslation(){
    const id=run.current;setExporting(true)
    try{
      const style=getComputedStyle(document.documentElement),font=getComputedStyle(document.body).fontFamily
      const blob=await renderTranslatedPhoto(image,size,regions,{panel:style.getPropertyValue('--panel').trim(),ink:style.getPropertyValue('--ink').trim(),accent:style.getPropertyValue('--accent').trim(),highlight:style.getPropertyValue('--secondary').trim(),font})
      if(run.current!==id)return
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`translated-photo-${from}-${to}.png`;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
      setStatus(translated<regions.length?'Downloaded a partial translation. Highlighted areas are not translated yet.':'Translated photo downloaded.')
    }catch{if(run.current===id)setStatus('Could not download the translated photo. Please try again.')}finally{if(run.current===id)setExporting(false)}
  }
  function measure(text: string,fontSize: number){measurement.current??=document.createElement('canvas').getContext('2d');if(!measurement.current)return text.length*fontSize*0.6;fontStack.current ||= getComputedStyle(document.body).fontFamily;measurement.current.font=`${fontSize}px ${fontStack.current}`;return measurement.current.measureText(text).width}
  return <section className="mx-auto max-w-xl space-y-4 rounded-3xl bg-panel p-4 text-ink sm:p-5">
    <h2 className="text-xl font-bold">{t('Camera translation')}</h2>
    <div className="grid grid-cols-2 items-end gap-3"><LanguagePicker label="Translate from" value={from} disabled={busy} onChange={value=>{setFrom(value);if(value===to)setTo(from);setRegions([]);setPlainText('');setSelected(undefined)}}/><LanguagePicker label="Translate to" value={to} disabled={busy} onChange={value=>{setTo(value);if(value===from){setFrom(to);setRegions([]);setPlainText('')}else clearTranslations()}}/></div>
    <p className="text-xs text-muted">{t('Images stay on this device. Download the camera language once while online.')}</p>
    <input ref={input} className="hidden" tabIndex={-1} type="file" accept="image/*" aria-label={t('Choose photo')} onChange={event=>{void choose(event.target.files?.[0]);event.target.value=''}}/>
    <input ref={photo} className="hidden" tabIndex={-1} type="file" accept="image/*" capture="environment" aria-label={t('Take photo')} onChange={event=>{void choose(event.target.files?.[0]);event.target.value=''}}/>
    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={control} onClick={()=>photo.current?.click()}>{t('Take photo')}</button><button type="button" disabled={busy} className={control} onClick={()=>input.current?.click()}>{t('Choose photo')}</button></div>
    {image && <>
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-line bg-paper p-2" role="toolbar" aria-label={t('Photo translation tools')}>
        <button type="button" role="switch" aria-checked={view==='original'} className="flex min-h-11 items-center gap-2 rounded-xl px-2 text-sm font-semibold" onClick={()=>setView(view==='original'?(translated?'translated':'recognized'):'original')}><span>{t('Show original')}</span><span aria-hidden="true" className={`flex h-6 w-10 items-center rounded-full px-0.5 ${view==='original'?'bg-accent justify-end':'bg-line justify-start'}`}><span className="size-5 rounded-full bg-panel"/></span></button>
        <button type="button" disabled={!plainText&&!regions.length || view==='translated'&&!translated} className={control+' flex items-center gap-2'} onClick={()=>void copyText()}><PhotoToolIcon kind="copy"/>{t('Copy text')}</button>
        <button type="button" disabled={busy||exporting||!translated} className={control+' flex items-center gap-2'} onClick={()=>void downloadTranslation()}><PhotoToolIcon kind="download"/>{t(exporting?'Preparing download…':'Download translation')}</button>
        <button type="button" aria-label={t('Close photo')} className="ml-auto flex size-11 items-center justify-center rounded-full text-xl text-muted" onClick={closeImage}>×</button>
      </div>
      <div className="overflow-auto rounded-2xl border border-line bg-paper">
        <svg viewBox={`0 0 ${size.width} ${size.height}`} className={zoom?'block w-[200%] max-w-none':'block w-full'} role="group" aria-label={t(view==='translated'?'Photo with translation overlays':view==='recognized'?'Photo with recognized text highlights':'Selected image')}>
          <image href={image} width={size.width} height={size.height}/>
          {view!=='original'&&regions.map(region=>{const box=region.box,result=view==='translated'?region.translation:undefined,fit=result?fitOverlayText(result.text,box,measure):undefined;return <g key={region.id} role="button" tabIndex={0} aria-label={t('Inspect area: {text}',{text:region.text})} onClick={()=>setSelected(region.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelected(region.id)}}} className="cursor-pointer">
            <title>{result?result.text:region.text}</title>
            {result?<><rect x={box.x0} y={box.y0} width={box.x1-box.x0} height={box.y1-box.y0} className="fill-panel stroke-accent" strokeWidth={2}/><text x={box.x0+4} y={box.y0+3+fit!.size} fontSize={fit!.size} className="fill-ink font-sans" lang={to}>{fit!.lines.map((line,index)=><tspan key={index} x={box.x0+4} dy={index?fit!.lineHeight:0}>{line}</tspan>)}</text></>: (region.lines.length?region.lines:[box]).map((line,index)=><rect key={index} x={line.x0} y={line.y0} width={line.x1-line.x0} height={line.y1-line.y0} className={region.error?'fill-warning/20 stroke-warning':'fill-secondary/20 stroke-secondary'} strokeWidth={2}/>)}
            {selected===region.id && <rect x={box.x0} y={box.y0} width={box.x1-box.x0} height={box.y1-box.y0} fill="none" className="stroke-accent" strokeWidth={4}/>}
          </g>})}
        </svg>
      </div>
      <div className="flex flex-wrap gap-2"><button type="button" className={control} aria-pressed={view==='recognized'} disabled={!regions.length} onClick={()=>setView(view==='recognized'?'translated':'recognized')}>{t('Highlight recognized text')}</button><button type="button" className={control} aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{t(zoom?'Fit photo':'Zoom photo')}</button><button type="button" disabled={busy} className={control} onClick={()=>void recognize()}>{t('Read text again')}</button>{regions.some(region=>!region.translation) && <button type="button" disabled={busy} className={action} onClick={()=>void translate()}>{t(translated?'Translate remaining areas':'Translate image')}</button>}</div>
      {!!regions.length && <p className="text-xs text-muted">{t('Translations stay on the photo. Tap an area to inspect it.')} {t('{done} of {total} areas translated',{done:translated,total:regions.length})}</p>}
    </>}
    {busy && <button type="button" className={control} onClick={()=>request.current?.abort()}>{t('Cancel')}</button>}
    {status && <p role="status" className="text-xs text-muted">{t(status)}{progress!==undefined?` ${progress}%`:''}</p>}
    {regions.some(region=>region.translation?.reviewWarning) && <p className="rounded-xl bg-warning/15 p-3 text-xs text-warning">{t('High risk · pending human review. Confirm wording with a native speaker before relying on this in an emergency.')}</p>}
    {active && <section className="space-y-3 rounded-2xl border border-line bg-paper p-3" aria-label={t('Selected text area')}><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{t('Selected text area')}</h3><button className={control} onClick={()=>setSelected(undefined)}>{t('Close')}</button></div><label className="block text-xs font-semibold">{t('Recognized text')}<textarea className={control+' mt-1 min-h-20 w-full text-base'} disabled={busy} lang={from} value={active.text} onChange={event=>{const value=event.target.value;setRegions(previous=>previous.map(region=>region.id===active.id?{...region,text:value,translation:undefined,error:undefined}:region));setStatus('Text changed. Translate this area again.')}}/></label>{active.translation && <><p lang={to} className="wrap-anywhere text-lg">{active.translation.text}</p><p className="text-xs text-muted">{active.translation.source}</p><ReadAloud text={active.translation.text} language={to}/>{active.translation.reviewWarning && <p className="text-xs text-warning">{t('High risk · pending human review. Confirm wording with a native speaker before relying on this in an emergency.')}</p>}</>}{active.error && <p role="status" className="text-xs text-danger">{active.error}</p>}<div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={busy||!active.text.trim()} onClick={()=>void translate(active.id)}>{t(active.translation?'Translate again':'Translate area')}</button></div></section>}

    <details><summary className="min-h-11 cursor-pointer py-3 text-sm text-muted">{t('Translation settings')}</summary><label className="block text-sm">{t('Translation model')}<select disabled={busy} className={control+' mt-1 w-full'} value={model} onChange={event=>{setModel(event.target.value as Engine);clearTranslations()}}>{Object.entries(engines).map(([id,name])=><option key={id} value={id}>{name.split(' · ')[0]}</option>)}</select></label></details>
  </section>
}
