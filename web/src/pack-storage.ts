import { dedicatedModels } from './dedicated-registry'
import { languageCatalog } from './languages'
import { modelFor, type Language } from './model-options'

export const modelCache = 'offline-translator-models-v1'
export const phraseCache = 'offline-translator-phrases-v1'
export const phraseUrl = new URL('/offline-phrase-package.json', location.origin).href
export const packs = [
  ...dedicatedModels.map(row => ({ key:row.key, name:`${languageCatalog[row.from].english} → ${languageCatalog[row.to].english}`, size:`About ${Math.ceil(row.bytes / 1000000)} MB`, from:row.from, to:row.to, model:{id:row.id,revision:row.revision} })),
  { key: 'multilingual', name: '12 translation languages', size: 'About 640 MB', from: 'en', to: 'vi', model: modelFor('multilingual', 'en', 'vi')! },
] satisfies { key: string; name: string; size: string; from: Language; to: Language; model: { id: string; revision: string } }[]

const files = ['config.json', 'tokenizer_config.json', 'tokenizer.json', 'generation_config.json',
  'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx']

export async function packSaved(model: { id: string; revision: string }) {
  const cache = await caches.open(modelCache)
  const prefix = `https://huggingface.co/${model.id}/resolve/${model.revision}/`
  const responses = await Promise.all(files.map(file => cache.match(prefix + file)))
  return responses.every(response => response?.ok)
}

export async function savePhrases(cards: unknown[]) {
  if (!cards.length) throw new Error('The phrase library has not loaded yet.')
  const cache = await caches.open(phraseCache)
  await cache.put(phraseUrl, new Response(JSON.stringify(cards), { headers: { 'Content-Type': 'application/json' } }))
}
