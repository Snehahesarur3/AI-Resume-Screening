import { BarChart3 } from 'lucide-react'
import { dashboardApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { Card, EmptyState, ErrorAlert, PageHeader, PageLoader, StatCard, Table } from '../components/ui'
import { FunnelBars, HorizontalBarChart, SimpleBarChart, StackedBarChart, TimelineChart } from '../components/charts'
import { APPLICATION_STATUSES } from '../utils/format'

export default function Analytics() {
  const { data, loading, error, reload } = useApi(() => Promise.all([dashboardApi.analytics(), dashboardApi.summary()]), [])
  if (loading && !data) return <PageLoader />
  if (error) return <ErrorAlert message={error} onRetry={reload} />
  const [a, s] = data

  const statusSeries = APPLICATION_STATUSES.filter((st) => a.jobs.some((j) => j.status_breakdown[st]))
  const stacked = a.jobs.filter((j) => j.applications > 0).slice(0, 10)
    .map((j) => ({ title: j.title, ...Object.fromEntries(statusSeries.map((st) => [st, j.status_breakdown[st] || 0])) }))

  return (
    <>
      <PageHeader title="Recruitment analytics" subtitle="Pipeline health, score distribution and skill-gap insights." />
      <div className="grid gap-3 sm:gap-4 grid-cols-2 xl:grid-cols-4">
        <StatCard label="Applications" value={s.total_applications} icon={BarChart3} />
        <StatCard label="Shortlist rate" value={`${s.shortlist_rate}%`} hint="Shortlisted, interviewing or selected" tone="violet" />
        <StatCard label="Selection rate" value={`${s.selection_rate}%`} tone="green" />
        <StatCard label="Resumes screened" value={s.resumes_screened} tone="slate" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card title="Applications – last 30 days">
          {a.applications_timeline.some((d) => d.count) ? <TimelineChart data={a.applications_timeline} xKey="date" yKey="count" name="Applications" />
            : <EmptyState title="No applications in the last 30 days" />}
        </Card>
        <Card title="AI match score distribution">
          {a.score_distribution.some((d) => d.count) ? <SimpleBarChart data={a.score_distribution} xKey="range" yKey="count" name="Applications" />
            : <EmptyState title="No scored applications yet" />}
        </Card>
        <Card title="Job-wise candidate distribution by status" className="lg:col-span-2">
          {stacked.length ? <StackedBarChart data={stacked} xKey="title" series={statusSeries} height={320} />
            : <EmptyState title="No applications yet" />}
        </Card>
        <Card title="Most common candidate skills">
          {a.top_skills.length ? <HorizontalBarChart data={a.top_skills} labelKey="skill" valueKey="count" name="Candidates" />
            : <EmptyState title="No skills extracted yet" />}
        </Card>
        <Card title="Most frequently missing required skills">
          {a.common_missing_skills.length ? <HorizontalBarChart data={a.common_missing_skills} labelKey="skill" valueKey="count" name="Applicants missing it" color="var(--series-2)" />
            : <EmptyState title="No skill gaps recorded" />}
        </Card>
        <Card title="Hiring funnel"><FunnelBars data={a.funnel} /></Card>
        <Card title="Jobs overview" bodyClass="p-0">
          <Table>
            <thead><tr><th className="table-th">Job</th><th className="table-th text-right">Applications</th><th className="table-th text-right">Avg score</th></tr></thead>
            <tbody>{a.jobs.map((j) => (
              <tr key={j.job_id}><td className="table-td">{j.title}</td><td className="table-td text-right tabular-nums">{j.applications}</td>
                <td className="table-td text-right tabular-nums">{j.avg_score != null ? `${j.avg_score}%` : '—'}</td></tr>
            ))}</tbody>
          </Table>
        </Card>
      </div>
    </>
  )
}
