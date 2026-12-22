import {languageCatalog,isLanguage} from './languages'
import type {SavedTranslation} from './saved-translations'
export const downloadFormat='offline-translator-translations'
export function translationBundle(entries:readonly SavedTranslation[]){return {format:downloadFormat,version:1,entries}}
export function parseTranslationDownload(text:string):SavedTranslation[]{
 let value:unknown
 try {
  const json=text.trim().startsWith('<')?text.match(/<script\b[^>]*\bid=["']offline-translator-data["'][^>]*>([\s\S]*?)<\/script\s*>/i)?.[1]:text
  if(!json)throw new Error()
  value=JSON.parse(json)
 }catch{throw new Error('Choose a translation download from this app.')}
 const bundle=value as {format?:unknown;version?:unknown;entries?:unknown}
 if(bundle?.format!==downloadFormat||bundle.version!==1||!Array.isArray(bundle.entries)||!bundle.entries.length||bundle.entries.length>1000)throw new Error('Choose a translation download from this app.')
 return bundle.entries.map((item:unknown)=>{
  const e=item as SavedTranslation
  if(!e||typeof e.original!=='string'||!e.original.trim()||e.original.length>500||typeof e.translation!=='string'||!e.translation.trim()||e.translation.length>20000||!isLanguage(e.from)||!isLanguage(e.to)||e.from===e.to||typeof e.timestamp!=='string'||!Number.isFinite(Date.parse(e.timestamp))||(e.source!==undefined&&(typeof e.source!=='string'||e.source.length>300))||(e.reviewWarning!==undefined&&typeof e.reviewWarning!=='boolean'))throw new Error('This file contains an invalid translation.')
  return {id:crypto.randomUUID(),original:e.original,translation:e.translation,from:e.from,to:e.to,timestamp:e.timestamp,...(e.source?{source:e.source}:{}),...(e.reviewWarning?{reviewWarning:true}:{})}
 })
}
const escapeHTML=(value:string)=>value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!))
export function translationHTML(entries:readonly SavedTranslation[]){
 const label=(code:SavedTranslation['from'])=>`${languageCatalog[code].flag} ${languageCatalog[code].name}`
 const pairs=[...new Set(entries.map(e=>`${e.from}-${e.to}`))]
 const sections=pairs.map(pair=>{
  const rows=entries.filter(e=>`${e.from}-${e.to}`===pair),first=rows[0]
  return `<section id="pair-${pair}"><h2>${escapeHTML(label(first.from))} → ${escapeHTML(label(first.to))}</h2>${rows.map((e,index)=>`<article id="entry-${pair}-${index}"><header><a href="#contents">↑ Index</a><time>${escapeHTML(new Date(e.timestamp).toLocaleString())}</time></header><div class="bilingual"><div><h3>${escapeHTML(label(e.from))}</h3><p lang="${e.from}" dir="${languageCatalog[e.from].direction}">${escapeHTML(e.original)}</p></div><div class="translated"><h3>${escapeHTML(label(e.to))}</h3><p lang="${e.to}" dir="${languageCatalog[e.to].direction}">${escapeHTML(e.translation)}</p></div></div>${e.source?`<small>${escapeHTML(e.source)}</small>`:''}${e.reviewWarning?'<p class="warning">High risk · pending human review</p>':''}</article>`).join('')}</section>`
 }).join('')
 const data=JSON.stringify(translationBundle(entries)).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026')
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'"><title>Saved translations · Offline Translator</title><style>*{box-sizing:border-box}body{margin:0;background:#061841;color:#30223d;font:16px/1.6 system-ui,sans-serif}main{max-width:1100px;margin:auto;padding:32px 20px}h1{color:#fff;font-size:2rem}h2{color:#fff;font-size:1.15rem;margin-top:32px}h3{font-size:.85rem;color:#8224b5;margin:0 0 12px}nav,article{background:#fff;border-radius:16px;padding:24px;margin:18px 0}nav ul{padding-left:20px}nav a{display:inline-block;padding:7px 0;color:#7521a5}header{display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;font-size:.75rem;color:#65566e}header a{color:#7521a5}.bilingual{display:grid;grid-template-columns:1fr 1fr;gap:28px;margin:24px 0 12px}.bilingual>div{min-width:0}p{white-space:pre-wrap;overflow-wrap:anywhere;margin:0}.translated{border-left:1px solid #e5d8ef;padding-left:28px}.translated p{font-size:1.2rem;font-weight:600}small{color:#65566e}.warning{color:#8b5916;font-size:.85rem;margin-top:12px}.hint{color:#d5c8e1}article{scroll-margin-top:20px}@media(max-width:600px){.bilingual{grid-template-columns:1fr;gap:20px}.translated{border-left:0;border-top:1px solid #e5d8ef;padding:20px 0 0}main{padding:20px 12px}nav,article{padding:20px}}@media print{body{background:#fff}h1,h2,.hint{color:#30223d}article{border:1px solid #ddd;break-inside:avoid}header a{display:none}}</style></head><body><main><h1>Saved translations</h1><p class="hint">Works offline. Open this file to read it, or import it into Offline Translator to reuse these results.</p><nav id="contents" aria-label="Translation index"><h2 style="color:#30223d;margin:0">Index</h2>${pairs.map(pair=>{const rows=entries.filter(e=>`${e.from}-${e.to}`===pair),e=rows[0];return `<h3 style="margin-top:20px">${escapeHTML(label(e.from))} → ${escapeHTML(label(e.to))}</h3><ul>${rows.map((e,i)=>`<li><a href="#entry-${pair}-${i}">${escapeHTML(e.original.slice(0,100))}${e.original.length>100?'…':''}</a></li>`).join('')}</ul>`}).join('')}</nav>${sections}</main><script id="offline-translator-data" type="application/json">${data}</script></body></html>`
}
export function downloadTranslations(entries:readonly SavedTranslation[]){
 if(!entries.length)throw new Error('No saved translations to download.')
 const url=URL.createObjectURL(new Blob([translationHTML(entries)],{type:'text/html;charset=utf-8'}))
 const anchor=document.createElement('a');anchor.href=url;anchor.download=entries.length===1?`translation-${entries[0].from}-${entries[0].to}.html`:'saved-translations.html';anchor.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
