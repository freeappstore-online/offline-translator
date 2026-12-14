import {speechModels} from './speech-model'
import {ocrLanguageBytes} from './ocr-languages'
import { dedicatedModelFor } from './dedicated-registry'
import { isCardLanguage } from './languages'
import type { Language } from './model-options'
export type PackageItem = { key: string; kind: 'phrases' | 'translation' | 'speech' | 'camera'; title: string; bytes: number; info: string; from?: Language; to?: Language; runtime?: 'onnx' | 'ocr' }
// Verified public pinned-model file metadata and decompressed OCR data, 2026-11-26 (shared resources); dedicated-model metadata 2026-12-08.
export const sharedRuntimeBytes = { onnx: 14264830, ocr: 6936428 }
export const recommendationVersion = 'quality-candidates-v2-provisional'
export function packagesForPair(from: Language, to: Language, phraseBytes: number): PackageItem[] {
  const rows: PackageItem[] = [
    { key: 'phrases', kind: 'phrases', title: 'Travel phrases', bytes: phraseBytes, info: 'Saves the shared card library for offline lookup. Pending cards still require review.' },
    { key: 'multilingual', kind: 'translation', title: 'Multilingual translator', bytes: 639976029, runtime: 'onnx', info: 'One shared translation model covers both directions and all 12 translation languages. This starter choice is provisional, not a proven accuracy winner.' },
    { key: 'speech', kind: 'speech', title: 'Voice input · smaller baseline', bytes: speechModels.compact.bytes, runtime: 'onnx', info: 'Whisper Tiny turns speech into text locally. Shared across all 12 translation languages; live text may be revised. Recognition errors are possible.' },
    {key:'speech-enhanced',kind:'speech',title:'Voice input · larger candidate',bytes:speechModels.enhanced.bytes,runtime:'onnx',info:'Larger multilingual speech recognizer (Whisper Base). A quality candidate for all 12 languages; uses more memory and may finalize more slowly. Across one synthetic sample per language it had fewer character errors in eight languages and more in four. Both models failed Hindi script fidelity. Real-recording accuracy remains unverified.'},
    ...[...new Set([from, to])].map(code => ({ key: 'ocr-' + code, kind: 'camera' as const, title: 'Camera', bytes: ocrLanguageBytes[code], from: code, runtime: 'ocr' as const, info: 'Recognizes text in photos on this device. Each language needs its own data; the camera runtime is shared.' })),
  ]
  if (!isCardLanguage(from) || !isCardLanguage(to)) rows.splice(0,1)
  for (const [source,target] of [[from,to],[to,from]] as [Language,Language][]) {
    const model=dedicatedModelFor(source,target)
    if(model) rows.push({key:model.key,kind:'translation',title:'Language-pair translator',bytes:model.bytes,from:source,to:target,runtime:'onnx',info:`Direct, direction-specific experimental model. ${model.id} · ${model.revision}. No pivot or silent fallback. Artifact files verified; quality and device compatibility require testing. ${model.qualityNote ?? ""}`})
  }
  return rows
}
export function recommendedPackages(from: Language, to: Language) {
  return [...new Set([...(isCardLanguage(from)&&isCardLanguage(to)?['phrases']:[]), 'multilingual', 'speech', ...[from,to].map(code=>'ocr-'+code)])]
}
export function estimateSelection(items: PackageItem[], keys: readonly string[], saved: Record<string, boolean>, runtimes: Partial<Record<'onnx' | 'ocr', boolean>> = {}) {
  const selected = items.filter(item => keys.includes(item.key)), required = new Set(selected.flatMap(item => item.runtime ? [item.runtime] : []))
  return {
    total: selected.reduce((sum, item) => sum + item.bytes, 0) + [...required].reduce((sum, key) => sum + sharedRuntimeBytes[key], 0),
    additional: selected.filter(item => !saved[item.key]).reduce((sum, item) => sum + item.bytes, 0) + [...required].filter(key => !runtimes[key]).reduce((sum, key) => sum + sharedRuntimeBytes[key], 0),
  }
}
export function translationForSelection(keys: readonly string[], from: Language, to: Language) {
  if (keys.includes('multilingual')) return { engine: 'multilingual' as const, from, to }
  for (const [source,target] of [[from,to],[to,from]] as [Language,Language][]) {
    const model=dedicatedModelFor(source,target)
    if(model && keys.includes(model.key)) return {engine:'opus' as const,from:source,to:target}
  }
  return undefined
}
export function formatStorage(bytes: number) { return bytes === 0 ? '0 MB' : (bytes / 1000000).toFixed(bytes < 10000000 ? 1 : 0) + ' MB' }
/** Sequential work, no duplicate downloads, and stop at the first failure/cancel. */
export async function installSelection(keys: readonly string[], signal: AbortSignal, install: (key: string) => Promise<void>) {
  for (const key of new Set(keys)) { signal.throwIfAborted(); await install(key); signal.throwIfAborted() }
}
