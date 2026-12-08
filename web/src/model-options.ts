import type { Language } from './languages'
import { dedicatedModelFor } from './dedicated-registry'
export type { Language } from './languages'
export const engines = {
  opus: 'OPUS-MT · Dedicated direction',
  multilingual: 'M2M100 · 12 languages',
}

export type Engine = keyof typeof engines

const multilingual = { id: 'Xenova/m2m100_418M', revision: '9c374f0b7aca709787cea97b047bfbbd1559d177', qualityNote: 'Great Wall entity errors observed in English↔Chinese smoke samples (2026-12-08); see recorded evidence.' }

export function modelFor(engine: Engine, from: Language, to: Language) {
  if (from === to) return undefined
  if (engine === 'multilingual') return multilingual
  const model = dedicatedModelFor(from,to)
  return model ? {id:model.id, revision:model.revision, qualityNote:model.qualityNote} : undefined
}
