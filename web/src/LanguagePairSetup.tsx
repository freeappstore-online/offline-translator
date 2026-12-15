import {useEffect,useRef,useState} from 'react'
import {LanguagePicker} from './LanguagePicker'
import {t} from './i18n'
import type {Language} from './languages'
export function LanguagePairSetup({from,to,onChoose,onDismiss}:{from:Language;to:Language;onChoose:(from:Language,to:Language,download:boolean)=>void;onDismiss:()=>void}) {
 const dialog=useRef<HTMLDialogElement>(null)
 const [source,setSource]=useState(from),[target,setTarget]=useState(to)
 useEffect(()=>{const element=dialog.current;element?.showModal();return()=>element?.close()},[])
 return <dialog ref={dialog} aria-labelledby="language-pair-title" onCancel={event=>{event.preventDefault();onDismiss()}} className="m-auto max-h-[90dvh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-3xl border border-line bg-popover p-5 text-ink backdrop:bg-scrim sm:p-6">
  <div className="flex items-start justify-between gap-3"><h2 id="language-pair-title" className="text-xl font-bold">{t('What languages do you need today?')}</h2><button type="button" aria-label={t('Close')} className="flex size-11 shrink-0 items-center justify-center rounded-full text-muted" onClick={onDismiss}>✕</button></div>
  <div className="my-5 grid grid-cols-2 gap-3"><LanguagePicker label="Translate from" value={source} disabled={false} onChange={value=>{setSource(value);if(value===target)setTarget(source)}}/><LanguagePicker label="Translate to" value={target} disabled={false} onChange={value=>{setTarget(value);if(value===source)setSource(target)}}/></div>
  <p className="mb-4 text-sm text-muted">{t('Use this pair across the app. You can change it anytime.')}</p>
  <button type="button" className="min-h-12 w-full rounded-full bg-accent px-4 py-3 text-sm font-semibold text-on-accent" onClick={()=>onChoose(source,target,true)}>{t('Set up offline translation')}</button>
  <button type="button" className="mt-2 min-h-11 w-full text-sm font-semibold text-accent" onClick={()=>onChoose(source,target,false)}>{t('Start translating')}</button>
 </dialog>
}
