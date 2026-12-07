export const qualityPolicyVersion = '2026-12-07.v1'
const scripts = {zh:/\p{Script=Han}/u,ja:/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u,ko:/\p{Script=Hangul}/u,ar:/\p{Script=Arabic}/u,hi:/\p{Script=Devanagari}/u}
const normalize = text => String(text).normalize('NFKC').trim().replace(/\s+/gu,' ').toLocaleLowerCase()
const digits = text => text.normalize('NFKC').replace(/[٠-٩۰-۹]/gu,c=>String((c.charCodeAt(0)-(c<='٩'?0x660:0x6f0)))).match(/\p{N}+/gu)||[]
/** Flags are triage signals, never proof of semantic correctness. */
export function screenTranslation(entry) {
  const flags=[]
  if(entry.error || typeof entry.translation!=='string' || !entry.translation.trim()) return {policyVersion:qualityPolicyVersion,status:'technical-failure',flags:['missing-output'],meaning:'not-assessed'}
  if(entry.from===entry.to)flags.push('same-language-direction')
  if(normalize(entry.original)===normalize(entry.translation)&&[...entry.original].length>12) flags.push('unchanged-output')
  const timePattern=/(\d{1,2})\s*(?::|h|giờ|点|點)\s*(\d{2})/gu
  const clockValues=text=>[...text.normalize('NFKC').matchAll(timePattern)].map(m=>`${Number(m[1])%12}:${Number(m[2])}`)
  const sourceTimes=clockValues(entry.original),targetTimes=clockValues(entry.translation)
  if(sourceTimes.some(time=>!targetTimes.includes(time)))flags.push('time-may-have-changed')
  const sourceNumbers=new Set(digits(entry.original.replace(timePattern,''))), targetNumbers=new Set(digits(entry.translation.replace(timePattern,'')))
  if([...sourceNumbers].some(n=>!targetNumbers.has(n)))flags.push('number-may-have-changed')
  const identifiers=entry.original.normalize('NFKC').match(/\b(?=[A-Z0-9-]*[A-Z])(?=[A-Z0-9-]*\d)[A-Z0-9]+(?:-[A-Z0-9]+)*\b/gu)||[]
  if(identifiers.some(id=>!entry.translation.normalize('NFKC').toUpperCase().includes(id)))flags.push('identifier-may-have-changed')
  if(scripts[entry.to]&&/\p{L}/u.test(entry.original)&&!scripts[entry.to].test(entry.translation))flags.push('unexpected-target-script')
  if(entry.translation.length>Math.max(100,entry.original.length*8)) flags.push('unusually-long-output')
  return {policyVersion:qualityPolicyVersion,status:flags.length?'needs-review':'screened',flags,meaning:'not-assessed'}
}
export function releaseReadiness(rows) {
  const counts={total:rows.length,technicalFailures:0,flagged:0,agentAssessed:0,humanAccepted:0}
  for(const row of rows){const screen=screenTranslation(row.entry);if(screen.status==='technical-failure')counts.technicalFailures++;if(screen.flags.length)counts.flagged++;if(row.judgments?.length)counts.agentAssessed++;if(row.human?.action==='accepted')counts.humanAccepted++}
  return {...counts,status:!rows.length?'untested':counts.humanAccepted===rows.length&&!counts.technicalFailures?'human-reviewed-sample':'pending-review',policyVersion:qualityPolicyVersion}
}
