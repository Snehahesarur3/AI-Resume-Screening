import { cloneElement, isValidElement, useEffect, useId, useState } from 'react'
import { AlertCircle, ChevronLeft, ChevronRight, Inbox, Loader2, X } from 'lucide-react'
import { STATUS_STYLES, humanize, scoreTone } from '../utils/format'

export function Spinner({ className = 'h-5 w-5' }) {
  return <Loader2 className={`animate-spin text-brand-600 ${className}`} aria-label="Loading" />
}

export function PageLoader({ label = 'Loading…' }) {
  return (
    <div className="flex items-center justify-center gap-3 py-20 text-slate-500">
      <Spinner /> <span className="text-sm">{label}</span>
    </div>
  )
}

export function ErrorAlert({ message, onRetry }) {
  if (!message) return null
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
      <AlertCircle className="h-5 w-5 shrink-0" />
      <div className="flex-1">{message}</div>
      {onRetry && <button onClick={onRetry} className="font-medium underline">Retry</button>}
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title, description, action }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-14 px-6">
      <div className="rounded-full bg-slate-100 p-3 mb-3"><Icon className="h-6 w-6 text-slate-400" /></div>
      <h3 className="text-sm font-semibold text-slate-800">{title}</h3>
      {description && <p className="mt-1 text-sm text-slate-500 max-w-sm">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}

export function PageHeader({ title, subtitle, actions, back }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {back}
        <h1 className="text-2xl font-semibold text-slate-900 truncate">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  )
}

export function Card({ title, actions, children, className = '', bodyClass = 'p-5' }) {
  return (
    <section className={`card min-w-0 ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">{title}</h2>
          {actions}
        </header>
      )}
      <div className={bodyClass}>{children}</div>
    </section>
  )
}

export function StatCard({ label, value, icon: Icon, hint, tone = 'brand' }) {
  const tones = {
    brand: 'bg-brand-50 text-brand-600', green: 'bg-emerald-50 text-emerald-600',
    amber: 'bg-amber-50 text-amber-600', violet: 'bg-violet-50 text-violet-600',
    slate: 'bg-slate-100 text-slate-600', red: 'bg-red-50 text-red-600',
  }
  return (
    <div className="card min-w-0 p-4 sm:p-5 flex items-start gap-3 sm:gap-4">
      {Icon && <div className={`hidden sm:block rounded-lg p-2.5 ${tones[tone]}`}><Icon className="h-5 w-5" /></div>}
      <div className="min-w-0">
        <p className="text-sm text-slate-500">{label}</p>
        <p className="text-2xl font-semibold text-slate-900 mt-0.5 tabular-nums">{value ?? '—'}</p>
        {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
      </div>
    </div>
  )
}

export function StatusBadge({ status }) {
  if (!status) return null
  return (
    <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLES[status] || 'bg-slate-100 text-slate-700 ring-slate-200'}`}>
      {humanize(status)}
    </span>
  )
}

export function SkillChip({ name, variant = 'neutral' }) {
  const styles = {
    neutral: 'bg-slate-100 text-slate-700',
    matched: 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200',
    missing: 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200',
    brand: 'bg-brand-50 text-brand-700',
  }
  return <span className={`inline-flex rounded-md px-2 py-0.5 text-xs font-medium ${styles[variant]}`}>{name}</span>
}

export function ScoreBar({ score, showLabel = true, size = 'md' }) {
  const tone = scoreTone(score)
  const h = size === 'sm' ? 'h-1.5' : 'h-2'
  return (
    <div className="flex items-center gap-2 min-w-[110px]">
      <div className={`flex-1 rounded-full bg-slate-100 ${h} overflow-hidden`} role="progressbar"
        aria-valuenow={score ?? 0} aria-valuemin={0} aria-valuemax={100}>
        <div className={`${h} rounded-full ${tone.bar} transition-all`} style={{ width: `${Math.max(0, Math.min(100, score ?? 0))}%` }} />
      </div>
      {showLabel && <span className={`text-sm font-semibold tabular-nums w-12 text-right ${tone.text}`}>
        {score === null || score === undefined ? '—' : `${Math.round(score)}%`}
      </span>}
    </div>
  )
}

