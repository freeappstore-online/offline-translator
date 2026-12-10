import {modelFor, type Engine, type Language} from './model-options'
export const automaticKey='translator-model-automatic'
export function automaticEnabled(){try{return JSON.parse(localStorage.getItem(automaticKey)??'true')!==false}catch{return true}}
/** Provisional preference from the maintainer's English–Vietnamese comparison.
 * Other pairs have no comparative winner; avoid a known failing candidate,
 * then prefer the smaller dedicated download. Never infer verified quality. */
export function chooseInstalled(from:Language,to:Language,installed:Partial<Record<Engine,boolean>>):Engine|undefined{
 if(installed.multilingual&&(!installed.opus||((from==='en'&&to==='vi')||(from==='vi'&&to==='en'))))return 'multilingual'
 if(installed.opus&&!modelFor('opus',from,to)?.qualityNote)return 'opus'
 return installed.multilingual?'multilingual':installed.opus?'opus':undefined
}
export async function installedModel(from:Language,to:Language){
 const {packSaved}=await import('./pack-storage')
 const rows=await Promise.all((['opus','multilingual'] as const).map(async engine=>{const model=modelFor(engine,from,to);return [engine,Boolean(model&&await packSaved(model))] as const}))
 return chooseInstalled(from,to,Object.fromEntries(rows))
}
