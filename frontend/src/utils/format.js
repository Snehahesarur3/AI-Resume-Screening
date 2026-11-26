export const APPLICATION_STATUSES = [
  'Applied', 'Under Review', 'Shortlisted', 'Interview Scheduled', 'Selected', 'Rejected', 'On Hold',
]

export const STATUS_STYLES = {
  Applied: 'bg-slate-100 text-slate-700 ring-slate-200',
  'Under Review': 'bg-sky-50 text-sky-700 ring-sky-200',
  Shortlisted: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  'Interview Scheduled': 'bg-violet-50 text-violet-700 ring-violet-200',
  Selected: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Rejected: 'bg-red-50 text-red-700 ring-red-200',
  'On Hold': 'bg-amber-50 text-amber-800 ring-amber-200',
  open: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  draft: 'bg-slate-100 text-slate-700 ring-slate-200',
  closed: 'bg-red-50 text-red-700 ring-red-200',
  scheduled: 'bg-violet-50 text-violet-700 ring-violet-200',
  completed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  cancelled: 'bg-red-50 text-red-700 ring-red-200',
  no_show: 'bg-amber-50 text-amber-800 ring-amber-200',
  parsed: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  partial: 'bg-amber-50 text-amber-800 ring-amber-200',
  empty: 'bg-red-50 text-red-700 ring-red-200',
  scanned: 'bg-amber-50 text-amber-800 ring-amber-200',
  failed: 'bg-red-50 text-red-700 ring-red-200',
}

export const EMPLOYMENT_TYPES = {
  full_time: 'Full-time', part_time: 'Part-time', contract: 'Contract', internship: 'Internship', remote: 'Remote',
}

export const RECOMMENDATIONS = { strong_hire: 'Strong hire', hire: 'Hire', hold: 'Hold', no_hire: 'No hire' }

export const humanize = (s) => (s ? String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase()) : '')

export function formatDate(value, withTime = false) {
  if (!value) return '—'
  const d = new Date(value.endsWith?.('Z') || value.includes?.('+') ? value : `${value}Z`)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleString(undefined, withTime
    ? { dateStyle: 'medium', timeStyle: 'short' }
    : { dateStyle: 'medium' })
}

/** Interview times are stored as naive local datetimes. */
export function formatLocalDateTime(value) {
  if (!value) return '—'
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export const formatYears = (y) => (y === null || y === undefined ? 'Unknown' : `${y} yr${y === 1 ? '' : 's'}`)

export function scoreTone(score) {
  if (score === null || score === undefined) return { bar: 'bg-slate-300', text: 'text-slate-500' }
  if (score >= 75) return { bar: 'bg-emerald-500', text: 'text-emerald-700' }
  if (score >= 50) return { bar: 'bg-brand-500', text: 'text-brand-700' }
  if (score >= 30) return { bar: 'bg-amber-500', text: 'text-amber-700' }
  return { bar: 'bg-red-400', text: 'text-red-700' }
}

export const formatBytes = (n) => (n < 1024 * 1024 ? `${(n / 1024).toFixed(0)} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`)
