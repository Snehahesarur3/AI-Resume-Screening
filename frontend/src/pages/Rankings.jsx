import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Columns3, Filter, Star, Trophy, Upload } from 'lucide-react'
import { applicationsApi, errorMessage, jobsApi } from '../services/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { useToast } from '../context/ToastContext'
import { Card, EmptyState, ErrorAlert, PageHeader, PageLoader, ScoreBar, SkillChip, StatusBadge, Table } from '../components/ui'
import { APPLICATION_STATUSES, formatYears } from '../utils/format'

export default function Rankings() {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [filters, setFilters] = useState({ min_experience: '', max_experience: '', skill: '', location: '', status: '', min_score: '' })
  const debounced = useDebounce(filters)
  const [selected, setSelected] = useState([])
  const job = useApi(() => jobsApi.get(id), [id])
  const ranks = useApi(() => jobsApi.rankings(id, {
    ...debounced, skill: debounced.skill ? debounced.skill.split(',').map((s) => s.trim()) : undefined,
  }), [id, debounced])

  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value })

  const changeStatus = async (row, status) => {
    try {
      await applicationsApi.updateStatus(row.application_id, { status })
      toast.success(`${row.candidate_name || 'Candidate'} → ${status}`)
      ranks.reload()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const toggle = (rid) => setSelected((s) => (s.includes(rid) ? s.filter((x) => x !== rid) : s.length >= 4 ? s : [...s, rid]))

  return (
    <>
      <PageHeader title={job.data ? job.data.title : 'Candidate ranking'}
        subtitle="Applicants ranked by AI match score. Scores support review — you make the decisions."
        back={<Link to="/jobs" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"><ArrowLeft className="h-4 w-4" />Jobs</Link>}
        actions={<>
          <Link to={`/resumes/upload?job=${id}`} className="btn-secondary"><Upload className="h-4 w-4" />Add resumes</Link>
          <button className="btn-primary" disabled={selected.length < 2}
            onClick={() => navigate(`/compare?job=${id}&resumes=${selected.join(',')}`)}>
            <Columns3 className="h-4 w-4" />Compare ({selected.length})
          </button>
        </>} />

      <Card className="mb-4" bodyClass="p-4">
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700 mb-3"><Filter className="h-4 w-4" />Filters</div>
        <div className="grid gap-3 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          <input className="input" type="number" min={0} placeholder="Min exp (yrs)" value={filters.min_experience} onChange={set('min_experience')} aria-label="Minimum experience" />
          <input className="input" type="number" min={0} placeholder="Max exp (yrs)" value={filters.max_experience} onChange={set('max_experience')} aria-label="Maximum experience" />
          <input className="input" placeholder="Skills (comma sep.)" value={filters.skill} onChange={set('skill')} aria-label="Skills" />
          <input className="input" placeholder="Location" value={filters.location} onChange={set('location')} aria-label="Location" />
          <select className="input" value={filters.status} onChange={set('status')} aria-label="Status">
            <option value="">Any status</option>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
          <input className="input" type="number" min={0} max={100} placeholder="Min score %" value={filters.min_score} onChange={set('min_score')} aria-label="Minimum score" />
        </div>
      </Card>

      <ErrorAlert message={ranks.error} onRetry={ranks.reload} />
      <div className="card">
        {ranks.loading && !ranks.data ? <PageLoader label="Scoring applicants…" /> : ranks.data?.length ? (
          <Table>
            <thead><tr>
              <th className="table-th w-10"><span className="sr-only">Select</span></th>
              <th className="table-th">#</th><th className="table-th">Candidate</th><th className="table-th">Skills match</th>
              <th className="table-th">Experience</th><th className="table-th">Overall</th><th className="table-th">Missing skills</th>
              <th className="table-th">Status</th><th className="table-th text-right">Actions</th>
            </tr></thead>
            <tbody>
              {ranks.data.map((r) => (
                <tr key={r.application_id} className={`hover:bg-slate-50 ${selected.includes(r.resume_id) ? 'bg-brand-50/50' : ''}`}>
                  <td className="table-td"><input type="checkbox" className="rounded border-slate-300" checked={selected.includes(r.resume_id)}
                    onChange={() => toggle(r.resume_id)} aria-label={`Select ${r.candidate_name} for comparison`} /></td>
                  <td className="table-td font-semibold tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      {r.rank}
                      {r.rank <= 3 && <Trophy className={`h-3.5 w-3.5 ${['text-amber-500', 'text-slate-400', 'text-orange-800'][r.rank - 1]}`} aria-label={`Rank ${r.rank}`} />}
                    </span>
                  </td>
                  <td className="table-td">
                    <Link to={`/candidates/${r.candidate_id}`} className="font-medium text-slate-900 hover:text-brand-600">{r.candidate_name || 'Unnamed candidate'}</Link>
                    <p className="text-xs text-slate-500">{r.location || 'Location unknown'}</p>
                  </td>
                  <td className="table-td"><ScoreBar score={r.required_skill_score} size="sm" /></td>
                  <td className="table-td whitespace-nowrap">{formatYears(r.experience_years)}</td>
                  <td className="table-td"><ScoreBar score={r.overall_score} /></td>
                  <td className="table-td max-w-[220px]">
                    <div className="flex flex-wrap gap-1">
                      {r.missing_skills.slice(0, 3).map((s) => <SkillChip key={s} name={s} variant="missing" />)}
                      {r.missing_skills.length > 3 && <span className="text-xs text-slate-500">+{r.missing_skills.length - 3}</span>}
                      {!r.missing_skills.length && <span className="text-xs text-emerald-700">None</span>}
                    </div>
                  </td>
                  <td className="table-td">
                    <select className="input py-1 text-xs w-40" value={r.status} onChange={(e) => changeStatus(r, e.target.value)} aria-label="Application status">
                      {APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="table-td">
                    <div className="flex justify-end gap-1">
                      {r.status !== 'Shortlisted' && <button className="btn-ghost btn-sm" title="Shortlist" onClick={() => changeStatus(r, 'Shortlisted')}><Star className="h-4 w-4" /></button>}
                      <Link to={`/analysis/${r.resume_id}/${id}`} className="btn-secondary btn-sm">Details</Link>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState icon={Trophy} title="No ranked applicants" description="Upload resumes for this job or loosen the filters."
            action={<Link to={`/resumes/upload?job=${id}`} className="btn-primary btn-sm"><Upload className="h-4 w-4" />Upload resumes</Link>} />}
      </div>
      {selected.length > 0 && <p className="mt-2 text-xs text-slate-500">Select 2–4 candidates to compare side by side.</p>}
    </>
  )
}
