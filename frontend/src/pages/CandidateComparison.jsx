import { Link, useSearchParams } from 'react-router-dom'
import { ArrowLeft, Columns3 } from 'lucide-react'
import { analysisApi, candidatesApi, jobsApi, resumesApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { EmptyState, ErrorAlert, PageHeader, PageLoader, ScoreBar, ScoreRing, SkillChip } from '../components/ui'
import { formatYears } from '../utils/format'

const ROWS = [
  ['Required skills', 'required_skill_score'], ['Semantic similarity', 'semantic_score'], ['Experience', 'experience_score'],
  ['Education', 'education_score'], ['Preferred skills', 'preferred_skill_score'], ['TF-IDF baseline', 'tfidf_score'],
]

async function loadOne(resumeId, jobId) {
  const [analysis, resume] = await Promise.all([analysisApi.get(resumeId, jobId), resumesApi.get(resumeId)])
  const candidate = await candidatesApi.get(resume.candidate_id)
  return { analysis, candidate, resumeId }
}

export default function CandidateComparison() {
  const [params] = useSearchParams()
  const jobId = params.get('job')
  const ids = (params.get('resumes') || '').split(',').filter(Boolean).slice(0, 4)
  const job = useApi(() => jobsApi.get(jobId), [jobId], { enabled: Boolean(jobId) })
  const data = useApi(() => Promise.all(ids.map((r) => loadOne(r, jobId))), [jobId, ids.join(',')], { enabled: Boolean(jobId && ids.length) })

  if (!jobId || ids.length < 2) {
    return <EmptyState icon={Columns3} title="Select candidates to compare"
      description="Open a job's ranking, tick 2–4 candidates and click Compare." action={<Link to="/jobs" className="btn-primary btn-sm">Go to jobs</Link>} />
  }
  if (data.loading && !data.data) return <PageLoader label="Loading comparison…" />
  if (data.error) return <ErrorAlert message={data.error} onRetry={data.reload} />
  const cols = [...data.data].sort((a, b) => b.analysis.overall_score - a.analysis.overall_score)
  const best = (key) => Math.max(...cols.map((c) => c.analysis[key]))

  return (
    <>
      <PageHeader title="Candidate comparison" subtitle={job.data ? `For “${job.data.title}”` : ''}
        back={<Link to={`/jobs/${jobId}/rankings`} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"><ArrowLeft className="h-4 w-4" />Rankings</Link>} />
      <div className="card overflow-x-auto">
        <table className="min-w-full">
          <thead>
            <tr>
              <th className="table-th w-44">Criteria</th>
              {cols.map((c) => (
                <th key={c.resumeId} className="table-th normal-case tracking-normal text-center">
                  <div className="flex flex-col items-center gap-2 py-2">
                    <ScoreRing score={c.analysis.overall_score} size={88} />
                    <Link to={`/candidates/${c.candidate.id}`} className="text-sm font-semibold text-slate-900 hover:text-brand-600">{c.candidate.full_name || 'Unnamed'}</Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([label, key]) => (
              <tr key={key}>
                <td className="table-td font-medium">{label}</td>
                {cols.map((c) => (
                  <td key={c.resumeId} className={`table-td ${c.analysis[key] === best(key) && cols.length > 1 ? 'bg-emerald-50/50' : ''}`}>
                    <ScoreBar score={c.analysis[key]} size="sm" />
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <td className="table-td font-medium">Experience</td>
              {cols.map((c) => <td key={c.resumeId} className="table-td text-center">{formatYears(c.candidate.total_experience_years)}</td>)}
            </tr>
            <tr>
              <td className="table-td font-medium">Education</td>
              {cols.map((c) => <td key={c.resumeId} className="table-td text-xs">{c.candidate.education?.map((e) => e.degree).join('; ') || 'Not found'}</td>)}
            </tr>
            <tr>
              <td className="table-td font-medium">Location</td>
              {cols.map((c) => <td key={c.resumeId} className="table-td text-center">{c.candidate.location || '—'}</td>)}
            </tr>
            <tr>
              <td className="table-td font-medium align-top">Matched skills</td>
              {cols.map((c) => <td key={c.resumeId} className="table-td align-top"><div className="flex flex-wrap gap-1">
                {c.analysis.skill_matches.filter((m) => m.matched).map((m) => <SkillChip key={m.skill_type + m.skill_name} name={m.skill_name} variant="matched" />)}
              </div></td>)}
            </tr>
            <tr>
              <td className="table-td font-medium align-top">Missing skills</td>
              {cols.map((c) => <td key={c.resumeId} className="table-td align-top"><div className="flex flex-wrap gap-1">
                {c.analysis.skill_matches.filter((m) => !m.matched && m.skill_type === 'required').map((m) => <SkillChip key={m.skill_name} name={m.skill_name} variant="missing" />)}
              </div></td>)}
            </tr>
            <tr>
              <td className="table-td" />
              {cols.map((c) => <td key={c.resumeId} className="table-td text-center"><Link to={`/analysis/${c.resumeId}/${jobId}`} className="btn-secondary btn-sm">Full analysis</Link></td>)}
            </tr>
          </tbody>
        </table>
      </div>
    </>
  )
}
