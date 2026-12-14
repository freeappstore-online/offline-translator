import { prepareInferenceRuntime } from './inference-runtime'
import { modelCache, packSaved } from './pack-storage'
import { env, pipeline } from '@huggingface/transformers'
import type { TranslationPipeline } from '@huggingface/transformers'
import type { Language } from './model-options'

env.allowLocalModels = false
env.useBrowserCache = true
env.cacheKey = modelCache
if (env.backends.onnx.wasm) env.backends.onnx.wasm.numThreads = 1

let active: { model: string; revision: string; translator: TranslationPipeline } | undefined
let queue = Promise.resolve()
self.addEventListener('message', ({ data }: MessageEvent<{
  id: number; model: string; revision: string; input: string; from: Language; to: Language; beams?:number
}>) => {
  queue = queue.then(async () => {
    const { id, model, revision, input, from, to, beams } = data
    const started = performance.now()
    try {
      if (active?.model !== model || active?.revision !== revision) {
        if (env.backends.onnx.wasm) env.backends.onnx.wasm.wasmBinary = await prepareInferenceRuntime()
        const saved = await packSaved({ id: model, revision })
        self.postMessage({ id, status: saved ? 'Preparing saved model…' : 'Downloading model…' })
        // Transformers.js requires local access enabled for cache-only loading.
        env.allowLocalModels = saved
        await active?.translator.dispose()
        active = undefined
        const translator = await pipeline('translation', model, {
          revision, device: 'wasm', dtype: 'q8', local_files_only: saved,
          progress_callback: event => {
            if (event.status === 'progress') {
              self.postMessage({ id, status: saved ? 'Preparing saved model…' : `Downloading ${event.file.split('/').pop()}… ${Math.round(event.progress)}%` })
            }
          },
        })
        active = { model, revision, translator }
      }
      const prepared = performance.now()
      self.postMessage({ id, status: 'Translating…' })
      const options = model.includes('m2m100') ? { src_lang: from, tgt_lang: to } : {}
      const [result] = await active.translator(input, { ...options, ...(beams===3?{num_beams:3,do_sample:false}:{}), max_new_tokens: Math.min(512, Math.max(128, Math.ceil(input.length * 1.5))) })
      const text = result.translation_text.trim()
      if (!text) throw new Error('Empty translation')
      self.postMessage({ id, text, metrics: { preparationMs: prepared - started, inferenceMs: performance.now() - prepared, decodingBeams:beams===3?3:undefined, decodingPolicy:beams===3?'beam-3':'model-default' } })
    } catch (error) {
      self.postMessage({ id, error: String(error) })
    }
  })
})
