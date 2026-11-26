import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Briefcase, MapPin, Pencil, Plus, Search, Trash2, Trophy, Upload } from 'lucide-react'
import { errorMessage, jobsApi } from '../services/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { useToast } from '../context/ToastContext'
import { ConfirmDialog, EmptyState, ErrorAlert, PageHeader, PageLoader, Pagination, SkillChip, StatusBadge, Table } from '../components/ui'
import { EMPLOYMENT_TYPES, formatDate } from '../utils/format'

export default function JobManagement() {
  const [q, setQ] = useState('')
  const [status, setStatus] = useState('')
  const [mine, setMine] = useState(false)
  const [page, setPage] = useState(1)
  const [toDelete, setToDelete] = useState(null)
  const debounced = useDebounce(q)
  const toast = useToast()
  const navigate = useNavigate()
  const { data, loading, error, reload } = useApi(
    () => jobsApi.list({ q: debounced, status, mine: mine || undefined, page, page_size: 10 }), [debounced, status, mine, page])

  const remove = async () => {
    try {
      await jobsApi.remove(toDelete.id)
      toast.success(`Deleted "${toDelete.title}"`)
      setToDelete(null)
      reload()
    } catch (e) {
      toast.error(errorMessage(e))
      setToDelete(null)
    }
  }

  return (
    <>
      <PageHeader title="Job openings" subtitle="Create, publish and manage job descriptions."
        actions={<Link to="/jobs/new" className="btn-primary"><Plus className="h-4 w-4" />Create job</Link>} />
      <div className="card">
        <div className="flex flex-col sm:flex-row gap-3 p-4 border-b border-slate-100">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Search title, location, description…" value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1) }} aria-label="Search jobs" />
          </div>
          <select className="input sm:w-40" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1) }} aria-label="Filter by status">
            <option value="">All statuses</option><option value="open">Open</option><option value="draft">Draft</option><option value="closed">Closed</option>
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600 whitespace-nowrap">
            <input type="checkbox" checked={mine} onChange={(e) => { setMine(e.target.checked); setPage(1) }} className="rounded border-slate-300" /> My jobs only
          </label>
        </div>
        {error && <div className="p-4"><ErrorAlert message={error} onRetry={reload} /></div>}
        {loading && !data ? <PageLoader /> : data?.items?.length ? (
          <>
            <Table>
              <thead><tr>
                <th className="table-th">Job</th><th className="table-th">Required skills</th><th className="table-th">Experience</th>
                <th className="table-th">Applicants</th><th className="table-th">Status</th><th className="table-th text-right">Actions</th>
              </tr></thead>
              <tbody>
                {data.items.map((j) => (
                  <tr key={j.id} className="hover:bg-slate-50">
                    <td className="table-td">
                      <p className="font-medium text-slate-900">{j.title}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                        <MapPin className="h-3 w-3" />{j.location || '—'} · {EMPLOYMENT_TYPES[j.employment_type]} · {j.vacancies} opening{j.vacancies > 1 ? 's' : ''} · {formatDate(j.created_at)}
                      </p>
                    </td>
                    <td className="table-td max-w-xs">
                      <div className="flex flex-wrap gap-1">
                        {j.required_skills.slice(0, 4).map((s) => <SkillChip key={s} name={s} />)}
                        {j.required_skills.length > 4 && <span className="text-xs text-slate-500">+{j.required_skills.length - 4}</span>}
                      </div>
                    </td>
                    <td className="table-td whitespace-nowrap">{j.min_experience}{j.max_experience != null ? `–${j.max_experience}` : '+'} yrs</td>
                    <td className="table-td tabular-nums">{j.application_count}</td>
                    <td className="table-td"><StatusBadge status={j.status} /></td>
                    <td className="table-td">
                      <div className="flex justify-end gap-1">
                        <button className="btn-ghost btn-sm" title="Rankings" onClick={() => navigate(`/jobs/${j.id}/rankings`)}><Trophy className="h-4 w-4" /><span className="hidden xl:inline">Rankings</span></button>
                        <button className="btn-ghost btn-sm" title="Upload resumes for this job" onClick={() => navigate(`/resumes/upload?job=${j.id}`)}><Upload className="h-4 w-4" /></button>
                        <button className="btn-ghost btn-sm" title="Edit" onClick={() => navigate(`/jobs/${j.id}/edit`)}><Pencil className="h-4 w-4" /></button>
                        <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" title="Delete" onClick={() => setToDelete(j)}><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} />
          </>
        ) : <EmptyState icon={Briefcase} title="No jobs found" description="Create your first job opening to start screening."
            action={<Link to="/jobs/new" className="btn-primary btn-sm"><Plus className="h-4 w-4" />Create job</Link>} />}
      </div>
      <ConfirmDialog open={!!toDelete} title="Delete job?" confirmLabel="Delete job"
        message={`"${toDelete?.title}" and all of its applications and analyses will be permanently deleted.`}
        onConfirm={remove} onCancel={() => setToDelete(null)} />
    </>
  )
}
