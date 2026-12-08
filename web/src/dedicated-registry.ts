import inventory from './dedicated-models.json'
import type { Language } from './languages'

/** Artifact availability only. Quality and device compatibility need separate evidence. */
export const dedicatedModels = inventory.models.map(row => {
  const [from, to] = row.pair.split('-') as [Language, Language]
  return { ...row, key: row.pair, from, to }
})
export const dedicatedModelFor = (from: Language, to: Language) => dedicatedModels.find(row => row.from === from && row.to === to)
export const dedicatedCoverage = inventory
