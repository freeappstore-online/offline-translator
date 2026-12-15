import {useWorkspaceSession} from './workspace-session'
import { languageCatalog, type Language } from './languages'
import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { type Engine } from './model-options'
import { LanguagePicker } from './LanguagePicker'
import { recognizeImage, releaseOcr } from './ocr-engine'
import { renderTranslatedPhoto } from './camera-export'
import { fitOverlayText, photoOverlayColors, type OverlayColors, type OcrRegion } from './camera-overlay'
import { cropBox, transformPhoto } from './camera-image'
import type { ImageBox } from './camera-overlay'
import { ReadAloud } from './ReadAloud'
import { t,languageName } from './i18n'
import { logOcr } from './ocr-log'
const control = 'min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-sm disabled:opacity-50'
const action = 'min-h-11 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent disabled:opacity-50'
function PhotoToolIcon({kind}: {kind: 'copy' | 'download' | 'camera' | 'image'}) {return <svg aria-hidden="true" viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{kind==='camera'?<><path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="3"/></>:kind==='image'?<><rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 4 4 3-3 5 5"/></>:kind==='copy'?<><rect x="8" y="7" width="12" height="14" rx="1"/><path d="M16 3H4v14"/></>:<><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></>}</svg>}
type Result = { text: string; source: string; personal?: boolean; reviewWarning?: boolean }
type Region = OcrRegion & { translation?: Result; error?: string }
export function CameraTranslation({ onTranslate, engine, initialPair, onPairChange }: { initialPair:{from:Language;to:Language};onPairChange:(from:Language,to:Language)=>void;engine: Engine; onTranslate: (text: string, from: Language, to: Language, engine: Engine, signal: AbortSignal, report: (status: string) => void) => Promise<Result> }) {
  const [from,setFrom]=useWorkspaceSession<Language>('camera:from',initialPair.from),[to,setTo]=useWorkspaceSession<Language>('camera:to',initialPair.to)
  useEffect(()=>{if(from!==initialPair.from||to!==initialPair.to){request.current?.abort();run.current++;setBusy(false);setProgress(undefined);setStatus('')}if(from!==initialPair.from){setRegions([]);setPlainText('');setSelected(undefined)}else if(to!==initialPair.to){setRegions(previous=>previous.map(({translation:_translation,error:_error,...region})=>region))}setFrom(initialPair.from);setTo(initialPair.to)},[initialPair.from,initialPair.to])
  const model=engine
  const [overlayEngine,setOverlayEngine]=useWorkspaceSession<Engine>('camera:overlay-engine',engine)
  const [image,setImage]=useWorkspaceSession('camera:image',''),[size,setSize]=useWorkspaceSession('camera:size',{width:0,height:0}),[regions,setRegions]=useWorkspaceSession<Region[]>('camera:regions',[]),[plainText,setPlainText]=useWorkspaceSession('camera:text',''),[status,setStatus]=useState('')
  const [exporting,setExporting]=useState(false)
  const [overlayColors,setOverlayColors]=useState<Record<string,OverlayColors>>({})
  useEffect(()=>{let canceled=false;setOverlayColors({});if(image&&regions.length)void photoOverlayColors(image,regions).then(colors=>{if(!canceled)setOverlayColors(colors)}).catch(()=>{});return ()=>{canceled=true}},[image,regions.map(region=>region.id).join(',')])
  const [setupOpen,setSetupOpen]=useState(false)
  const [busy,setBusy]=useState(false),[progress,setProgress]=useState<number>(),[view,setView]=useWorkspaceSession<'original'|'recognized'|'translated'>('camera:view','recognized'),[zoom,setZoom]=useState(false),[selected,setSelected]=useState<string>()
  const [cropping,setCropping]=useState(false),[crop,setCrop]=useState<ImageBox>(),[autoTranslate,setAutoTranslate]=useWorkspaceSession('camera:auto',true)
  const cropStart=useRef<{x:number;y:number}|undefined>(undefined)
  const [originalPhoto,setOriginalPhoto]=useWorkspaceSession<{image:string;size:{width:number;height:number}}|undefined>('camera:original',undefined)
  const fontStack=useRef('')
  const request=useRef<AbortController|null>(null),input=useRef<HTMLInputElement>(null),photo=useRef<HTMLInputElement>(null),run=useRef(0),measurement=useRef<CanvasRenderingContext2D|null>(null)
  useEffect(()=>()=>{run.current++;request.current?.abort();void releaseOcr()},[])
  const active=regions.find(region=>region.id===selected)
  const translated=regions.filter(region=>region.translation).length
  function clearTranslations(){setStatus('Language or model changed. Translate the image again.');setRegions(previous=>previous.map(({translation: _translation,error: _error,...region})=>region));setView('recognized')}
  useEffect(()=>{if(overlayEngine!==engine){clearTranslations();setOverlayEngine(engine)}},[engine])
  async function recognize(value=image) {
    request.current?.abort();const id=++run.current,controller=new AbortController();request.current=controller
    setBusy(true);setRegions([]);setPlainText('');setSelected(undefined);setView('recognized');setStatus('Preparing camera recognition…');setProgress(undefined)
    const timer=window.setTimeout(()=>controller.abort(),180000)
    try {
      const result=await recognizeImage(value,from,controller.signal,(message,percent)=>{if(run.current===id){setStatus(message);setProgress(percent)}})
      if(run.current!==id)return
      setRegions(result.regions);setPlainText(result.text)
      setStatus(result.regions.length?(autoTranslate?'Text highlighted. Translating on the photo…':'Text highlighted. Tap an area or translate the image.'):'Could not locate text on the photo. Try a clearer image.')
      logOcr({from,text:result.text,confidence:result.confidence,preparationMs:result.preparationMs,inferenceMs:result.inferenceMs})
      if(result.regions.length && autoTranslate){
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
    request.current?.abort();const id=++run.current;setBusy(true);setImage('');setRegions([]);setPlainText('');setSelected(undefined);setStatus('Preparing image…');setSetupOpen(false);setZoom(false);setCropping(false);setCrop(undefined)
    const url=URL.createObjectURL(file)
    try {
      const bitmap=await new Promise<HTMLImageElement>((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(new Error('Could not read this image. Try JPG or PNG.'));img.src=url})
      if(run.current!==id)return
      const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');canvas.width=Math.round(bitmap.width*scale);canvas.height=Math.round(bitmap.height*scale)
      const context=canvas.getContext('2d');if(!context)throw new Error('Could not prepare the image.')
      context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);context.drawImage(bitmap,0,0,canvas.width,canvas.height)
      const value=canvas.toDataURL('image/png');setImage(value);setSize({width:canvas.width,height:canvas.height});setOriginalPhoto({image:value,size:{width:canvas.width,height:canvas.height}});await recognize(value)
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
      if(run.current===id)setStatus(failures?'Some areas could not be translated. Tap a highlighted area to inspect or retry.':'Tap an area to edit.')
    }catch(error){if(run.current===id)setStatus(controller.signal.aborted?'Translation canceled. Completed areas are kept.':String(error))}
    finally{if(run.current===id){request.current=null;setBusy(false);setProgress(undefined)}}
  }
  function closeImage(){run.current++;request.current?.abort();request.current=null;void releaseOcr();setImage('');setRegions([]);setPlainText('');setSelected(undefined);setStatus('');setBusy(false);setProgress(undefined);setZoom(false);setExporting(false);setCropping(false);setCrop(undefined);setOriginalPhoto(undefined)}
  async function editPhoto(kind: 'rotate'|'crop'|'restore') {
    if(kind==='crop'&&!crop)return
    request.current?.abort();const id=++run.current;setBusy(true);setStatus('Preparing image…')
    try {
      const result=kind==='restore'?originalPhoto:await transformPhoto(image,size,kind==='crop'?crop:undefined)
      if(!result||run.current!==id)return
      setImage(result.image);setSize(result.size);setCropping(false);setCrop(undefined);setZoom(false)
      await recognize(result.image)
    }catch(error){if(run.current===id){setStatus(String(error));setBusy(false)}}
  }
  function cropPoint(event: PointerEvent<SVGSVGElement>) {
    const matrix=event.currentTarget.getScreenCTM();if(!matrix)return undefined
    const point=new DOMPoint(event.clientX,event.clientY).matrixTransform(matrix.inverse())
    return {x:point.x,y:point.y}
  }
  async function copyText(){
    const value=view==='original'||view==='recognized'?regions.map(region=>region.text).join('\n\n')||plainText:regions.filter(region=>region.translation).map(region=>region.translation!.text).join('\n\n')
    try{await navigator.clipboard.writeText(value);setStatus(view==='translated'&&translated<regions.length?'Copied completed translations. Some areas are not translated yet.':'Text copied.')}catch{setStatus('Could not copy text. Check clipboard permission and try again.')}
  }
  async function downloadTranslation(){
    const id=run.current;setExporting(true)
    try{
      const style=getComputedStyle(document.documentElement),font=getComputedStyle(document.body).fontFamily
      const blob=await renderTranslatedPhoto(image,size,regions,{panel:style.getPropertyValue('--panel').trim(),ink:style.getPropertyValue('--ink').trim(),accent:style.getPropertyValue('--accent').trim(),highlight:style.getPropertyValue('--secondary').trim(),font,direction:languageCatalog[to].direction})
      if(run.current!==id)return
      const url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download=`translated-photo-${from}-${to}.png`;link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000)
      setStatus(translated<regions.length?'Downloaded a partial translation. Highlighted areas are not translated yet.':'Translated photo downloaded.')
    }catch{if(run.current===id)setStatus('Could not download the translated photo. Please try again.')}finally{if(run.current===id)setExporting(false)}
  }
  function measure(text: string,fontSize: number){measurement.current??=document.createElement('canvas').getContext('2d');if(!measurement.current)return text.length*fontSize*0.6;fontStack.current ||= getComputedStyle(document.body).fontFamily;measurement.current.font=`${fontSize}px ${fontStack.current}`;return measurement.current.measureText(text).width}
  return <section data-image={Boolean(image)} className="camera-workspace mx-auto w-full space-y-4 rounded-3xl bg-panel p-4 text-ink sm:p-5 lg:grid lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-6 lg:space-y-0 lg:p-6">
    <div className="camera-controls space-y-4 lg:col-span-2"><h2 className="sr-only">{t('Camera translation')}</h2>
    {image&&<p className="text-xs text-muted">{languageName(from)} → {languageName(to)}</p>}
    <details open={!image||setupOpen} onToggle={event=>{if(image)setSetupOpen(event.currentTarget.open)}}><summary className={image?'min-h-11 cursor-pointer py-2 text-sm font-semibold text-accent':'hidden'}>{t('Change photo or languages')}</summary><div className="space-y-3">
    <div className="grid grid-cols-2 items-end gap-3"><LanguagePicker label="Translate from" value={from} disabled={busy} onChange={value=>{onPairChange(value,value===to?from:to);setFrom(value as Language);if(value===to)setTo(from);setRegions([]);setPlainText('');setSelected(undefined)}}/><LanguagePicker label="Translate to" value={to} disabled={busy} onChange={value=>{onPairChange(value===from?to:from,value);setTo(value as Language);if(value===from){setFrom(to);setRegions([]);setPlainText('')}else clearTranslations()}}/></div>
    <input ref={input} className="hidden" tabIndex={-1} type="file" accept="image/*" aria-label={t('Choose photo')} onChange={event=>{void choose(event.target.files?.[0]);event.target.value=''}}/>
    <input ref={photo} className="hidden" tabIndex={-1} type="file" accept="image/*" capture="environment" aria-label={t('Take photo')} onChange={event=>{void choose(event.target.files?.[0]);event.target.value=''}}/>
    <div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={action+' inline-flex items-center justify-center gap-2'} onClick={()=>photo.current?.click()}><PhotoToolIcon kind="camera"/>{t('Take photo')}</button><button type="button" disabled={busy} className={control+' inline-flex items-center justify-center gap-2'} onClick={()=>input.current?.click()}><PhotoToolIcon kind="image"/>{t('Choose photo')}</button></div>
    <details className="text-xs text-muted"><summary className="flex min-h-11 cursor-pointer items-center gap-2"><span aria-hidden="true">ⓘ</span>{t('About camera translation')}</summary><div className="space-y-2 pb-2">    <p className="text-xs text-muted">{t('Camera recognition and translation cover the 12 supported languages. Recognition quality varies by script and image.')}</p>

    <p className="text-xs text-muted">{t('Images stay on this device. Download the camera language once while online.')}</p>
</div></details>
    </div></details>

    </div>
    {image && <div className="camera-preview min-w-0 space-y-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto_auto_auto] items-center gap-1 rounded-2xl border border-line bg-paper p-1 sm:p-2" role="toolbar" aria-label={t('Photo translation tools')}>
        <button type="button" role="switch" aria-checked={view==='original'} className="flex min-h-11 min-w-0 items-center gap-1 rounded-xl px-1 text-xs font-semibold sm:text-sm" onClick={()=>setView(view==='original'?(translated?'translated':'recognized'):'original')}><span className="min-w-0">{t('Show original')}</span><span aria-hidden="true" className={`flex h-6 w-10 shrink-0 items-center rounded-full px-0.5 ${view==='original'?'bg-accent justify-end':'bg-line justify-start'}`}><span className="size-5 rounded-full bg-panel"/></span></button>
        <button type="button" disabled={!plainText&&!regions.length || view==='translated'&&!translated} className={control+' flex items-center justify-center gap-2 px-2 sm:px-3'} onClick={()=>void copyText()}><PhotoToolIcon kind="copy"/><span className="sr-only sm:not-sr-only">{t('Copy text')}</span></button>
        <button type="button" disabled={busy||exporting||!translated} className={control+' flex items-center justify-center gap-2 px-2 sm:px-3'} onClick={()=>void downloadTranslation()}><PhotoToolIcon kind="download"/><span className="sr-only sm:not-sr-only">{t(exporting?'Preparing download…':'Download translation')}</span></button>
        <button type="button" aria-label={t('Close photo')} className="ml-auto flex size-11 items-center justify-center rounded-full text-xl text-muted" onClick={closeImage}>×</button>
      </div>
      {cropping&&<div className="rounded-xl border border-line bg-paper p-3 text-sm"><p>{t('Drag over the text you want to translate, then apply the crop.')}</p><label className="my-3 flex items-center gap-3">{t('Crop margin')}<input type="range" min="0" max="40" defaultValue="10" onChange={event=>{const inset=Number(event.target.value)/100;setCrop(cropBox({x:size.width*inset,y:size.height*inset},{x:size.width*(1-inset),y:size.height*(1-inset)},size))}}/></label><div className="mt-2 flex gap-2"><button className={action} disabled={!crop||busy} onClick={()=>void editPhoto('crop')}>{t('Apply crop')}</button><button className={control} onClick={()=>{setCropping(false);setCrop(undefined)}}>{t('Cancel crop')}</button></div></div>}
      <div className="overflow-auto rounded-2xl border border-line bg-paper">
        <svg viewBox={`0 0 ${size.width} ${size.height}`} style={cropping?{touchAction:'none',cursor:'crosshair'}:undefined}
          onPointerDown={event=>{if(!cropping)return;const point=cropPoint(event);if(point){cropStart.current=point;setCrop(undefined);event.currentTarget.setPointerCapture(event.pointerId)}}}
          onPointerMove={event=>{if(!cropping||!cropStart.current)return;const point=cropPoint(event);if(point)setCrop(cropBox(cropStart.current,point,size))}}
          onPointerUp={()=>{cropStart.current=undefined}} onPointerCancel={()=>{cropStart.current=undefined}}
          className={zoom?'block w-[200%] max-w-none':'block w-full'} role="group" aria-label={t(view==='translated'?'Photo with translation overlays':view==='recognized'?'Photo with recognized text highlights':'Selected image')}>
          <image href={image} width={size.width} height={size.height}/>
          {!cropping&&view!=='original'&&regions.map(region=>{const box=region.box,result=view==='translated'?region.translation:undefined,fit=result?fitOverlayText(result.text,box,measure,region.lines):undefined,colors=overlayColors[region.id]??{background:'#ffffff',foreground:'#171717'};return <g key={region.id} role="button" tabIndex={0} aria-label={t('Inspect area: {text}',{text:region.text})} onClick={()=>setSelected(region.id)} onKeyDown={event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();setSelected(region.id)}}} className="cursor-pointer">
            <title>{result?result.text:region.text}</title>
            <clipPath id={`camera-clip-${region.id}`}><rect x={box.x0} y={box.y0} width={box.x1-box.x0} height={box.y1-box.y0}/></clipPath>
            {result?<g clipPath={`url(#camera-clip-${region.id})`}><rect x={box.x0} y={box.y0} width={box.x1-box.x0} height={box.y1-box.y0} fill={colors.background}/><text direction={languageCatalog[to].direction} textAnchor="start" x={languageCatalog[to].direction==='rtl'?box.x1-4:box.x0+4} y={box.y0+fit!.paddingY+fit!.size} fontSize={fit!.size} fill={colors.foreground} style={{fontFamily:fontStack.current||'sans-serif'}} lang={to}>{fit!.lines.map((line,index)=><tspan key={index} x={languageCatalog[to].direction==='rtl'?box.x1-4:box.x0+4} dy={index?fit!.lineHeight:0}>{line}</tspan>)}</text></g>: (region.lines.length?region.lines:[box]).map((line,index)=><rect key={index} x={line.x0} y={line.y0} width={line.x1-line.x0} height={line.y1-line.y0} className={region.error||region.confidence<70?'fill-warning/20 stroke-warning':'fill-secondary/20 stroke-secondary'} strokeWidth={2}/>)}
            {selected===region.id && <rect x={box.x0} y={box.y0} width={box.x1-box.x0} height={box.y1-box.y0} fill="none" className="stroke-accent" strokeWidth={4}/>}
          </g>})}
          {cropping&&crop&&<><path d={`M0 0H${size.width}V${size.height}H0Z M${crop.x0} ${crop.y0}V${crop.y1}H${crop.x1}V${crop.y0}Z`} fill="black" fillOpacity={0.5} fillRule="evenodd" pointerEvents="none"/><rect x={crop.x0} y={crop.y0} width={crop.x1-crop.x0} height={crop.y1-crop.y0} fill="none" className="stroke-secondary" strokeWidth={4} pointerEvents="none"/></>}
        </svg>
      </div>
      <details><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">{t('Adjust photo')}</summary><div className="flex flex-wrap gap-2"><button type="button" disabled={busy} className={control} aria-pressed={cropping} onClick={()=>{setCropping(!cropping);setCrop(cropBox({x:size.width*0.1,y:size.height*0.1},{x:size.width*0.9,y:size.height*0.9},size));setZoom(false)}}>{t('Crop photo')}</button><button type="button" disabled={busy||cropping} className={control} onClick={()=>void editPhoto('rotate')}>{t('Rotate photo')}</button><button type="button" disabled={busy||cropping||!originalPhoto} className={control} onClick={()=>void editPhoto('restore')}>{t('Restore photo')}</button></div></details><div className="flex flex-wrap gap-2"><button type="button" className={control} aria-pressed={view==='recognized'} disabled={!regions.length} onClick={()=>setView(view==='recognized'?'translated':'recognized')}>{t('Highlight recognized text')}</button><button type="button" className={control} aria-pressed={zoom} onClick={()=>setZoom(!zoom)}>{t(zoom?'Fit photo':'Zoom photo')}</button><button type="button" disabled={busy||cropping} className={control} onClick={()=>void recognize()}>{t('Read text again')}</button>{regions.some(region=>!region.translation) && <button type="button" disabled={busy||cropping} className={action} onClick={()=>void translate()}>{t(translated?'Translate remaining areas':'Translate image')}</button>}</div>
      {!!regions.length && <p className="text-xs text-muted">{t('{done} of {total} areas translated',{done:translated,total:regions.length})}</p>}
    </div>}
    <div className={image?'camera-inspector min-w-0 space-y-4 lg:sticky lg:top-36':'camera-inspector space-y-4 lg:col-span-2'}>
    {busy && <button type="button" className={control} onClick={()=>request.current?.abort()}>{t('Cancel')}</button>}
    {status && <p role="status" className="text-xs text-muted">{t(status)}{progress!==undefined?` ${progress}%`:''}</p>}
    {regions.some(region=>region.translation?.reviewWarning) && <p className="rounded-xl bg-warning/15 p-3 text-xs text-warning">{t('High risk · pending human review. Confirm wording with a native speaker before relying on this in an emergency.')}</p>}
    {active && !cropping && <section className="space-y-3 rounded-2xl border border-line bg-paper p-3" aria-label={t('Selected text area')}><div className="flex items-center justify-between"><h3 className="text-sm font-semibold">{t('Selected text area')}</h3><button className={control} onClick={()=>setSelected(undefined)}>{t('Close')}</button></div>{active.confidence<70&&<p className="text-sm text-warning">{t('Text recognition is uncertain. Check the original before translating.')}</p>}<label className="block text-xs font-semibold">{t('Recognized text')}<textarea className={control+' mt-1 min-h-20 w-full text-base'} disabled={busy} lang={from} value={active.text} onChange={event=>{const value=event.target.value;setRegions(previous=>previous.map(region=>region.id===active.id?{...region,text:value,translation:undefined,error:undefined}:region));setStatus('Text changed. Translate this area again.')}}/></label>{active.translation && <><p lang={to} dir={languageCatalog[to].direction} className="wrap-anywhere text-lg">{active.translation.text}</p><p className="text-xs text-muted">{active.translation.source}</p><ReadAloud text={active.translation.text} language={to}/></>}{active.error && <p role="status" className="text-xs text-danger">{active.error}</p>}<div className="flex flex-wrap gap-2"><button type="button" className={action} disabled={busy||!active.text.trim()} onClick={()=>void translate(active.id)}>{t(active.translation?'Translate again':'Translate area')}</button><button className={control} disabled={busy} onClick={()=>{setRegions(previous=>previous.filter(region=>region.id!==active.id));setPlainText('');setSelected(undefined);setStatus('Area removed. Read text again to restore it.')}}>{t('Remove area')}</button></div></section>}


    <label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={autoTranslate} disabled={busy} onChange={event=>setAutoTranslate(event.target.checked)}/>{t('Translate automatically after recognition')}</label>
    </div>
  </section>
}
