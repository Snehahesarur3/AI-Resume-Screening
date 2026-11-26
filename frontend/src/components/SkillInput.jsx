import { useState } from 'react'
import { X } from 'lucide-react'

/** Tag-style input for skill lists. Enter or comma adds a skill. */
export default function SkillInput({ value = [], onChange, placeholder = 'Type a skill and press Enter', id }) {
  const [draft, setDraft] = useState('')

  const add = (raw) => {
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean)
    if (!parts.length) return
    const existing = new Set(value.map((v) => v.toLowerCase()))
    const next = [...value]
    parts.forEach((p) => { if (!existing.has(p.toLowerCase())) { next.push(p); existing.add(p.toLowerCase()) } })
    onChange(next)
    setDraft('')
  }

  return (
    <div className="input flex flex-wrap gap-1.5 min-h-[42px] cursor-text" onClick={() => document.getElementById(id)?.focus()}>
      {value.map((s) => (
        <span key={s} className="inline-flex items-center gap-1 rounded-md bg-brand-50 px-2 py-0.5 text-xs font-medium text-brand-700">
          {s}
          <button type="button" onClick={() => onChange(value.filter((v) => v !== s))} aria-label={`Remove ${s}`}
            className="text-brand-400 hover:text-brand-700"><X className="h-3 w-3" /></button>
        </span>
      ))}
      <input id={id} value={draft} onChange={(e) => setDraft(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(draft) }
          if (e.key === 'Backspace' && !draft && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={() => add(draft)}
        className="flex-1 min-w-[140px] border-0 p-0 text-sm focus:outline-none focus:ring-0"
        placeholder={value.length ? '' : placeholder} />
    </div>
  )
}
