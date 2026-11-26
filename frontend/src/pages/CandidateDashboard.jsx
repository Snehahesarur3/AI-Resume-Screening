import { Link } from 'react-router-dom'
import { Briefcase, CalendarClock, ClipboardList, FileText, Upload } from 'lucide-react'
import { applicationsApi, candidatesApi, interviewsApi, jobsApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { Card, EmptyState, ErrorAlert, PageHeader, PageLoader, ScoreBar, SkillChip, StatCard, StatusBadge } from '../components/ui'
import { formatDate, formatLocalDateTime, formatYears } from '../utils/format'

export default function CandidateDashboard() {
  const { user } = useAuth()
  const profile = useApi(() => candidatesApi.me(), [])
  const apps = useApi(() => applicationsApi.list({ page_size: 5 }), [])
  const jobs = useApi(() => jobsApi.list({ page_size: 4 }), [])
  const interviews = useApi(() => interviewsApi.list({ upcoming: true }), [])

  if (profile.loading && !profile.data) return <PageLoader />
  if (profile.error) return <ErrorAlert message={profile.error} onRetry={profile.reload} />
  const p = profile.data
  const activeResume = p.resumes?.find((r) => r.is_active)

  return (
    <>
      <PageHeader title={`Hi, ${user.full_name.split(' ')[0]}`} subtitle="Track your applications and keep your profile up to date." />
      {!activeResume && (
        <div className="card p-5 mb-6 flex flex-col sm:flex-row sm:items-center gap-4 border-brand-200 bg-brand-50">
          <Upload className="h-8 w-8 text-brand-600" />
          <div className="flex-1">
            <p className="font-semibold text-slate-900">Upload your resume to get started</p>
            <p className="text-sm text-slate-600">We extract your skills and experience so you can apply to jobs in one click.</p>
          </div>
          <Link to="/my/resume" className="btn-primary">Upload resume</Link>
        </div>
      )}
      <div className="grid gap-3 sm:gap-4 grid-cols-2 sm:grid-cols-3">
        <StatCard label="Applications" value={apps.data?.total ?? '—'} icon={ClipboardList} />
        <StatCard label="Upcoming interviews" value={interviews.data?.length ?? '—'} icon={CalendarClock} tone="violet" />
        <StatCard label="Experience (from resume)" value={formatYears(p.total_experience_years)} icon={FileText} tone="green" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="My applications" bodyClass="p-0"
          actions={<Link to="/applications" className="text-xs font-medium text-brand-600 hover:underline">View all</Link>}>
          {apps.data?.items?.length ? (
            <ul className="divide-y divide-slate-100">
              {apps.data.items.map((a) => (
                <li key={a.id} className="px-5 py-3.5 flex items-center gap-4">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{a.job_title}</p>
                    <p className="text-xs text-slate-500">Applied {formatDate(a.applied_at)}</p>
                  </div>
                  <StatusBadge status={a.status} />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No applications yet" action={<Link to="/jobs" className="btn-primary btn-sm">Browse jobs</Link>} />}
        </Card>

        <Card title="Upcoming interviews" bodyClass="p-0">
          {interviews.data?.length ? (
            <ul className="divide-y divide-slate-100">
              {interviews.data.map((i) => (
                <li key={i.id} className="px-5 py-3.5">
                  <p className="text-sm font-medium text-slate-900">{i.job_title} · {i.round_name || 'Interview'}</p>
                  <p className="text-xs text-slate-500">{formatLocalDateTime(i.scheduled_at)} · {i.mode} {i.location_or_link ? `· ${i.location_or_link}` : ''}</p>
                </li>
              ))}
            </ul>
          ) : <EmptyState icon={CalendarClock} title="No upcoming interviews" />}
        </Card>

        <Card title="Skills extracted from your resume">
          {p.skills?.length
            ? <div className="flex flex-wrap gap-1.5">{p.skills.map((s) => <SkillChip key={s.skill_name} name={s.skill_name} />)}</div>
            : <p className="text-sm text-slate-500">No skills yet. <Link className="text-brand-600 hover:underline" to="/my/resume">Upload or edit your profile</Link>.</p>}
        </Card>

        <Card title="Latest openings" bodyClass="p-0"
          actions={<Link to="/jobs" className="text-xs font-medium text-brand-600 hover:underline">All jobs</Link>}>
          {jobs.data?.items?.length ? (
            <ul className="divide-y divide-slate-100">
              {jobs.data.items.map((j) => (
                <li key={j.id} className="px-5 py-3.5 flex items-center gap-3">
                  <Briefcase className="h-4 w-4 text-slate-400" />
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-slate-900 truncate">{j.title}</p>
                    <p className="text-xs text-slate-500">{j.location || 'Location not specified'}</p>
                  </div>
                  <Link to={`/jobs?view=${j.id}`} className="btn-secondary btn-sm">View</Link>
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No open jobs right now" />}
        </Card>
      </div>
      {apps.data?.items?.some((a) => a.overall_score != null) && (
        <Card title="Your match scores" className="mt-6">
          <div className="space-y-3">
            {apps.data.items.filter((a) => a.overall_score != null).map((a) => (
              <div key={a.id}>
                <div className="flex justify-between text-sm"><span>{a.job_title}</span>
                  <Link to={`/analysis/${a.resume_id}/${a.job_id}`} className="text-xs text-brand-600 hover:underline">See breakdown</Link></div>
                <ScoreBar score={a.overall_score} size="sm" />
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Scores help recruiters prioritise review; they are not hiring decisions.</p>
        </Card>
      )}
    </>
  )
}
