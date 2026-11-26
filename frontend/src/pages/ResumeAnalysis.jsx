import { Link, useNavigate, useParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeft, Briefcase, RefreshCw, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { analysisApi, errorMessage, jobsApi, resumesApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import ScoreBreakdown from '../components/ScoreBreakdown'
import { Card, ErrorAlert, PageHeader, PageLoader, ScoreRing, SkillChip, Spinner } from '../components/ui'
import { formatDate, formatYears } from '../utils/format'

export default function ResumeAnalysis() {
  const { resumeId, jobId } = useParams()
  const { isRecruiter } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const analysis = useApi(() => analysisApi.get(resumeId, jobId), [resumeId, jobId])
  const job = useApi(() => jobsApi.get(jobId), [jobId])
  const resume = useApi(() => resumesApi.get(resumeId), [resumeId])
  const [busy, setBusy] = useState(false)

  const rerun = async () => {
    setBusy(true)
    try {
      analysis.setData(await analysisApi.run(resumeId, jobId))
      toast.success('Analysis re-run')
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  if (analysis.loading && !analysis.data) return <PageLoader label="Running AI analysis…" />
  if (analysis.error) return <ErrorAlert message={analysis.error} onRetry={analysis.reload} />
  const a = analysis.data
  const req = a.skill_matches.filter((m) => m.skill_type === 'required')
  const pref = a.skill_matches.filter((m) => m.skill_type === 'preferred')

  return (
    <>
      <PageHeader title="Resume analysis" subtitle={job.data ? `Against “${job.data.title}”` : ''}
        back={<button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"><ArrowLeft className="h-4 w-4" />Back</button>}
        actions={isRecruiter && <>
          {resume.data && <Link to={`/candidates/${resume.data.candidate_id}`} className="btn-secondary">Candidate profile</Link>}
          <Link to={`/jobs/${jobId}/rankings`} className="btn-secondary"><Briefcase className="h-4 w-4" />Rankings</Link>
          <button className="btn-primary" onClick={rerun} disabled={busy}>{busy ? <Spinner className="h-4 w-4 text-white" /> : <RefreshCw className="h-4 w-4" />}Re-run analysis</button>
        </>} />

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <div className="flex flex-col items-center text-center">
            <ScoreRing score={a.overall_score} size={140} />
            <p className="mt-3 text-sm text-slate-600">Overall match</p>
            <p className="text-xs text-slate-500 mt-1">Analysed {formatDate(a.updated_at, true)}</p>
            <p className="text-xs text-slate-500">Inferred experience: {formatYears(a.candidate_experience_years)}</p>
          </div>
          <div className="mt-6"><ScoreBreakdown analysis={a} /></div>
        </Card>

        <div className="lg:col-span-2 space-y-6">
          <Card title={`Required skills · ${req.filter((m) => m.matched).length}/${req.length} matched`}>
            <p className="text-xs font-medium text-slate-500 mb-2">Matched</p>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {req.filter((m) => m.matched).map((m) => <SkillChip key={m.skill_name} name={m.skill_name} variant="matched" />)}
              {!req.some((m) => m.matched) && <span className="text-sm text-slate-500">None</span>}
            </div>
            <p className="text-xs font-medium text-slate-500 mb-2">Missing</p>
            <div className="flex flex-wrap gap-1.5">
              {req.filter((m) => !m.matched).map((m) => <SkillChip key={m.skill_name} name={m.skill_name} variant="missing" />)}
              {!req.some((m) => !m.matched) && <span className="text-sm text-emerald-700">No missing required skills</span>}
            </div>
          </Card>
          {pref.length > 0 && (
            <Card title={`Preferred skills · ${pref.filter((m) => m.matched).length}/${pref.length} matched`}>
              <div className="flex flex-wrap gap-1.5">
                {pref.map((m) => <SkillChip key={m.skill_name} name={m.skill_name} variant={m.matched ? 'matched' : 'missing'} />)}
              </div>
            </Card>
          )}
          <Card title="Score explanation">
            <ul className="space-y-2 text-sm text-slate-700">
              {a.explanation.split('\n').map((line, i) => <li key={i} className="flex gap-2"><span className="text-brand-500">•</span>{line}</li>)}
            </ul>
            {a.missing_info?.length > 0 && (
              <div className="mt-4 rounded-lg bg-amber-50 border border-amber-200 p-3">
                <p className="flex items-center gap-2 text-sm font-medium text-amber-800"><AlertTriangle className="h-4 w-4" />Missing or uncertain information</p>
                <ul className="mt-1 list-disc pl-6 text-sm text-amber-800">{a.missing_info.map((m) => <li key={m}>{m}</li>)}</ul>
                <p className="mt-1 text-xs text-amber-700">Values are never guessed. Correct the candidate profile to update the score.</p>
              </div>
            )}
            <p className="mt-4 flex items-center gap-2 text-xs text-slate-500">
              <ShieldCheck className="h-4 w-4 text-emerald-600" />Protected characteristics (gender, age, religion, ethnicity, disability, marital status, nationality) are excluded from scoring.
            </p>
          </Card>
        </div>
      </div>
    </>
  )
}
