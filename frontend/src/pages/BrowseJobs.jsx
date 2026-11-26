import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Briefcase, CheckCircle2, MapPin, Search, Users } from 'lucide-react'
import { applicationsApi, errorMessage, jobsApi } from '../services/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { useToast } from '../context/ToastContext'
import { EmptyState, ErrorAlert, Field, Modal, PageHeader, PageLoader, Pagination, SkillChip, Spinner } from '../components/ui'
import { EMPLOYMENT_TYPES, formatDate } from '../utils/format'

export default function BrowseJobs() {
  const [params, setParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(q)
  const toast = useToast()
  const jobs = useApi(() => jobsApi.list({ q: debounced, page, page_size: 12 }), [debounced, page])
  const myApps = useApi(() => applicationsApi.list({ page_size: 100 }), [])
  const appliedIds = new Set((myApps.data?.items || []).map((a) => a.job_id))
  const viewId = params.get('view')
  const selected = useApi(() => jobsApi.get(viewId), [viewId], { enabled: Boolean(viewId) })
  const [cover, setCover] = useState('')
  const [busy, setBusy] = useState(false)
  const [applyError, setApplyError] = useState('')

  const close = () => { setParams({}); setCover(''); setApplyError('') }

  const apply = async () => {
    setBusy(true)
    setApplyError('')
    try {
      await applicationsApi.create({ job_id: Number(viewId), cover_note: cover || null })
      toast.success('Application submitted')
      myApps.reload()
      close()
    } catch (e) {
      setApplyError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHeader title="Browse jobs" subtitle="Open positions you can apply to with your uploaded resume." />
      <div className="relative mb-5 max-w-lg">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
        <input className="input pl-9" placeholder="Search jobs by title, location or keyword" value={q}
          onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search jobs" />
      </div>
      <ErrorAlert message={jobs.error} onRetry={jobs.reload} />
      {jobs.loading && !jobs.data ? <PageLoader /> : jobs.data?.items?.length ? (
        <>
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {jobs.data.items.map((j) => (
              <article key={j.id} className="card p-5 flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{j.title}</h3>
                  {appliedIds.has(j.id) && <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700"><CheckCircle2 className="h-3.5 w-3.5" />Applied</span>}
                </div>
                <p className="mt-1 text-xs text-slate-500 flex items-center gap-1.5">
                  <MapPin className="h-3 w-3" />{j.location || 'Not specified'} · {EMPLOYMENT_TYPES[j.employment_type]}
                </p>
                <p className="mt-3 text-sm text-slate-600 line-clamp-3">{j.description}</p>
                <div className="mt-3 flex flex-wrap gap-1">{j.required_skills.slice(0, 5).map((s) => <SkillChip key={s} name={s} />)}</div>
                <div className="mt-auto pt-4 flex items-center justify-between">
                  <span className="text-xs text-slate-500">{j.min_experience}{j.max_experience != null ? `–${j.max_experience}` : '+'} yrs · {formatDate(j.created_at)}</span>
                  <button className="btn-primary btn-sm" onClick={() => setParams({ view: j.id })}>View & apply</button>
                </div>
              </article>
            ))}
          </div>
          <div className="mt-4 card"><Pagination page={jobs.data.page} pages={jobs.data.pages} total={jobs.data.total} onChange={setPage} /></div>
        </>
      ) : <EmptyState icon={Briefcase} title="No open jobs match your search" />}

      <Modal open={Boolean(viewId)} onClose={close} title={selected.data?.title || 'Job'} size="lg"
        footer={selected.data && (appliedIds.has(selected.data.id)
          ? <Link to="/applications" className="btn-secondary">View my application</Link>
          : <><button className="btn-secondary" onClick={close}>Cancel</button>
            <button className="btn-primary" onClick={apply} disabled={busy}>{busy && <Spinner className="h-4 w-4 text-white" />}Apply now</button></>)}>
        {selected.loading ? <PageLoader /> : selected.error ? <ErrorAlert message={selected.error} /> : selected.data && (
          <div className="space-y-4 text-sm">
            <div className="flex flex-wrap gap-4 text-slate-600">
              <span className="flex items-center gap-1"><MapPin className="h-4 w-4" />{selected.data.location || 'Not specified'}</span>
              <span className="flex items-center gap-1"><Briefcase className="h-4 w-4" />{EMPLOYMENT_TYPES[selected.data.employment_type]}</span>
              <span className="flex items-center gap-1"><Users className="h-4 w-4" />{selected.data.vacancies} opening(s)</span>
            </div>
            <p className="whitespace-pre-line text-slate-700">{selected.data.description}</p>
            <div><p className="font-medium mb-1.5">Required skills</p><div className="flex flex-wrap gap-1">{selected.data.required_skills.map((s) => <SkillChip key={s} name={s} variant="brand" />)}</div></div>
            {selected.data.preferred_skills.length > 0 && <div><p className="font-medium mb-1.5">Preferred skills</p><div className="flex flex-wrap gap-1">{selected.data.preferred_skills.map((s) => <SkillChip key={s} name={s} />)}</div></div>}
            <p><span className="font-medium">Experience:</span> {selected.data.min_experience}{selected.data.max_experience != null ? `–${selected.data.max_experience}` : '+'} years
              {selected.data.required_education && <> · <span className="font-medium">Education:</span> {selected.data.required_education}</>}</p>
            {!appliedIds.has(selected.data.id) && (
              <>
                <Field label="Cover note (optional)"><textarea rows={3} maxLength={3000} className="input" value={cover} onChange={(e) => setCover(e.target.value)} /></Field>
                <p className="text-xs text-slate-500">Your active resume will be submitted. <Link to="/my/resume" className="text-brand-600 hover:underline">Check your profile</Link> first.</p>
              </>
            )}
            <ErrorAlert message={applyError} />
          </div>
        )}
      </Modal>
    </>
  )
}
