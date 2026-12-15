import {useWorkspaceSession,clearWorkspaceSession} from './workspace-session'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { cardScenarios, scenarios } from './card-scenarios'
import { collectionOptions, readCollections, collectionsKey, collectionsEvent, createCollection, setSharedCollections } from './card-collections'
import { CollectionPicker } from './CollectionPicker'
import { savePersonalCard, writePersonalCards, readPersonalCards, exportPersonalCards, type PersonalCard } from './personal-cards'
import { type Phrase, needsHumanReviewWarning } from './phrases'
import { scorePhrase } from './suggest-phrases'
import {cardsForPair,type PairCardRow as Row} from './card-pair'
import {LanguagePicker} from './LanguagePicker'
import { ReadAloud } from './ReadAloud'
import { t, languageName } from './i18n'
import type { Engine, Language } from './model-options'
import type { LogEntry } from './translation-log'
const PersonalCards = lazy(() => import('./PersonalCards').then(module => ({default:module.PersonalCards})))
const button = 'min-h-11 rounded-full bg-panel px-4 text-sm font-semibold text-accent'

export function CardLibrary({ cards, personalCards, language, engine, saved, onFavorite, onUse, onLog, onResults, onLanguageChange, sourceLanguage, onSourceChange }: { onSourceChange:(value:Language)=>void;sourceLanguage:Language;onLanguageChange: (value: Language) => void; cards: Phrase[]; personalCards: PersonalCard[]; language: Language; engine: Engine; saved: Set<string>; onFavorite: (id: string) => void; onUse: (text: string, from: Language, to: Language) => void; onLog: (entry: LogEntry) => void; onResults: () => void }) {
  const [removed, setRemoved] = useState<PersonalCard>(), [query, setQuery] = useWorkspaceSession('cards-query',''), [active, setActive] = useWorkspaceSession<string|null>('cards-collection',null), [custom, setCustom] = useState(readCollections), [creating, setCreating] = useWorkspaceSession('cards-creating',false), [editing, setEditing] = useWorkspaceSession<PersonalCard|undefined>('cards-editing',undefined), [selected, setSelected] = useState<Row>(), [assigning, setAssigning] = useState(false), [chosen, setChosen] = useState<string[]>([]), [error, setError] = useState(''), [newName, setNewName] = useState(''), [newCollection, setNewCollection] = useState(false), [limit, setLimit] = useState(40)
  const dialog = useRef<HTMLDialogElement>(null), browser=useRef<HTMLDivElement>(null)
  useEffect(()=>{browser.current?.scrollTo({top:0})},[query,active,language,sourceLanguage])
  useEffect(() => { const sync = (event: Event) => { if (event.type !== 'storage' || (event as StorageEvent).key === collectionsKey || (event as StorageEvent).key === null) setCustom(readCollections()) }; window.addEventListener(collectionsEvent, sync); window.addEventListener('storage', sync); return () => { window.removeEventListener(collectionsEvent, sync); window.removeEventListener('storage', sync) } }, [])
  const options = collectionOptions(custom)
  const all = useMemo<Row[]>(()=>cardsForPair(cards,personalCards,sourceLanguage,language),[cards,personalCards,language,sourceLanguage])
  function inCollection(row: Row, id: string) { return row.personal ? row.personal.collectionIds?.includes(id) : cardScenarios(row.phrase!).includes(id as keyof typeof scenarios) || custom.find(item => item.id === id)?.cards.includes(row.phrase!.id) }
  const rows = all.filter(row => (!active || active === 'all' || (active === 'personal' ? row.personal : active === 'saved' ? row.phrase && saved.has(row.phrase.id) : inCollection(row,active))) && (!query.trim() || Math.max(scorePhrase(query,row.original,row.source),scorePhrase(query,row.text,row.target)) >= 0.32 || (row.original+' '+row.text).toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())))
  const title = active === 'personal' ? t('My cards') : active === 'saved' ? t('Saved phrases') : active === 'all' ? t('All phrases') : options.find(row => row.id === active) ? (options.find(row => row.id === active)!.builtin ? t(options.find(row => row.id === active)!.name) : options.find(row => row.id === active)!.name) : t('Collections')
  function openCollection(id: string | null) {setActive(id);setQuery('');setLimit(40)}
  function memberships(row: Row) {return row.personal?.collectionIds ?? options.filter(option => inCollection(row,option.id)).map(option => option.id)}
  function saveMemberships() {
    if (!selected) return
    try {
      if (selected.personal) savePersonalCard({...selected.personal,collectionIds:chosen,updatedAt:new Date().toISOString()})
      else setSharedCollections(selected.phrase!.id,chosen)
      setAssigning(false); dialog.current?.close();setError('')
    } catch {setError('Could not save collection. Browser storage may be unavailable.')}
  }
  if (creating || editing) return <Suspense fallback={<p className="rounded-2xl bg-panel p-4">{t('Loading…')}</p>}><PersonalCards cards={personalCards} engine={engine} target={language} initialSource={sourceLanguage} onLog={onLog} onUse={onUse} editorOnly initialText={query} initialCollection={active && !['personal','saved','all'].includes(active) ? active : undefined} editCard={editing} onDone={() => {setCreating(false);setEditing(undefined);setQuery('')}} /></Suspense>
  return <section className="card-workspace space-y-4">
    <div className="card-controls space-y-3">
    <div className="grid grid-cols-2 gap-3 rounded-xl bg-panel p-3 text-ink"><LanguagePicker label="Translate from" value={sourceLanguage} disabled={false} onChange={onSourceChange}/><LanguagePicker label="Translate to" value={language} disabled={false} onChange={onLanguageChange}/></div>
    <div className="flex gap-2"><input aria-label={t('Search cards')} placeholder={t('Search cards')} type="search" className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-panel p-3 text-ink" value={query} onChange={event=>{setQuery(event.target.value);setLimit(40)}} /><button type="button" className="min-h-11 shrink-0 rounded-xl bg-accent px-4 text-sm font-semibold text-on-accent" onClick={()=>{clearWorkspaceSession('card-editor:new:');clearWorkspaceSession('template-builder:');setCreating(true)}}>＋ {t('Add card')}</button></div>
    {active && <button type="button" className={button} onClick={()=>openCollection(null)}>← {t('Collections')}</button>}
    </div>
    <div ref={browser} className="card-browser space-y-4" role="region" tabIndex={0} aria-label={t('Cards')}>
    {!active && !query.trim() ? <>
      <div className="flex flex-wrap gap-2"><button className={button} onClick={()=>openCollection('all')}>{t('All phrases')}</button><button className={button} onClick={()=>openCollection('saved')}>♡ {t('Saved phrases')}</button><button className={button} onClick={()=>openCollection('personal')}>{t('My cards')}</button><button className={button} onClick={onResults}>{t('Saved results')}</button></div>
      <div className="flex items-center justify-between gap-3"><h2 className="font-semibold text-canvas-ink">{t('Collections')}</h2><button className={button} onClick={()=>setNewCollection(!newCollection)}>＋ {t('New collection')}</button></div>
      {newCollection && <form className="flex gap-2" onSubmit={event=>{event.preventDefault();try{const id=createCollection(newName);setNewName('');setNewCollection(false);openCollection(id)}catch{setError('Could not save collection. Browser storage may be unavailable.')}}}><input aria-label={t('Collection name')} maxLength={80} value={newName} onChange={event=>setNewName(event.target.value)} className="min-h-11 min-w-0 flex-1 rounded-xl bg-panel p-3 text-ink" /><button className={button} disabled={!newName.trim()}>{t('Create collection')}</button></form>}
      {!all.length&&<p className="rounded-xl bg-panel p-4 text-sm text-muted">{t('No cards for this pair yet. Add your own.')}</p>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-4 lg:gap-4">{options.filter(option=>!option.builtin||all.some(row=>inCollection(row,option.id))).map(option=><button key={option.id} type="button" className="min-h-28 min-w-0 rounded-2xl border border-line bg-panel p-4 text-left text-ink" onClick={()=>openCollection(option.id)}><span aria-hidden="true" className="mb-2 block text-lg text-secondary-ink">▤</span><strong className="block wrap-anywhere text-sm">{option.builtin?t(option.name):option.name}</strong><span className="mt-2 block text-xs text-muted">{all.filter(row=>inCollection(row,option.id)).length===1?t('1 card'):t('{count} cards',{count:all.filter(row=>inCollection(row,option.id)).length})}</span></button>)}</div>
    </> : <>
      <h2 className="text-lg font-semibold text-canvas-ink">{query.trim()?t('Search results'):title} <span className="text-sm font-normal">({rows.length})</span></h2>
      {!rows.length && <p className="rounded-2xl bg-panel p-4 text-sm text-muted">{t(query.trim()?'No matching cards. Try another phrase or add your own.':'No cards here yet. Add a card above.')}</p>}
      <div className="divide-y divide-line overflow-hidden rounded-2xl bg-panel text-ink lg:grid lg:grid-cols-2 lg:divide-y-0 lg:gap-px lg:bg-line xl:grid-cols-3">{rows.slice(0,limit).map(row=><article key={row.key} className="flex min-w-0 items-start bg-panel p-3 lg:p-4"><button type="button" className="min-h-14 min-w-0 flex-1 text-left" onClick={()=>{setSelected(row);setChosen(memberships(row));setAssigning(false);dialog.current?.showModal()}}><strong lang={row.source} dir="auto" className="block wrap-anywhere text-sm">{row.original}</strong><span lang={row.target} dir="auto" className="mt-1 block wrap-anywhere text-sm text-muted">{row.text}</span>{row.target!==language&&<span className="mt-1 block text-xs font-semibold text-accent">{languageName(row.target)}</span>}{row.personal && <span className="mt-1 block text-xs text-muted">{t('Personal card · unreviewed')}</span>}{row.phrase && needsHumanReviewWarning(row.phrase) && <span className="mt-1 block text-xs text-warning">{t('High risk · pending human review')}</span>}</button><button type="button" aria-label={t('Add to collection')} className="flex size-11 shrink-0 items-center justify-center text-accent" onClick={()=>{setSelected(row);setChosen(memberships(row));setAssigning(true);dialog.current?.showModal()}}>＋</button></article>)}</div>
      {rows.length>limit && <button className={button} onClick={()=>setLimit(limit+40)}>{t('Show more')}</button>}
    </>}
    {removed && <button className={button} onClick={()=>{try{savePersonalCard(removed);setRemoved(undefined)}catch{setError('Could not save collection. Browser storage may be unavailable.')}}}>{t('Undo remove')}</button>}
    <details className="rounded-xl bg-panel p-3 text-sm text-muted"><summary className="min-h-11 cursor-pointer py-2">{t('Back up my cards')}</summary><button className={button} onClick={()=>{try{exportPersonalCards()}catch{setError('Could not export personal cards.')}}}>{t('Export personal cards JSON')}</button><button className={button} onClick={()=>{const url=URL.createObjectURL(new Blob([JSON.stringify(readCollections())],{type:'application/json'}));const link=document.createElement('a');link.href=url;link.download='card-collections.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}}>{t('Export collections JSON')}</button></details>
    {error && <p role="status" className="rounded-xl bg-panel p-3 text-sm text-danger">{t(error)}</p>}
    </div>
    <dialog ref={dialog} aria-label={t('Phrase card')} onClose={()=>{setSelected(undefined);setAssigning(false)}} className="m-auto max-h-[85dvh] w-[calc(100%-1.5rem)] max-w-lg overflow-y-auto rounded-3xl bg-popover p-5 text-ink backdrop:bg-scrim">
      <div className="flex items-center justify-between"><p className="text-xs text-muted">{selected && languageName(selected.target)}</p><form method="dialog"><button className={button} aria-label={t('Close card')}>✕</button></form></div>
      {error && <p role="status" className="text-sm text-danger">{t(error)}</p>}
      {selected && <><h2 lang={selected.target} dir="auto" className="my-4 wrap-anywhere text-3xl font-bold">{selected.text}</h2><p lang={selected.source} dir="auto" className="wrap-anywhere text-sm text-muted">{selected.original}</p>
        {selected.personal && <p className="mt-2 text-xs text-muted">{t('Personal card · unreviewed')}</p>}
        {selected.phrase && needsHumanReviewWarning(selected.phrase) && <p className="mt-3 text-sm text-warning">{t('High risk · pending human review. Confirm wording with a native speaker before relying on this in an emergency.')}</p>}
        {assigning ? <div className="mt-4 space-y-3"><CollectionPicker selected={chosen} onChange={setChosen} locked={selected.phrase ? cardScenarios(selected.phrase) : []}/>{selected.phrase && <p className="text-xs text-muted">{t('Built-in phrases keep their original scenarios.')}</p>}<button className="min-h-11 rounded-full bg-accent px-4 text-sm text-on-accent" onClick={saveMemberships}>{t('Save collections')}</button></div> : <div className="mt-4 flex flex-wrap items-center gap-2"><ReadAloud text={selected.text} language={selected.target}/><button className={button} onClick={()=>setAssigning(true)}>{t('Collections')}</button>{selected.phrase && <button className={button} aria-pressed={saved.has(selected.phrase.id)} onClick={()=>onFavorite(selected.phrase!.id)}>{saved.has(selected.phrase.id)?'♥':'♡'} {t('Save phrase')}</button>}{selected.personal && <button className={button} onClick={()=>{setEditing(selected.personal);dialog.current?.close()}}>{t('Edit')}</button>}{selected.personal && <button className={button} onClick={()=>{try{writePersonalCards(readPersonalCards().filter(card=>card.id!==selected.personal!.id));setRemoved(selected.personal);dialog.current?.close()}catch{setError('Could not save collection. Browser storage may be unavailable.')}}}>{t('Remove')}</button>}<button className={button} onClick={()=>{dialog.current?.close();onUse(selected.original,selected.source,selected.target)}}>{t('Use in Translate')}</button></div>}
      </>}
    </dialog>
  </section>
}