export function ScoreRing({ score, size = 112 }) {
  const r = (size - 12) / 2
  const c = 2 * Math.PI * r
  const tone = scoreTone(score)
  const stroke = { 'bg-emerald-500': '#10b981', 'bg-brand-500': '#3b82f6', 'bg-amber-500': '#f59e0b', 'bg-red-400': '#f87171', 'bg-slate-300': '#cbd5e1' }[tone.bar]
  return (
    <div className="relative inline-flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="#f1f5f9" strokeWidth="10" fill="none" />
        <circle cx={size / 2} cy={size / 2} r={r} stroke={stroke} strokeWidth="10" fill="none" strokeLinecap="round"
          strokeDasharray={c} strokeDashoffset={c * (1 - (score ?? 0) / 100)} />
      </svg>
      <div className="absolute text-center">
        {/* font scales with the ring so "100%" always fits inside it */}
        <div className={`font-bold tabular-nums leading-none ${tone.text}`} style={{ fontSize: Math.round(size * 0.2) }}>
          {score == null ? '—' : `${Math.round(score)}%`}
        </div>
        <div className="text-slate-500 mt-1" style={{ fontSize: Math.max(10, Math.round(size * 0.1)) }}>match</div>
      </div>
    </div>
  )
}

export function Modal({ open, onClose, title, children, footer, size = 'md' }) {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-slate-900/50" onClick={onClose} />
      <div className={`relative w-full ${widths[size]} max-h-[90vh] flex flex-col rounded-xl bg-white shadow-xl`}>
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600" aria-label="Close"><X className="h-5 w-5" /></button>
        </div>
        <div className="px-5 py-4 overflow-y-auto">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-slate-100 px-5 py-3">{footer}</div>}
      </div>
    </div>
  )
}

export function ConfirmDialog({ open, title = 'Are you sure?', message, confirmLabel = 'Confirm', danger = true, onConfirm, onCancel }) {
  const [busy, setBusy] = useState(false)
  const run = async () => {
    setBusy(true)
    try { await onConfirm() } finally { setBusy(false) }
  }
  return (
    <Modal open={open} onClose={busy ? undefined : onCancel} title={title} size="sm"
      footer={<>
        <button className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className={danger ? 'btn-danger' : 'btn-primary'} onClick={run} disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} {confirmLabel}
        </button>
      </>}>
      <p className="text-sm text-slate-600">{message}</p>
    </Modal>
  )
}

export function Pagination({ page, pages, total, onChange }) {
  if (!pages || pages <= 1) return total ? <p className="px-4 py-3 text-xs text-slate-500">{total} result{total === 1 ? '' : 's'}</p> : null
  return (
    <div className="flex items-center justify-between px-4 py-3 text-sm">
      <span className="text-slate-500 text-xs">Page {page} of {pages} · {total} results</span>
      <div className="flex gap-1">
        <button className="btn-secondary btn-sm" disabled={page <= 1} onClick={() => onChange(page - 1)} aria-label="Previous page"><ChevronLeft className="h-4 w-4" /></button>
        <button className="btn-secondary btn-sm" disabled={page >= pages} onClick={() => onChange(page + 1)} aria-label="Next page"><ChevronRight className="h-4 w-4" /></button>
      </div>
    </div>
  )
}

/**
 * Form field wrapper. The label is linked to the control (htmlFor/id) so screen
 * readers announce it and clicking the label focuses the input; the hint/error
 * text is linked via aria-describedby.
 */
export function Field({ label, error, children, hint, className = '' }) {
  const autoId = useId()
  const single = isValidElement(children) ? children : null
  const id = single?.props.id || autoId
  const noteId = `${id}-note`
  const note = error || hint
  const control = single
    ? cloneElement(single, {
      id,
      ...(note ? { 'aria-describedby': noteId } : {}),
      ...(error ? { 'aria-invalid': true } : {}),
    })
    : children
  return (
    <div className={className}>
      {label && <label className="label" htmlFor={single ? id : undefined}>{label}</label>}
      {control}
      {note && <p id={noteId} className={`mt-1 text-xs ${error ? 'text-red-600' : 'text-slate-500'}`}>{note}</p>}
    </div>
  )
}

export function Table({ children }) {
  return <div className="overflow-x-auto"><table className="min-w-full">{children}</table></div>
}
