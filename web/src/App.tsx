import {LanguagePairSetup} from './LanguagePairSetup'
import {speechProfileKey,type SpeechProfile} from './speech-model'
import {automaticEnabled, automaticKey, installedModel} from './automatic-model'
import {useWorkspaceHeight} from './use-workspace-height'
import {resultForDraft,type TranslationResult} from './translation-session'
import {useWorkspaceSession,seedWorkspaceSession,clearWorkspaceSession} from './workspace-session'
import { dedicatedModelFor } from './dedicated-registry'
import { languageCatalog, isLanguage, isCardLanguage, type Language, type CardLanguage } from './languages'
import { LanguagePicker } from './LanguagePicker'
import { CardLibrary } from './CardLibrary'
import { readPersonalCards, personalCardsEvent, personalCardsKey, type PersonalCard } from './personal-cards'
import { buildTranslationLookup } from './translation-lookup'
import { usePreference } from './preferences'
import { UpdateNotice } from './UpdateNotice'
import { lazy, Suspense } from 'react'
import { SavedTranslations } from './SavedTranslations'
import { saveTranslation, type SavedTranslation } from './saved-translations'
import { downloadTranslations } from './translation-download'
import { exportOcrLog } from './ocr-log'
import { ReadAloud } from './ReadAloud'
import { SpeechInput } from './SpeechInput'
import { exportSpeechLog } from './speech-log'
import { t, languageName, useLocale, setLocale, type Locale } from './i18n'
import { Packs } from './Packs'
import { approvedLabels, type ApprovedMatch } from './approved-phrases'
import { buildChanges } from './build-changes'
import { buildFingerprint, checkMeaning, exportLog, readLog, writeLog, type LogEntry } from './translation-log'
import { translateWithModel, type TranslationMetrics } from './downloaded-translation'
import { engines, modelFor, type Engine } from './model-options'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { initApp } from '@freeappstore/sdk'
import { Shell, type NavItem } from '@freeappstore/sdk/ui'
import { datasetId, loadPhrases, needsHumanReviewWarning, type Phrase } from './phrases'
import { rankSuggestions } from './suggest-phrases'
import ReviewWorkstation from './ReviewWorkstation'

const CameraTranslation = lazy(() => import('./CameraTranslation').then(module => ({ default: module.CameraTranslation })))

const fas = initApp({ appId: 'offline-translator' })
const nav: NavItem[] = [
  { label: 'Cards', href: '/', title: 'Offline Translator' },
  { label: 'Translate', href: '/translate', title: 'Translate · Offline Translator' },
  { label: 'Conversation', href: '/conversation', title: 'Conversation · Offline Translator' },
  { label: 'Packs', href: '/packs', title: 'Packs · Offline Translator' },
]
const storageKey = 'wayword-saved-v1'
const control = 'min-h-11 rounded-xl border border-line bg-paper px-3 py-2 text-base text-ink'
const panel = 'rounded-[1.25rem] border border-line bg-panel p-4'

function readFavorites(): Set<string> {
  try {
    const values = JSON.parse(localStorage.getItem(storageKey) ?? '[]')
    return new Set(Array.isArray(values) ? values.filter(value => typeof value === 'string') : [])
  } catch {
    return new Set()
  }
}

function currentPath() {
  if (location.pathname === '/') {
    if (location.hash === '#translate') return '/translate'
    if (location.hash === '#packs') return '/packs'
  }
  return location.pathname
}

function NavigationIcon({ kind }: { kind: string }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" className="size-6">
    {kind === 'camera' ? <><path d="M3 7h5l2-3h4l2 3h5v13H3z"/><circle cx="12" cy="13" r="3"/></>
      : kind === 'conversation' ? <><path d="M3 4h13v10H8l-4 4v-4H3zM18 8h3v12l-4-3h-5"/></>
      : kind === 'cards' ? <><rect x="5" y="3" width="15" height="17" rx="2"/><path d="M2 7v14h14M8 8h9M8 12h7"/></>
      : kind === 'packs' ? <><path d="M4 15v6h16v-6M12 3v12m-5-5 5 5 5-5"/></>
      : kind === 'settings' ? <><path d="m9 3-1 3-3 1 1 3-2 2 2 2-1 3 3 1 1 3h6l1-3 3-1-1-3 2-2-2-2 1-3-3-1-1-3z"/><circle cx="12" cy="12" r="3"/></>
      : <><path d="M3 4h18v13H9l-5 4v-4H3zM7 8h10M7 12h7"/></>}
  </svg>
}

