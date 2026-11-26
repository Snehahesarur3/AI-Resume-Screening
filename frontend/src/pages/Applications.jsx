import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ClipboardList, MessageSquare, Search } from 'lucide-react'
import { applicationsApi, errorMessage, jobsApi } from '../services/api'
import { useApi, useDebounce } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import FeedbackModal from '../components/FeedbackModal'
import {
  ConfirmDialog, EmptyState, ErrorAlert, Field, Modal, PageHeader, PageLoader, Pagination, ScoreBar, SkillChip, Spinner, StatusBadge, Table,
} from '../components/ui'
import { APPLICATION_STATUSES, formatDate, formatYears } from '../utils/format'

export default function Applications() {
  const { isRecruiter } = useAuth()
  const toast = useToast()
  const [filters, setFilters] = useState({ q: '', job_id: '', status: '' })
  const [page, setPage] = useState(1)
  const debounced = useDebounce(filters)
  const jobs = useApi(() => jobsApi.list({ page_size: 100 }), [], { enabled: isRecruiter })
  const { data, loading, error, reload } = useApi(() => applicationsApi.list({ ...debounced, page, page_size: 15 }), [debounced, page])
  const [statusEdit, setStatusEdit] = useState(null)
  const [feedbackFor, setFeedbackFor] = useState(null)
  const [withdraw, setWithdraw] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => { setFilters({ ...filters, [k]: e.target.value }); setPage(1) }

  const saveStatus = async () => {
    setBusy(true)
    try {
      await applicationsApi.updateStatus(statusEdit.app.id, { status: statusEdit.status, note: statusEdit.note || null })
      toast.success(`Status updated to ${statusEdit.status}`)
      setStatusEdit(null)
      reload()
    } catch (e) {
      toast.error(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const doWithdraw = async () => {
    try {
      await applicationsApi.withdraw(withdraw.id)
      toast.success('Application withdrawn')
      setWithdraw(null)
      reload()
    } catch (e) {
      toast.error(errorMessage(e))
      setWithdraw(null)
    }
  }

  return (
    <>
      <PageHeader title={isRecruiter ? 'Application management' : 'My applications'}
        subtitle={isRecruiter ? 'Review applicants, update their status and record interview feedback.' : 'Track the status of jobs you have applied to.'} />
      <div className="card">
        <div className="grid gap-3 p-4 border-b border-slate-100 sm:grid-cols-3">
          {isRecruiter && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
              <input className="input pl-9" placeholder="Candidate name or email" value={filters.q} onChange={set('q')} aria-label="Search applications" />
            </div>
          )}
          {isRecruiter && (
            <select className="input" value={filters.job_id} onChange={set('job_id')} aria-label="Job">
              <option value="">All jobs</option>{jobs.data?.items?.map((j) => <option key={j.id} value={j.id}>{j.title}</option>)}
            </select>
          )}
          <select className="input" value={filters.status} onChange={set('status')} aria-label="Status">
            <option value="">All statuses</option>{APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </div>
        {error && <div className="p-4"><ErrorAlert message={error} onRetry={reload} /></div>}
        {loading && !data ? <PageLoader /> : data?.items?.length ? (
          <>
            <Table>
              <thead><tr>
                {isRecruiter && <th className="table-th">Candidate</th>}
                <th className="table-th">Position</th>
                {isRecruiter && <th className="table-th">Experience</th>}
                {isRecruiter && <th className="table-th">Skills</th>}
                <th className="table-th">AI match</th><th className="table-th">Applied</th><th className="table-th">Status</th>
                <th className="table-th text-right">Actions</th>
              </tr></thead>
              <tbody>
                {data.items.map((a) => (
                  <tr key={a.id} className="hover:bg-slate-50">
                    {isRecruiter && <td className="table-td">
                      <Link to={`/candidates/${a.candidate_id}`} className="font-medium text-slate-900 hover:text-brand-600">{a.candidate_name || 'Unnamed'}</Link>
                      <p className="text-xs text-slate-500">{a.candidate_email || '—'}</p>
                    </td>}
                    <td className="table-td">{a.job_title}<p className="text-xs text-slate-500 capitalize">via {a.source}</p></td>
                    {isRecruiter && <td className="table-td whitespace-nowrap">{formatYears(a.candidate_experience)}</td>}
                    {isRecruiter && <td className="table-td max-w-[200px]"><div className="flex flex-wrap gap-1">
                      {a.candidate_skills.slice(0, 3).map((s) => <SkillChip key={s} name={s} />)}
                      {a.candidate_skills.length > 3 && <span className="text-xs text-slate-500">+{a.candidate_skills.length - 3}</span>}
                    </div></td>}
                    <td className="table-td"><ScoreBar score={a.overall_score} size="sm" /></td>
                    <td className="table-td whitespace-nowrap">{formatDate(a.applied_at)}</td>
                    <td className="table-td">
                      <StatusBadge status={a.status} />
                      {a.status_note && <p className="text-xs text-slate-500 mt-1 max-w-[180px] truncate" title={a.status_note}>{a.status_note}</p>}
                    </td>
                    <td className="table-td">
                      <div className="flex justify-end gap-1">
                        {a.resume_id && <Link to={`/analysis/${a.resume_id}/${a.job_id}`} className="btn-ghost btn-sm">Analysis</Link>}
                        {isRecruiter ? <>
                          <button className="btn-secondary btn-sm" onClick={() => setStatusEdit({ app: a, status: a.status, note: a.status_note || '' })}>Update</button>
                          <button className="btn-ghost btn-sm" title="Feedback" onClick={() => setFeedbackFor(a)}><MessageSquare className="h-4 w-4" /></button>
                        </> : ['Applied', 'Under Review'].includes(a.status) && (
                          <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setWithdraw(a)}>Withdraw</button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </Table>
            <Pagination page={data.page} pages={data.pages} total={data.total} onChange={setPage} />
          </>
        ) : <EmptyState icon={ClipboardList} title="No applications found"
            action={!isRecruiter && <Link to="/jobs" className="btn-primary btn-sm">Browse jobs</Link>} />}
      </div>

      <Modal open={Boolean(statusEdit)} onClose={() => setStatusEdit(null)} title={`Update status · ${statusEdit?.app.candidate_name || ''}`} size="sm"
        footer={<><button className="btn-secondary" onClick={() => setStatusEdit(null)}>Cancel</button>
          <button className="btn-primary" onClick={saveStatus} disabled={busy}>{busy && <Spinner className="h-4 w-4 text-white" />}Save</button></>}>
        {statusEdit && <div className="space-y-4">
          <Field label="Status">
            <select className="input" value={statusEdit.status} onChange={(e) => setStatusEdit({ ...statusEdit, status: e.target.value })}>
              {APPLICATION_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Note (optional)"><textarea rows={3} maxLength={500} className="input" value={statusEdit.note}
            onChange={(e) => setStatusEdit({ ...statusEdit, note: e.target.value })} /></Field>
          {statusEdit.status === 'Rejected' && <p className="text-xs text-amber-700">Please make sure this decision is based on your own review, not on the AI score alone.</p>}
        </div>}
      </Modal>
      <FeedbackModal application={feedbackFor} onClose={() => setFeedbackFor(null)} />
      <ConfirmDialog open={Boolean(withdraw)} title="Withdraw application?" confirmLabel="Withdraw"
        message={`Your application for "${withdraw?.job_title}" will be removed.`} onConfirm={doWithdraw} onCancel={() => setWithdraw(null)} />
    </>
  )
}
