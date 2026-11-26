import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Search, Upload, Users } from 'lucide-react'
import { candidatesApi, jobsApi } from '../services/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { EmptyState, ErrorAlert, PageHeader, PageLoader, Pagination, ScoreBar, SkillChip, Table } from '../components/ui'
import { formatDate, formatYears } from '../utils/format'

export default function CandidatesList() {
  const [filters, setFilters] = useState({ q: '', skill: '', location: '', min_experience: '', max_experience: '', job_id: '' })
  const [page, setPage] = useState(1)
  const debounced = useDebounce(filters)
  const jobs = useApi(() => jobsApi.list({ page_size: 100 }), [])
  const { data, loading, error, reload } = useApi(() => candidatesApi.list({
    ...debounced, skill: debounced.skill ? debounced.skill.split(',').map((s) => s.trim()) : undefined, page, page_size: 15,
  }), [debounced, page])
  const set = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1) }

  return (
    <>
      <PageHeader title="Candidates" subtitle="All candidate profiles in your talent pool."
        actions={<Link to="/resumes/upload" className="btn-primary"><Upload className="h-4 w-4" />Upload resumes</Link>} />
      <div className="card">
        <div className="grid gap-3 p-4 border-b border-slate-100 grid-cols-2 md:grid-cols-3 xl:grid-cols-6">
          <div className="relative col-span-2">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <input className="input pl-9" placeholder="Name, email or headline" value={filters.q} onChange={set('q')} aria-label="Search candidates" />
          </div>
          <input className="input" placeholder="Skills (comma sep.)" value={filters.skill} onChange={set('skill')} aria-label="Skills" />
          <input className="input" placeholder="Location" value={filters.location} onChange={set('location')} aria-label="Location" />
          <input className="input" type="number" min={0} placeholder="Min exp" value={filters.min_experience} onChange={set('min_experience')} aria-label="Min experience" />
          <select className="input" value={filters.job_id} onChange={set('job_id')} aria-label="Applied to job">
            <option value="">Any job</option>{jobs.data?.items?.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
          </select>
        </div>
        {error && <div className="p-4"><ErrorAlert message={error} onRetry={reload} /></div>}
        {loading && !data ? <PageLoader /> : data?.items?.length ? (
          <>
            <Table>
              <thead><tr>
                <th className="table-th">Candidate</th><th className="table-th">Skills</th><th className="table-th">Experience</th>
                <th className="table-th">Applications</th><th className="table-th">Best match</th><th className="table-th">Added</th>
              </tr></thead>
              <tbody>
                {data.items.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50">
                    <td className="table-td">
                      <Link to={`/candidates/${c.id}`} className="font-medium text-slate-900 hover:text-brand-600">{c.full_name || 'Unnamed candidate'}</Link>
                      <p className="text-xs text-slate-500">{c.email || 'No email'} · {c.location || 'Location unknown'}</p>
                    </td>
                    <td className="table-td max-w-xs"><div className="flex flex-wrap gap-1">
                      {c.skills.slice(0, 5).map((s) => <SkillChip key={s} name={s} />)}
                      {c.skills.length > 5 && <span className="text-xs text-slate-500">+{c.skills.length - 5}</span>}
                    </div></td>
                    <td className="table-td whitespace-nowrap">{formatYears(c.total_experience_years)}</td>
                    <td className="table-td tabular-nums">{c.applications}</td>
                    <td className="table-td"><ScoreBar score={c.best_score} size="sm" /></td>
                    <td className="table-td whitespace-nowrap">{formatDate(c.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} />
          </>
        ) : <EmptyState icon={Users} title="No candidates found" description="Upload resumes to build your talent pool." />}
      </div>
    </>
  )
}
