import { Link } from 'react-router-dom'
import { Briefcase, CalendarClock, ClipboardList, FileSearch, Gauge, Hourglass, Star, Upload, Users } from 'lucide-react'
import { dashboardApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { Card, EmptyState, ErrorAlert, PageHeader, PageLoader, ScoreBar, StatCard, StatusBadge, Table } from '../components/ui'
import { FunnelBars, SimpleBarChart } from '../components/charts'
import { formatDate } from '../utils/format'

export default function RecruiterDashboard() {
  const summary = useApi(() => dashboardApi.summary(), [])
  const analytics = useApi(() => dashboardApi.analytics(), [])

  if (summary.loading && !summary.data) return <PageLoader />
  if (summary.error) return <ErrorAlert message={summary.error} onRetry={summary.reload} />
  const s = summary.data
  const a = analytics.data

  return (
    <>
      <PageHeader title="Recruitment dashboard" subtitle="Overview of openings, applications and AI screening results."
        actions={<>
          <Link to="/resumes/upload" className="btn-secondary"><Upload className="h-4 w-4" />Upload resumes</Link>
          <Link to="/jobs/new" className="btn-primary"><Briefcase className="h-4 w-4" />New job</Link>
        </>} />

      <div className="grid gap-3 sm:gap-4 grid-cols-2 xl:grid-cols-4">
        <StatCard label="Job openings" value={s.total_jobs} hint={`${s.open_jobs} open`} icon={Briefcase} />
        <StatCard label="Applications" value={s.total_applications} hint={`${s.total_candidates} candidates`} icon={ClipboardList} tone="violet" />
        <StatCard label="Resumes screened" value={s.resumes_screened} hint={`${s.total_resumes} uploaded`} icon={FileSearch} tone="slate" />
        <StatCard label="Shortlisted" value={s.shortlisted} hint={`${s.shortlist_rate}% shortlist rate`} icon={Star} tone="green" />
        <StatCard label="Awaiting review" value={s.awaiting_review} hint="Applied or under review" icon={Hourglass} tone="amber" />
        <StatCard label="Upcoming interviews" value={s.interviews_scheduled} icon={CalendarClock} tone="violet" />
        <StatCard label="Selected" value={s.selected} hint={`${s.selection_rate}% selection rate`} icon={Users} tone="green" />
        <StatCard label="Average match" value={s.avg_match_score != null ? `${s.avg_match_score}%` : '—'} hint="Across all scored applications" icon={Gauge} tone="brand" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <Card title="Applications per job" className="lg:col-span-2">
          {a?.jobs?.length
            ? <SimpleBarChart data={a.jobs.slice(0, 10)} xKey="title" yKey="applications" name="Applications" />
            : <EmptyState title="No jobs yet" description="Create a job opening to start receiving applications." />}
        </Card>
        <Card title="Hiring funnel">
          {a?.funnel ? <FunnelBars data={a.funnel} /> : <PageLoader />}
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card title="Recent applications" className="lg:col-span-3" bodyClass=""
          actions={<Link to="/applications" className="text-xs font-medium text-brand-600 hover:underline">View all</Link>}>
          {s.recent_applications.length ? (
            <Table>
              <thead><tr><th className="table-th">Candidate</th><th className="table-th">Job</th><th className="table-th">Score</th><th className="table-th">Status</th><th className="table-th">Date</th></tr></thead>
              <tbody>
                {s.recent_applications.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="table-td"><Link className="font-medium text-slate-900 hover:text-brand-600" to={`/candidates/${r.candidate_id}`}>{r.candidate_name || 'Unnamed candidate'}</Link></td>
                    <td className="table-td">{r.job_title}</td>
                    <td className="table-td"><ScoreBar score={r.overall_score} size="sm" /></td>
                    <td className="table-td"><StatusBadge status={r.status} /></td>
                    <td className="table-td whitespace-nowrap">{formatDate(r.applied_at)}</td>
                  </tr>
                ))}
              </tbody>
            </Table>
          ) : <EmptyState title="No applications yet" description="Upload resumes against a job or wait for candidates to apply." />}
        </Card>
        <Card title="Top matching candidates" className="lg:col-span-2">
          {s.top_candidates.length ? (
            <ul className="space-y-4">
              {s.top_candidates.map((t) => (
                <li key={t.application_id}>
                  <div className="flex justify-between gap-2 text-sm">
                    <Link to={`/candidates/${t.candidate_id}`} className="font-medium text-slate-900 hover:text-brand-600 truncate">{t.candidate_name || 'Unnamed'}</Link>
                    <Link to={`/jobs/${t.job_id}/rankings`} className="text-xs text-slate-500 truncate hover:underline">{t.job_title}</Link>
                  </div>
                  <ScoreBar score={t.overall_score} size="sm" />
                </li>
              ))}
            </ul>
          ) : <EmptyState title="No scored candidates" />}
        </Card>
      </div>
    </>
  )
}