export default function App() {
  const uiLocale = useLocale()
  useEffect(() => { document.documentElement.lang = uiLocale === 'zh' ? 'zh-Hans' : uiLocale }, [uiLocale])
  const [path, setPath] = useState(currentPath)
  const [settingsOpen,setSettingsOpen]=useState(false)
  const [pairSetupDone,setPairSetupDone]=usePreference<boolean>('translator-pair-setup-v1',false,(value):value is boolean=>typeof value==='boolean')
  const [pairSetupOpen,setPairSetupOpen]=useState(false)
  const workspaceFrame=useWorkspaceHeight()
  const [language, setLanguage] = usePreference<Language>('translator-target', 'vi', isLanguage)
  const [engine, setEngine] = usePreference<Engine>('translator-engine', 'opus', (value): value is Engine => value === 'opus' || value === 'multilingual')
  const [autoModel,setAutoModel]=useState<Engine>()
  const [speechProfile,setSpeechProfile]=usePreference<SpeechProfile>(speechProfileKey,'compact',(value):value is SpeechProfile=>value==='compact'||value==='enhanced')
  const [automatic,setAutomatic]=usePreference<boolean>(automaticKey,true,(value):value is boolean=>typeof value==='boolean')
  const [pair] = usePreference<'en' | 'vi'>('translator-pair', 'en', (value): value is 'en' | 'vi' => value === 'en' || value === 'vi')
  const [translationFrom,setTranslationFrom] = usePreference<Language>('translator-from',engine==='opus'?'en':pair,isLanguage)
  const [translationTo,setTranslationTo] = usePreference<Language>('translator-to',engine==='opus'?'vi':language,isLanguage)
  useEffect(()=>{if(translationFrom===translationTo)setTranslationTo(translationFrom==='en'?'vi':'en')},[translationFrom,translationTo,setTranslationTo])
  useEffect(()=>{if(!automatic)return;let active=true;void installedModel(translationFrom,translationTo).then(next=>{if(active){setAutoModel(next);if(next)setEngine(next)}}).catch(()=>{});return()=>{active=false}},[automatic,translationFrom,translationTo,path,settingsOpen,setEngine])
  function changeTranslationPair(from: Language,to: Language) {
    if(from===to)return
    setTranslationFrom(from);setTranslationTo(to);setLanguage(to);setIncoming(undefined)
  }
  const [cards, setCards] = useState<Phrase[]>([])
  const [personalCards, setPersonalCards] = useState(readPersonalCards)
  const [collection, setCollection] = useState<'shared' | 'personal' | 'results'>('shared')
  useEffect(() => { const sync = (event: Event) => { if (event.type !== 'storage' || ((event as StorageEvent).key === personalCardsKey || (event as StorageEvent).key === null)) setPersonalCards(readPersonalCards()) }; window.addEventListener(personalCardsEvent, sync); window.addEventListener('storage', sync); return () => { window.removeEventListener(personalCardsEvent, sync); window.removeEventListener('storage', sync) } }, [])
  const [failed, setFailed] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [saved, setSaved] = useState(readFavorites)
  const [history, setHistory] = useState(readLog)
  const logRef = useRef(history)
  const [storageError, setStorageError] = useState(false)
  const [incoming, setIncoming] = useState<{ id: number; text: string; from: Language; to: Language; method: 'text' | 'camera' }>()
  function useRecognizedText(text: string, from: Language, to: Language, method: 'text' | 'camera' = 'camera') {
    if (from === to) return
    seedWorkspaceSession('translate-draft:'+from+':'+to,text.slice(0,500));seedWorkspaceSession('translate-method:'+from+':'+to,method);clearWorkspaceSession('translate-result:')
    setIncoming({ id: Date.now(), text: text.slice(0, 500), from, to, method })
    setTranslationFrom(from);setTranslationTo(to);setLanguage(to)
    navigate('/translate')
  }



  function useSavedTranslation(entry: SavedTranslation) {
    setPairSetupDone(true)
    useRecognizedText(entry.original, entry.from, entry.to, 'text')
    for (const model of ['opus', 'multilingual']) seedWorkspaceSession('translate-result:'+model+':'+entry.from+':'+entry.to,{original:entry.original.trim(),text:entry.translation,source:t('Saved translation'),reviewWarning:entry.reviewWarning})
  }

  function updateLog(update: (entries: LogEntry[]) => LogEntry[]) {
    const entries = update(logRef.current)
    logRef.current = entries
    setHistory(entries)
    try {
      writeLog(entries)
      setStorageError(false)
    } catch {
      setStorageError(true)
    }
  }

  function logTranslation(entry: LogEntry) {
    const checked = entry.check.status === 'pending' ? { ...entry, check: checkMeaning(entry) } : entry
    updateLog(entries => [checked, ...entries])
  }

  const configured = Boolean(datasetId || import.meta.env.DEV || import.meta.env.VITE_USE_BUNDLED_DECK === 'true')

  useEffect(() => {
    const sync = () => setPath(currentPath())
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])

  useEffect(() => {
    if (!configured) return
    let active = true
    loadPhrases().then(phrases => {
      if (active) setCards(phrases)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [attempt, configured])

  function toggleFavorite(id: string) {
    const next = new Set(saved)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSaved(next)
    try {
      localStorage.setItem(storageKey, JSON.stringify([...next]))
    } catch {
      // Favorites stay available until the page closes.
    }
  }

  function navigate(href: string) {
    window.history.pushState(null, '', href)
    setPath(href)
    window.scrollTo({ top: 0 })
  }


  const title = path === '/saved' ? t('Saved translations') : path === '/camera' ? t('Camera translation') : path === '/conversation' ? t('Conversation') : path === '/translate' ? t("Translate") : path === '/packs' ? t("Language Packs") : path === '/review' ? 'Review workstation' : t("Quick Cards")
  useEffect(() => { document.title = title + ' · Offline Translator' }, [title])
  if (path === '/review') {
    return (
      <Shell app={fas} appName="Offline Translator" nav={nav} renderNav={() => null} onNavigate={navigate}>
        <div className="mx-auto my-4 w-full max-w-6xl rounded-3xl border border-line bg-paper px-4 pb-12 pt-4 text-ink sm:px-6">
          <a href="/" className="mb-4 inline-block text-sm text-muted underline" onClick={event => {
            event.preventDefault()
            navigate('/')
          }}>← Back to app</a>
          {import.meta.env.DEV
            ? <ReviewWorkstation />
            : <p className="rounded-[1.25rem] border border-line bg-panel p-6 text-sm text-muted">Review workstation runs only in local development.</p>}
        </div>
      </Shell>
    )
  }
  function renderNavigation(desktop:boolean){return <nav aria-label={t('Main')} className={desktop?"hidden min-w-0 flex-1 items-center justify-center gap-1 text-ink lg:flex":"app-navigation z-40 grid grid-cols-5 gap-0.5 bg-panel text-ink lg:hidden"}>
          {[
            { href: '/translate', label: 'Translate', icon: 'translate' },
            { href: '/conversation', label: 'Conversation', icon: 'conversation' },
            { href: '/', label: 'Cards', icon: 'cards' },
            { href: '/camera', label: 'Camera', icon: 'camera' },
            { href: '/packs', label: 'Packs', icon: 'packs' },
          ].map(item => <a key={item.href} href={item.href} aria-label={t(item.label)} aria-current={path === item.href ? 'page' : undefined}
            className={`flex min-h-14 min-w-0 flex-col items-center justify-center gap-1 rounded-xl text-[0.65rem] font-semibold lg:min-h-11 lg:flex-row lg:gap-2 lg:px-3 lg:text-sm ${path === item.href ? 'bg-accent-soft text-accent' : 'text-muted'}`}
            onClick={event => { if (!event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) { event.preventDefault(); navigate(item.href) } }}>
            <NavigationIcon kind={item.icon} /><span className="max-w-full text-center text-[0.65rem] leading-tight lg:text-sm">{t(item.icon === 'conversation' ? 'Talk' : item.label)}</span></a>)}
        </nav>}
  return (
    <Shell app={fas} appName="Offline Translator" nav={nav} renderNav={() => <>{renderNavigation(true)}<button type="button" aria-label={t('Settings')} aria-expanded={settingsOpen} aria-controls="app-preferences" className="ml-auto mr-2 flex size-11 shrink-0 items-center justify-center rounded-xl border border-line text-ink" onClick={()=>setSettingsOpen(value=>!value)}><NavigationIcon kind="settings"/></button></>} onNavigate={navigate}>
      <div ref={workspaceFrame} data-screen={path === '/translate' ? 'translate' : undefined} className="app-frame bg-canvas bg-canvas-art mx-auto w-full max-w-2xl px-4 sm:px-6 lg:max-w-7xl lg:px-12 xl:px-20 2xl:px-24">
        <UpdateNotice />
        {((!pairSetupDone&&path!=='/saved')||pairSetupOpen)&&<LanguagePairSetup from={translationFrom} to={translationTo} onDismiss={()=>{setPairSetupDone(true);setPairSetupOpen(false)}} onChoose={(from,to,download)=>{changeTranslationPair(from,to);setPairSetupDone(true);setPairSetupOpen(false);setSettingsOpen(false);navigate(download?'/packs':'/translate')}}/>}
        {settingsOpen && <section id="app-preferences" aria-label={t('Settings')} className="mb-4 rounded-2xl bg-panel p-4 text-ink"><div className="flex items-center justify-between"><h2 className="font-semibold">{t('Settings')}</h2><button type="button" className="min-h-11 text-sm font-semibold text-accent" onClick={()=>setSettingsOpen(false)}>{t('Close')}</button></div>
        <button type="button" className="my-2 min-h-11 text-sm font-semibold text-accent" onClick={()=>setPairSetupOpen(true)}>{t('Change language pair')}</button>
        <label className="mb-4 flex flex-wrap items-center justify-end gap-2 text-sm">
          {t('App language')}
          <select aria-label={t('App language')} value={uiLocale} className={control + ' max-w-full'}
            onChange={event => setLocale(event.target.value as Locale)}>
            {(['en', 'vi', 'zh'] as const).map(code => <option key={code} value={code}>{languageName(code)}</option>)}
          </select>
        </label>
        <label className="grid gap-1 text-sm font-semibold">Translation model
          <select className={control} value={automatic?'auto':engine} onChange={event=>{setAutomatic(event.target.value==='auto');if(event.target.value!=='auto')setEngine(event.target.value as Engine)}}>
            <option value="auto">Automatic · use downloaded models</option>
            {Object.entries(engines).map(([key,name])=><option key={key} value={key}>{name}</option>)}
          </select>
        </label>
        {automatic&&<p className="mt-2 text-xs text-muted">{autoModel?'Using '+engines[autoModel]+' for this direction.':'No complete model download found for this direction. Open Packs to download one.'}</p>}
        <div className="mt-2 space-y-2">{(['opus','multilingual'] as const).map(key=><details key={key} className="rounded-xl border border-line px-3"><summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold"><span aria-hidden="true">ⓘ </span>{engines[key]}</summary><div className="space-y-2 pb-3 text-sm text-muted"><p>{key==='opus'?'A smaller model for one translation direction. Each direction is downloaded separately.':'One model shared across all 12 languages and both directions.'}</p><p>{key==='opus'?'OPUS-MT':'M2M100'} · {key==='opus'?(dedicatedModelFor(translationFrom,translationTo)?Math.ceil(dedicatedModelFor(translationFrom,translationTo)!.bytes/1000000)+' MB':'Unavailable for this direction'):'About 640 MB'} plus shared runtime.</p><p>{modelFor(key,translationFrom,translationTo)?.qualityNote??'No conclusive comparative quality result for this direction yet. Download availability does not mean quality has been verified.'}</p><p>{key==='multilingual'?'English–Vietnamese user comparisons favour this model. This is preliminary, not a validated benchmark.':'Other pairs have no established quality winner. Automatic provisionally prefers an installed pair model unless a recorded issue favours the multilingual alternative.'}</p><a href="/packs" className="inline-block min-h-11 py-3 text-accent underline" onClick={event=>{event.preventDefault();setSettingsOpen(false);navigate('/packs')}}>Manage downloads</a></div></details>)}</div>
        <label className="mt-3 grid gap-1 text-sm font-semibold">Voice recognition<select className={control} value={speechProfile} onChange={event=>setSpeechProfile(event.target.value as SpeechProfile)}><option value="enhanced">Larger candidate · about 80 MB</option><option value="compact">Smaller baseline · about 44 MB</option></select></label><details className="mt-1 text-xs text-muted"><summary className="min-h-11 cursor-pointer py-3">ⓘ {t('About voice recognition')}</summary><p className="pb-3">{t('A larger model is not always more accurate. Hindi recognition needs improvement.')}</p></details>
        </section>}
        {renderNavigation(false)}
        <h1 className="sr-only">{title}</h1>
        <div className="app-workspace" data-view={path}>
        {!cards.length && path !== '/translate' && path !== '/packs' && path !== '/camera' && path !== '/conversation' && path !== '/saved' && collection === 'shared' && (
          <div className={panel}>
            <p role="status">{!configured ? t("The phrase deck is being set up.") : failed ? t("Couldn’t load phrases. Check your connection and try again.") : t("Loading phrases…")}</p>
            {failed && <button className={control + ' mt-3'} onClick={() => { setFailed(false); setAttempt(attempt + 1) }}>{t("Try again")}</button>}
          </div>
        )}
        {path === '/translate' && <div className="saved-shortcut"><a href="/saved" onClick={event=>{if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();navigate('/saved')}}}>{t('Saved translations')} <span aria-hidden="true">→</span></a></div>}
        {path === '/saved' && <SavedTranslations onUse={useSavedTranslation} onBack={()=>navigate('/translate')}/>}
        {(path === '/translate' || path === '/conversation') && (
          <>
            {path === '/translate'
              ? <Translate personalCards={personalCards} key={engine + translationFrom + translationTo + (incoming?.id ?? 0)} cards={cards} engine={engine} incoming={incoming}
                  from={translationFrom} to={translationTo} onPairChange={changeTranslationPair} log={logTranslation} />
              : <VoiceConversation personalCards={personalCards} key={engine + translationFrom + translationTo} cards={cards} engine={engine}
                  near={translationFrom} far={translationTo} onPairChange={changeTranslationPair}
                  log={logTranslation} />}

          </>
        )}
        {path === '/camera' && <Suspense fallback={<p className="rounded-2xl bg-panel p-4">{t('Loading camera…')}</p>}><CameraTranslation onOpenPacks={()=>navigate('/packs')} initialPair={{from:translationFrom,to:translationTo}} onPairChange={changeTranslationPair} engine={engine} onTranslate={(input, from, to, selectedEngine, signal, onStatus) => runPhraseTranslation({ input, from, to, engine: selectedEngine, lookup: buildTranslationLookup(cards, personalCards), log: logTranslation, cards, signal, onStatus, inputMethod: 'camera' })} /></Suspense>}
        {path === '/' && <>
          {collection === 'results' ? <><button className={control} onClick={() => setCollection('shared')}>← {t('Cards')}</button><SavedTranslations onUse={useSavedTranslation} /></> : <CardLibrary onSourceChange={from=>changeTranslationPair(from,from===translationTo?translationFrom:translationTo)} sourceLanguage={translationFrom} onLanguageChange={to=>changeTranslationPair(to===translationFrom?translationTo:translationFrom,to)} cards={cards} personalCards={personalCards} language={translationTo} engine={engine} saved={saved} onFavorite={toggleFavorite} onResults={() => navigate('/saved')} onLog={logTranslation} onUse={(text,from,to) => useRecognizedText(text,from,to,'text')} />}
        </>}
        {path === '/packs' && <>
          <Packs onPairChange={changeTranslationPair} onSpeechReady={setSpeechProfile} footer={<details className="workspace-disclosure mx-auto mt-3 w-full rounded-2xl bg-panel px-4 text-sm"><summary className="min-h-11 cursor-pointer py-3 text-muted">{t('Export test records')}</summary><div className="flex flex-wrap gap-2 pb-4">
          <button type="button" className={control} disabled={!history.length}
            onClick={() => exportLog(history)}>{t("Export translation JSON")}</button>
          <button type="button" className={control} onClick={exportSpeechLog}>{t('Export speech JSON')}</button>
          <button type="button" className={control} onClick={exportOcrLog}>{t('Export camera JSON')}</button>
          </div></details>} cards={cards} initialPair={{from:translationFrom,to:translationTo}} onContinue={()=>navigate('/translate')} onReady={(nextEngine, from, to) => {
            setEngine(nextEngine)
            setTranslationFrom(from);setTranslationTo(to)
            setIncoming(undefined)
          }} />

        </>}
        {storageError && <p role="status" className="mt-3 text-sm text-muted">{t("Browser storage is full or unavailable. Export translation JSON from Packs before closing this page.")}</p>}
        </div>
      </div>
    </Shell>
  )
}

function Translate({ cards, personalCards, engine, from, to, log, incoming, onPairChange }: {
  onPairChange: (from:Language,to:Language)=>void
  personalCards: PersonalCard[]
  cards: Phrase[]
  engine: Engine
  from: PhraseLanguage
  to: PhraseLanguage
  log: (entry: LogEntry) => void
  incoming?: { text: string; from: Language; to: Language; method: 'text' | 'camera' }
}) {
  const lookup = useMemo(() => buildTranslationLookup(cards, personalCards), [cards, personalCards])
  const [outgoing, setOutgoing] = useWorkspaceSession<TranslationResult | undefined>('translate-result:'+engine+':'+from+':'+to,undefined)
  const source = from
  const target = to

  return (
    <div className="translation-workspace mx-auto grid w-full gap-3">
      <TranslationPanel cards={cards} engine={engine} log={log} lookup={lookup}
        initialText={incoming?.text} initialMethod={incoming?.method} from={source} to={target} onSwap={() => { onPairChange(to,from); setOutgoing(undefined) }} onFromChange={code=>onPairChange(code,code===to?from:to)} onToChange={code=>onPairChange(code===from?to:from,code)} showTitle={false} result={outgoing} onResult={setOutgoing} />
    </div>
  )
}

type PhraseLanguage = Language

function typePrompt(language: PhraseLanguage) {
  return isCardLanguage(language) ? t({ en: 'Type in English', vi: 'Type in Vietnamese', zh: 'Type in Simplified Chinese' }[language]) : t('Write in {language}', {language:languageName(language)})
}


type ChatTurn = {
  id: string
  speaker: 'near' | 'far'
  from: PhraseLanguage
  to: PhraseLanguage
  original: string
  translation: string
  source: string
  reviewWarning?: boolean
  personal?: boolean
}

async function runPhraseTranslation(options: {
  input: string
  from: PhraseLanguage
  to: PhraseLanguage
  engine: Engine
  lookup: ReturnType<typeof buildTranslationLookup>
  log: (entry: LogEntry) => void
  cards?: readonly Phrase[]
  signal?: AbortSignal
  onStatus?: (message: string) => void
  inputMethod?: 'text' | 'speech' | 'camera'
}): Promise<TranslationResult> {
  const { input, from, to, lookup, log, cards, signal, onStatus } = options
  const automatic=automaticEnabled()
  const installed=automatic?await installedModel(from,to).catch(()=>undefined):undefined
  const engine=installed??options.engine
  const start = performance.now()
  const at = new Date().toISOString()
  const id = crypto.randomUUID()
  const model = modelFor(engine, from, to)
  const modelName = model?.id ?? engines[engine]
  let runtime: TranslationMetrics | undefined
  const lookupStart = performance.now()
  const lookupHit = lookup(input, from, to)
  const match = lookupHit?.kind === 'personal-conflict' ? undefined : lookupHit
  const lookupMs = performance.now() - lookupStart

  function record(translation: string | null, label: string, error?: string, matched?: ApprovedMatch) {
    log({
      id, at, runtime, inputMethod: options.inputMethod ?? 'text', original: input, translation, from, to, model: label, error,
      experiment: {
        build: buildFingerprint,
        mode: import.meta.env.DEV ? 'development' : 'production',
        selectedEngine: engine,
        modelRevision: matched ? undefined : model?.revision,
        execution: matched ? approvedLabels[matched.kind] : 'WASM worker',
        changes: buildChanges,
      },
      elapsedMs: Math.round(performance.now() - start),
      lookup: { elapsedMs: lookupMs, kind: lookupHit?.kind ?? 'miss', id: matched?.id, vocabularyId: matched?.vocabularyId },
      check: { status: matched ? 'stored match' : translation ? 'pending' : 'unavailable', errors: [], note: matched?.kind === 'personal' ? 'User-enabled personal card; unreviewed.' : undefined },
    })
  }

  if (match) {
    const source = match.kind === 'personal' ? t('Personal card · unreviewed') : approvedLabels[match.kind]
    record(match.text, approvedLabels[match.kind], undefined, match)
    const card = match.kind === 'card' ? cards?.find(entry => entry.id === match.id) : undefined
    return { text: match.text, source, personal: match.kind === 'personal', reviewWarning: card ? needsHumanReviewWarning(card) : false }
  }

  onStatus?.(t("Preparing translation…"))
  if (automatic&&!installed) {const message='Download a translation model in Packs, or choose a model in Settings.';record(null,'Automatic',message);throw new Error(message)}
  if (!model) {
    record(null, modelName, t("This model does not support the selected language pair."))
    throw new Error(t("This model does not support the selected language pair."))
  }
  try {
    const text = await translateWithModel(model, input, from, to, signal ?? new AbortController().signal, message => onStatus?.(message), value => { runtime = value })
    signal?.throwIfAborted()
    record(text, modelName)
    return { text, source: engines[engine] }
  } catch (error) {
    const canceled = signal?.aborted
    record(null, modelName, canceled ? t("Translation canceled.") : String(error))
    throw error
  }
}

function VoiceConversation({ near, far, cards, personalCards, engine, log, onPairChange }: {
  onPairChange: (from:Language,to:Language)=>void; near: PhraseLanguage; far: PhraseLanguage; cards: Phrase[]; personalCards: PersonalCard[]; engine: Engine; log: (entry: LogEntry) => void
}) {
  const [expanded,setExpanded]=useState(false)
  const faceDialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{if(expanded)faceDialog.current?.showModal()},[expanded])
  const lookup = useMemo(() => buildTranslationLookup(cards, personalCards), [cards, personalCards])
  const [style, setStyle] = usePreference<'chat' | 'face'>('conversation-style', 'chat', (value): value is 'chat' | 'face' => value === 'chat' || value === 'face')
  const [turns, setTurns] = useWorkspaceSession<ChatTurn[]>('conversation:'+ [near,far].sort().join(':'),[])
  const [flipped, setFlipped] = useState(false)
  const leftCode = flipped ? near : far, rightCode = flipped ? far : near
  const [pendingFrom, setPendingFrom] = useState<PhraseLanguage>(near)
  const [heard, setHeard] = useWorkspaceSession<Partial<Record<PhraseLanguage, string>>>('conversation-heard:'+ [near,far].sort().join(':'),{})
  const [retry,setRetry]=useWorkspaceSession<{text:string;from:Language}|undefined>('conversation-retry:'+ [near,far].sort().join(':'),undefined)
  const [previews, setPreviews] = useState<Partial<Record<PhraseLanguage, string | null>>>({})
  const [voiceBusy, setVoiceBusy] = useState(false), [translating, setTranslating] = useState(false)
  const [status, setStatus] = useState('')
  const request = useRef<AbortController | null>(null), thread = useRef<HTMLDivElement>(null)
  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { if (style === 'chat' && thread.current) thread.current.scrollTop = thread.current.scrollHeight }, [turns, previews, status, style])
  async function translateTurn(text: string, from: PhraseLanguage) {
    const to = from === near ? far : near
    const controller = new AbortController(); request.current?.abort(); request.current = controller
    setHeard(previous => ({ ...previous, [from]: text })); setPendingFrom(from); setTranslating(true); setStatus('Preparing translation…');setRetry({text,from})
    try {
      const result = await runPhraseTranslation({ input: text, from, to, engine, lookup, log, cards, signal: controller.signal, onStatus: message => { if (!controller.signal.aborted) setStatus(message) }, inputMethod: 'speech' })
      if (controller.signal.aborted) return
      setTurns(previous => [...previous, { id: crypto.randomUUID(), speaker: from === near ? 'near' : 'far', from, to, original: text, translation: result.text, source: result.source, reviewWarning: result.reviewWarning, personal: result.personal }]); setRetry(undefined);setStatus('')
    } catch (error) { if (!controller.signal.aborted){setStatus(String(error));setRetry({text,from})} }
    finally { if (request.current === controller) { request.current = null; setTranslating(false) } }
  }
  function microphone(code: PhraseLanguage) {
    return <SpeechInput language={code} compact completionMessage="" onPreview={text => setPreviews(previous => ({ ...previous, [code]: text }))}
      disabled={voiceBusy || translating} onBusyChange={setVoiceBusy} onText={text => void translateTurn(text, code)} />
  }
  function copy(text: string) { void navigator.clipboard.writeText(text).then(() => setStatus('Copied'), () => setStatus('Could not copy. Select the translation to copy it.')) }
  function conversationFeedback(){return <div className="shrink-0 space-y-2">{status && <p role="status" className="rounded-xl bg-panel p-3 text-center text-xs text-muted">{t(status)}</p>}{retry&&!translating&&!voiceBusy&&<button type="button" className={control+' w-full'} onClick={()=>void translateTurn(retry.text,retry.from)}>{t('Retry translation')}</button>}
    {translating && <button type="button" className={control} onClick={() => { request.current?.abort(); request.current = null; setTranslating(false); setStatus('Translation canceled.') }}>{t('Cancel')}</button>}</div>}
  function faceBoard(full=false){return <section data-expanded={full} className={`face-preview relative flex flex-col overflow-hidden rounded-3xl border border-line ${full?'h-full min-h-0':'h-[calc(100svh-20rem)] min-h-[24rem]'}`} aria-label={t('Face-to-face conversation')}>
      {!full&&<button type="button" aria-label={t('Expand conversation')} title={t('Expand conversation')} disabled={voiceBusy||translating} onClick={()=>setExpanded(true)} className="absolute right-2 top-2 z-10 flex size-11 items-center justify-center rounded-full border border-line bg-panel text-muted disabled:opacity-50"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button>}
      {([leftCode, rightCode] as const).map((code, index) => {
        const output = turns.findLast(turn => turn.to === code)
        return <section key={code} className={`flex min-h-0 flex-1 flex-col justify-between gap-2 p-4 ${index === 0 ? 'rotate-180 bg-panel text-ink' : 'bg-accent-soft text-ink'}`} aria-label={languageName(code)}>
          <div className="flex items-center justify-between gap-2"><p className="min-w-0 wrap-anywhere text-lg font-bold sm:text-xl"><span aria-hidden="true">{languageCatalog[code].flag} </span>{languageName(code)}</p><div className="flex shrink-0 items-center">{output && <><ReadAloud text={output.translation} language={code} /><button type="button" className="min-h-11 px-2 text-xs text-accent" onClick={() => copy(output.translation)}>{t('Copy')}</button></>}</div></div>
          <p className={`min-h-0 flex-1 overflow-y-auto wrap-anywhere text-2xl leading-snug sm:text-3xl ${output?'font-semibold text-ink':'font-normal text-muted'}`} lang={code} dir={languageCatalog[code].direction}>{output?.translation || t(full?'Translation will appear here':'Tap to speak')}</p>
          {output?.personal && <p className="text-xs text-muted">{t('Personal card · unreviewed')}</p>}
          {output?.reviewWarning && <p className="text-xs text-warning">{t('High risk · pending human review')}</p>}
          {(full||previews[code]!=null||heard[code])&&<div className="flex items-end justify-between gap-3"><p className={`max-h-16 min-w-0 flex-1 overflow-y-auto wrap-anywhere text-sm ${previews[code] != null ? 'text-interim' : heard[code] ? 'text-ink' : 'text-muted'}`} lang={code} aria-live="polite">{previews[code] ?? heard[code] ?? t('Tap to speak')}</p></div>}
          <div className="flex shrink-0 justify-center pb-1 [&>div]:items-center">{microphone(code)}</div>
        </section>
      })}
    </section>}

  function chatBoard(full=false){return <section className="relative flex h-full min-h-0 flex-1 flex-col overflow-hidden rounded-3xl bg-paper" aria-label={t('Chat conversation')}>
      {!full&&<button type="button" aria-label={t('Expand conversation')} title={t('Expand conversation')} disabled={voiceBusy||translating} onClick={()=>setExpanded(true)} className="absolute right-2 top-2 z-10 flex size-11 items-center justify-center rounded-full border border-line bg-panel text-muted disabled:opacity-50"><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-5"><path d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg></button>}
      <div ref={thread} className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 pt-14 sm:p-4 sm:pt-14" aria-label={t('Conversation messages')}>
        {!turns.length && !voiceBusy && !translating && <p className="m-auto px-4 text-center text-sm text-muted">{t('Tap either microphone to start a conversation.')}</p>}
        {turns.map(turn => <article key={turn.id} className={`w-fit max-w-[92%] rounded-3xl lg:max-w-[70%] p-4 ${turn.from === rightCode ? 'self-end rounded-br-md bg-accent-soft text-ink' : 'self-start rounded-bl-md bg-panel text-ink'}`}>
          <div className="flex items-start justify-between gap-3"><p className="pt-2 text-xs text-muted" dir={languageCatalog[turn.from].direction} lang={turn.from}>{turn.original}</p><ReadAloud text={turn.translation} language={turn.to} /></div>
          <p className="mt-1 wrap-anywhere text-xl font-semibold leading-snug" lang={turn.to} dir={languageCatalog[turn.to].direction}>{turn.translation}</p>
          <p className="mt-2 text-[0.65rem] text-muted">{languageName(turn.from)} → {languageName(turn.to)}</p>
          {turn.personal && <p className="mt-2 text-xs text-muted">{t('Personal card · unreviewed')}</p>}
          {turn.reviewWarning && <p className="mt-2 text-xs text-warning">{t('High risk · pending human review')}</p>}
        </article>)}
        {([leftCode, rightCode] as const).map(code => previews[code] != null && <p key={code} className={`max-w-[92%] rounded-2xl bg-panel p-3 text-base text-interim ${code === rightCode ? 'self-end' : 'self-start'}`} lang={code} aria-live="polite">{previews[code] || t('Listening…')}</p>)}
        {translating && <p className="rounded-2xl bg-panel p-3 text-sm text-ink">{heard[pendingFrom]}<span className="mt-1 block text-xs text-muted">{t(status)}</span></p>}
      </div>
      <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 border-t border-line bg-panel p-3">
        {([leftCode, rightCode] as const).map((code, index) => <div key={code} className={index === 0 ? 'col-start-1 row-start-1' : 'col-start-3 row-start-1'}>
          <div className="flex min-w-0 flex-col items-center gap-2 [&>div]:w-full [&>div]:min-w-0 [&>div]:items-center" aria-label={t('Speak in {language}', { language: languageName(code) })}>
            <p className="min-h-8 text-center text-xs font-semibold">{languageName(code)}</p>{microphone(code)}
          </div>
        </div>)}
        <button type="button" aria-label={t('Swap languages')} disabled={voiceBusy || translating} onClick={() => setFlipped(value => !value)} className="col-start-2 row-start-1 mt-10 flex size-11 items-center justify-center rounded-full border border-line bg-paper text-xl text-accent disabled:opacity-50">⇄</button>
      </div>
    </section>}

  return <div className="conversation-workspace mx-auto w-full space-y-3">
    <div className="conversation-toolbar">
    <div className="conversation-pair"><LanguagePicker label="Translate from" value={near} disabled={voiceBusy||translating} onChange={code=>onPairChange(code,code===far?near:far)}/><span aria-hidden="true">↔</span><LanguagePicker label="Translate to" value={far} disabled={voiceBusy||translating} onChange={code=>onPairChange(code===near?far:near,code)}/></div>
    <div className="conversation-modes" role="tablist" aria-label={t('Conversation style')}>
      {([['chat', 'Chat'], ['face', 'Face to face']] as const).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={style === id} disabled={voiceBusy || translating} onClick={() => setStyle(id)}>{t(label)}</button>)}
    </div></div>
    {!expanded&&(style==='chat'?chatBoard():faceBoard())}<dialog ref={faceDialog} onClose={()=>setExpanded(false)} aria-label={t(style==='chat'?'Chat conversation':'Face-to-face conversation')} className="fixed inset-0 m-0 h-dvh max-h-none w-screen max-w-none border-0 bg-paper p-2 text-ink backdrop:bg-scrim"><div className="flex h-full min-h-0 flex-col gap-2"><button type="button" className={control+' shrink-0 self-center'} onClick={()=>faceDialog.current?.close()}>{t('Exit expanded view')}</button><div className="min-h-0 flex-1">{expanded&&(style==='chat'?chatBoard(true):faceBoard(true))}</div>{conversationFeedback()}</div></dialog>

    {!expanded&&conversationFeedback()}
  </div>
}

function TranslationPanel({ cards, engine, from, to, log, lookup, showTitle = true, result:storedResult, onResult, onSwap, onFromChange, onToChange, initialText, initialMethod }: {
  cards: Phrase[]
  engine: Engine
  from: PhraseLanguage
  to: PhraseLanguage
  log: (entry: LogEntry) => void
  initialText?: string
  initialMethod?: 'text' | 'camera'
  onSwap?: () => void
  onFromChange?: (language:Language)=>void
  onToChange?: (language:Language)=>void
  showTitle?: boolean
  result?: TranslationResult
  onResult: (result: TranslationResult | undefined) => void
  lookup: ReturnType<typeof buildTranslationLookup>
}) {
  const [draft, setDraft] = useWorkspaceSession('translate-draft:'+from+':'+to,initialText ?? '')
  const result=resultForDraft(storedResult,draft)
  const [inputMethod, setInputMethod] = useWorkspaceSession<'text' | 'speech' | 'camera'>('translate-method:'+from+':'+to,initialMethod ?? 'text')

  const [speechBusy, setSpeechBusy] = useState(false)
  const [speechPreview, setSpeechPreview] = useState<string | null>(null)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [suggestOpen, setSuggestOpen] = useState(false)
  const [activeSuggest, setActiveSuggest] = useState(0)
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const headingId = `direction-${from}`
  const inputId = `draft-${from}`
  useEffect(() => {
    const field = document.getElementById(inputId) as HTMLTextAreaElement | null
    const desktop = window.matchMedia('(min-width: 1025px)')
    function resize() {
      if (!field) return
      field.style.removeProperty('height')
      if (desktop.matches) {
        field.style.height = 'auto'
        field.style.height = Math.max(320, field.scrollHeight) + 'px'
      }
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [inputId, draft, speechPreview])
  const suggestionsId = `suggestions-${from}`
  const suggestions = useMemo(() => {
    if(!isCardLanguage(from)||!isCardLanguage(to))return []
    const ranked = rankSuggestions(draft, cards, from)
    const current = draft.trim()
    return ranked.filter(({ card }) => card[from as CardLanguage] !== current)
  }, [draft, cards, from])
  const showSuggestions = suggestOpen && suggestions.length > 0

  useEffect(() => {
    setActiveSuggest(0)
  }, [draft, from])

  async function findTranslation(override?: string) {
    const input = (override ?? draft).trim()
    if (!input || request.current) return
    const controller = new AbortController()
    request.current = controller
    setBusy(true)
    onResult(undefined)
    setStatus(t("Preparing translation…"))
    try {
      const translation = await runPhraseTranslation({
        input, from, to, engine, lookup, log, cards, inputMethod, signal: controller.signal,
        onStatus: message => { if (!controller.signal.aborted) setStatus(message) },
      })
      controller.signal.throwIfAborted()
      onResult({...translation,original:input})
      setStatus('')
    } catch (error) {
      if (!controller.signal.aborted) setStatus(!modelFor(engine,from,to)?t('This model does not support the selected language pair.'):error instanceof Error?error.message:t('Couldn’t translate. Connect to the internet if the language pack needs downloading, then try again.'))
    } finally {
      if (request.current === controller) {request.current = null;setBusy(false)}
    }
  }

  function acceptSuggestion(card: Phrase) {
    const text = card[from as CardLanguage]
    request.current?.abort()
    request.current = null
    setSuggestOpen(false)
    setDraft(text)
    onResult(undefined)
    setStatus('')
    void findTranslation(text)
  }

  function onDraftKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!showSuggestions) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActiveSuggest(index => (index + 1) % suggestions.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActiveSuggest(index => (index - 1 + suggestions.length) % suggestions.length)
    } else if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      const pick = suggestions[activeSuggest]
      if (pick) acceptSuggestion(pick.card)
    } else if (event.key === 'Escape') {
      event.preventDefault()
      setSuggestOpen(false)
    }
  }

  const activeOptionId = showSuggestions ? `${suggestionsId}-option-${suggestions[activeSuggest]?.card.id}` : undefined

  return (
    <form data-result={Boolean(result)} className="reference-translator flex min-w-0 flex-col gap-4 text-ink lg:grid lg:grid-cols-2 lg:items-stretch lg:gap-6" aria-labelledby={headingId} onSubmit={event => {
      event.preventDefault()
      if (speechBusy) return
      setSuggestOpen(false)
      void findTranslation()
    }}>
      <div className="translation-input relative rounded-[1.5rem] bg-panel p-4 sm:p-5 lg:flex lg:min-h-[26rem] lg:min-w-0 lg:flex-col lg:p-6">
      <div className="translation-source-language mb-4"><LanguagePicker label="Translate from" value={from} disabled={busy||speechBusy} onChange={code=>onFromChange?.(code)}/></div>
      <h2 id={headingId} className="sr-only">{languageName(from)} → {languageName(to)}</h2>
      {showTitle && <p className="sr-only">{languageName(from)} → {languageName(to)}</p>}
      <label htmlFor={inputId} className="sr-only">{t('Write in {language}', { language: languageName(from) })}</label>
      <div className="translation-composer rounded-2xl border border-line bg-panel p-3 shadow-sm lg:flex lg:flex-1 lg:flex-col">
        <textarea id={inputId} lang={from} dir={languageCatalog[from].direction} className={`block min-h-24 w-full resize-none lg:min-h-52 lg:flex-1 border-0 bg-transparent py-2 text-lg outline-none placeholder:text-muted ${speechPreview !== null ? 'text-interim' : 'text-ink'}`} rows={3}
          disabled={speechBusy} required maxLength={500} placeholder={typePrompt(from)} value={speechPreview ?? draft}
          role="combobox" aria-autocomplete="list" aria-expanded={showSuggestions} aria-controls={suggestionsId}
          aria-activedescendant={activeOptionId}
          onFocus={() => setSuggestOpen(true)}
          onBlur={() => setSuggestOpen(false)}
          onKeyDown={onDraftKeyDown}
          onChange={event => {
            request.current?.abort()
            request.current = null
            setBusy(false)
            setInputMethod('text')
            setDraft(event.target.value)
            setSuggestOpen(true)
            onResult(undefined)
            setStatus('')
          }} />
          <div className="translation-source-actions mt-2 flex items-end justify-between gap-3">
            <div className="flex items-center gap-3"><span className="translation-counter text-xs text-muted" aria-live="off">{(speechPreview ?? draft).length} / 500</span>{draft&&<button type="button" disabled={busy||speechBusy} className="min-h-11 text-xs font-semibold text-accent disabled:opacity-50" onClick={()=>{setDraft('');onResult(undefined);setStatus('')}}>{t('Clear text')}</button>}</div>
            <div className="flex items-center gap-3">
              <SpeechInput key={from} language={from} onPreview={setSpeechPreview} disabled={busy} onBusyChange={setSpeechBusy} onText={text => {
                setInputMethod('speech'); setDraft(text); onResult(undefined); setStatus(''); setSuggestOpen(false)
              }} />
              <button type="submit" disabled={busy || speechBusy} className="translation-desktop-submit min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-6 py-2 text-sm font-bold text-on-accent disabled:opacity-60"><span aria-hidden="true">→</span>{t('Translate')}</button>
            </div>
          </div>
        {showSuggestions && (
          <div className="translation-suggestions rounded-xl border-t border-line bg-panel text-ink">
            <p className="px-3 pt-2 text-[0.7rem] font-semibold tracking-wide text-muted uppercase">{t("Suggested cards")}</p>
            <ul id={suggestionsId} role="listbox" aria-label={t("Suggested phrases")} className="max-h-40 overflow-auto py-1">
              {suggestions.map(({ card }, index) => {
                const optionId = `${suggestionsId}-option-${card.id}`
                const active = index === activeSuggest
                return (
                  <li key={card.id} id={optionId} role="option" aria-selected={active}>
                    <button type="button"
                      className={`flex w-full items-start gap-2 px-3 py-2 text-left ${active ? 'bg-paper-deep' : 'hover:bg-paper'}`}
                      onMouseDown={event => event.preventDefault()}
                      onMouseEnter={() => setActiveSuggest(index)}
                      onClick={() => acceptSuggestion(card)}>
                      <span className="min-w-0 flex-1">
                        <span className="block wrap-anywhere text-sm font-medium" lang={from}>{card[from as CardLanguage]}</span>
                        <span className="mt-0.5 block wrap-anywhere text-xs text-muted" lang={to} dir={languageCatalog[to].direction}>{card[to as CardLanguage]}</span>
                        {needsHumanReviewWarning(card) && (
                          <span className="mt-1 block text-xs font-semibold text-warning">{t("High risk · pending human review")}</span>
                        )}
                      </span>
                      <span className="shrink-0 pt-0.5 text-xs font-semibold text-accent">{t("Use")}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </div>
        )}
      </div>
      <button type="button" disabled={!onSwap||busy||speechBusy} onClick={onSwap} aria-label={t('Swap languages')} title={t('Tap to swap')} className="translation-swap absolute -bottom-6 left-1/2 z-10 flex size-11 -translate-x-1/2 items-center justify-center rounded-full border-4 border-paper bg-accent text-2xl text-on-accent disabled:opacity-50 lg:bottom-auto lg:-right-8 lg:left-auto lg:top-1/2 lg:-translate-y-1/2 lg:translate-x-0"><span aria-hidden="true" className="lg:-rotate-90">↓</span></button>
      </div>
      <div className="translation-result relative flex min-h-40 flex-1 flex-col rounded-[1.5rem] bg-panel p-5 text-ink lg:min-w-0 lg:p-6" role="status">
        <div className="translation-target-language mb-2 flex items-end justify-between gap-2"><div className="min-w-0 flex-1"><LanguagePicker label="Translate to" value={to} disabled={busy||speechBusy} onChange={code=>onToChange?.(code)}/></div>{result && <ReadAloud text={result.text} language={to} />}</div>
        <div className="translation-reading" tabIndex={0} aria-label={t('Translation')}>
        {result ? <>
          <p className="mt-1 wrap-anywhere text-xl font-semibold leading-snug sm:text-2xl" lang={to} dir={languageCatalog[to].direction}>{result.text}</p>
          <p className="mt-2 text-sm text-muted" lang={from}>{draft}</p><p className="mt-1 text-xs text-muted">{result.source}</p>
          {result.reviewWarning && (
            <p className="mt-2 text-xs font-semibold text-warning">{t("High risk · pending human review")}</p>
          )}
        </> : <p className="mt-1 text-sm text-muted">{t("Your translation will appear here.")}</p>}
        </div>
        {result && <div className="translation-actions mt-4 grid grid-cols-4 gap-2 border-t border-line pt-3">
          <button type="button" className="flex min-h-11 items-center justify-center gap-2 text-sm" onClick={() => {
            try {
              const entry = { original: draft, translation: result.text, from, to, source: result.source, reviewWarning: result.reviewWarning }
              downloadTranslations([{...entry,id:crypto.randomUUID(),timestamp:new Date().toISOString()}])
              try { saveTranslation(entry); setStatus(t('Downloaded and kept in Saved translations.')) }
              catch { setStatus(t('File downloaded. Browser storage is unavailable; import the file later to reuse it.')) }
            } catch { setStatus(t('Could not download. Try again.')) }
          }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-5"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>{t('Download')}</button>
          <button type="button" className="flex min-h-11 items-center justify-center gap-2 text-sm" onClick={async () => {
            try {
              if (navigator.share) await navigator.share({ text: result.text })
              else { await navigator.clipboard.writeText(result.text); setStatus(t('Copied')) }
            } catch (error) { if (!(error instanceof DOMException && error.name === 'AbortError')) setStatus(t('Could not share. Try Copy instead.')) }
          }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-5"><circle cx="5" cy="12" r="3"/><circle cx="19" cy="5" r="3"/><circle cx="19" cy="19" r="3"/><path d="m8 11 8-5M8 13l8 5"/></svg>{t('Share')}</button>
          <button type="button" className="flex min-h-11 items-center justify-center gap-2 text-sm" onClick={async () => { try { await navigator.clipboard.writeText(result.text); setStatus(t('Copied')) } catch { setStatus(t('Could not copy. Select the translation to copy it.')) } }}><svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="size-5"><rect x="8" y="7" width="12" height="15" rx="2"/><path d="M16 7V2H3v15h5"/></svg>{t('Copy')}</button>
          <button type="submit" disabled={busy||speechBusy} className="translation-mobile-submit min-h-11 rounded-full bg-accent px-2 text-sm font-semibold text-on-accent disabled:opacity-50">{t('Translate')}</button>
        </div>}
        <div className="translation-submit mt-auto pt-4">
          {!result&&<button disabled={busy || speechBusy} onMouseDown={event => event.preventDefault()} className="translation-mobile-submit mx-auto flex min-h-11 items-center justify-center gap-2 rounded-full bg-accent px-6 py-2 text-sm font-bold text-on-accent disabled:opacity-60"><span aria-hidden="true">→</span>{t('Translate')}</button>}
          {busy&&<button type="button" className="mx-auto mt-2 block min-h-11 text-sm font-semibold text-accent" onClick={()=>{request.current?.abort();request.current=null;setBusy(false);setStatus(t('Translation canceled.'))}}>{t('Cancel')}</button>}{status && <p role="status" className="mt-3 text-center text-xs text-muted">{t(status)}</p>}

        </div>
      </div>
    </form>
  )
}
