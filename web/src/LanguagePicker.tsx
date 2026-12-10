import { languageCatalog, languageCodes } from './languages'
import { t, languageName } from './i18n'
import { useId, useState } from 'react'
import type { Language } from './model-options'

export const languageLabels = Object.fromEntries(Object.entries(languageCatalog).map(([code,item])=>[code,{...item,translatedName:item.english}])) as unknown as Record<Language, {name:string;translatedName:string;flag:string;lang:string}>

const searchable = (value: string) => value.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()

export function LanguagePicker({ label, value, disabled, onChange, codes = languageCodes }: {
  label: string
  codes?: readonly Language[]
  value: Language
  disabled: boolean
  onChange: (value: Language) => void
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [highlight, setHighlight] = useState(0)
  const selected = languageLabels[value]
  const options = codes.filter(code => searchable([code, languageLabels[code].name, languageLabels[code].translatedName, languageName(code)].join(' ')).includes(searchable(query.trim())))
  const display = languageName(value)

  function choose(code: Language) {
    onChange(code)
    setOpen(false)
  }

  return <div className="relative min-w-0" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setOpen(false)
  }}>
    <label className="mb-2 block text-sm font-semibold" htmlFor={id}>{t(label)}</label>
    <div className="flex min-h-12 items-center gap-2 rounded-xl border border-line bg-panel px-3 focus-within:outline-2 focus-within:outline-accent">
      <span aria-hidden="true" className="shrink-0 text-lg">{selected.flag}</span>
      <div className="relative min-w-0 flex-1">
      <span aria-hidden="true" className={`pointer-events-none block wrap-anywhere py-3 text-sm leading-snug sm:text-base ${open?'invisible':''}`}>{display}</span>
      <input id={id} role="combobox" aria-autocomplete="list" aria-expanded={open}
        aria-controls={id + '-list'} aria-activedescendant={open && options[highlight] ? id + '-' + options[highlight] : undefined}
        disabled={disabled} value={open ? query : display} placeholder={t("Search languages")}
        className={`absolute inset-0 h-full w-full min-w-0 bg-transparent text-base outline-none disabled:opacity-50 ${open?'text-ink':'text-transparent'}`}
        onFocus={() => { setOpen(true); setQuery(''); setHighlight(0) }}
        onClick={() => { if (!open) { setOpen(true); setQuery(''); setHighlight(0) } }}
        onChange={event => { setQuery(event.target.value); setOpen(true); setHighlight(0) }}
        onKeyDown={event => {
          if (event.key === 'Escape') { event.preventDefault(); setOpen(false); return }
          if (event.key === 'Enter' && open) {
            event.preventDefault()
            if (options[highlight]) choose(options[highlight])
          }
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            if (!open) { setOpen(true); setQuery(''); setHighlight(0); return }
            setHighlight(index => options.length ? (index + (event.key === 'ArrowDown' ? 1 : -1) + options.length) % options.length : 0)
          }
        }} />
      </div>
      <span aria-hidden="true" className="shrink-0">⌄</span>
    </div>
    {open && <div id={id + '-list'} role="listbox" aria-label={label}
      className="absolute inset-x-0 top-full z-20 mt-1 max-h-64 overflow-y-auto rounded-xl border border-line bg-popover p-1">
      {options.map((code, index) => {
        const language = languageLabels[code]
        return <div key={code} id={id + '-' + code} role="option" aria-selected={code === value}
          className={`flex min-h-12 cursor-pointer items-center gap-3 rounded-lg px-3 py-2 text-sm ${highlight === index ? 'bg-accent-soft' : ''}`}
          onMouseDown={event => event.preventDefault()} onMouseEnter={() => setHighlight(index)}
          onClick={() => choose(code)}>
          <span aria-hidden="true" className="text-xl">{language.flag}</span>
          <span className="font-semibold">{languageName(code)}</span>
          {code === value && <span aria-hidden="true" className="ml-auto">✓</span>}
        </div>
      })}
      {!options.length && <p className="px-3 py-3 text-sm text-muted" role="status">{t("No matching languages")}</p>}
    </div>}
  </div>
}
