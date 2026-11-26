import { useState } from 'react'
import { Link } from 'react-router-dom'
import { CalendarClock, MessageSquare, Plus, Trash2 } from 'lucide-react'
import { applicationsApi, errorMessage, interviewsApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import FeedbackModal from '../components/FeedbackModal'
import { ConfirmDialog, EmptyState, ErrorAlert, Field, Modal, PageHeader, PageLoader, Spinner, StatusBadge, Table } from '../components/ui'
import { formatLocalDateTime, humanize } from '../utils/format'

const EMPTY = { application_id: '', scheduled_at: '', duration_minutes: 60, mode: 'online', location_or_link: '', interviewer: '', round_name: '' }

export default function Interviews() {
  const { isRecruiter } = useAuth()
  const toast = useToast()
  const [statusFilter, setStatusFilter] = useState('')
  const [upcoming, setUpcoming] = useState(false)
  const list = useApi(() => interviewsApi.list({ status: statusFilter, upcoming: upcoming || undefined }), [statusFilter, upcoming])
  const candidates = useApi(() => applicationsApi.list({ status: ['Shortlisted', 'Under Review', 'Interview Scheduled', 'Applied', 'On Hold'], page_size: 100 }),
    [], { enabled: isRecruiter })
  const [form, setForm] = useState(null)
  const [busy, setBusy] = useState(false)
  const [formError, setFormError] = useState('')
  const [feedbackFor, setFeedbackFor] = useState(null)
  const [toDelete, setToDelete] = useState(null)

  const save = async () => {
    setBusy(true)
    setFormError('')
    try {
      const body = { ...form, application_id: Number(form.application_id), duration_minutes: Number(form.duration_minutes) }
      for (const k of ['location_or_link', 'interviewer', 'round_name']) body[k] = body[k] || null
      if (form.id) {
        const { id, application_id, ...rest } = body
        await interviewsApi.update(id, rest)
      } else {
        await interviewsApi.create(body)
      }
      toast.success(form.id ? 'Interview updated' : 'Interview scheduled — application moved to "Interview Scheduled"')
      setForm(null)
      list.reload()
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const setStatus = async (iv, status) => {
    try {
      await interviewsApi.update(iv.id, { status })
      toast.success(`Interview marked ${humanize(status)}`)
      list.reload()
    } catch (e) {
      toast.error(errorMessage(e))
    }
  }

  const remove = async () => {
    try {
      await interviewsApi.remove(toDelete.id)
      toast.success('Interview deleted')
      setToDelete(null)
      list.reload()
    } catch (e) {
      toast.error(errorMessage(e))
      setToDelete(null)
    }
  }

  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  return (
    <>
      <PageHeader title={isRecruiter ? 'Interview management' : 'My interviews'}
        subtitle={isRecruiter ? 'Schedule interviews, track outcomes and record feedback.' : 'Interviews scheduled for your applications.'}
        actions={isRecruiter && <button className="btn-primary" onClick={() => { setForm(EMPTY); setFormError('') }}><Plus className="h-4 w-4" />Schedule interview</button>} />
      <div className="card">
        <div className="flex flex-wrap gap-3 p-4 border-b border-slate-100">
          <select className="input w-44" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Status">
            <option value="">All statuses</option>{['scheduled', 'completed', 'cancelled', 'no_show'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="rounded border-slate-300" checked={upcoming} onChange={(e) => setUpcoming(e.target.checked)} />Upcoming only
          </label>
        </div>
        {list.error && <div className="p-4"><ErrorAlert message={list.error} onRetry={list.reload} /></div>}
        {list.loading && !list.data ? <PageLoader /> : list.data?.length ? (
          <Table>
            <thead><tr>
              <th className="table-th">When</th>{isRecruiter && <th className="table-th">Candidate</th>}<th className="table-th">Position</th>
              <th className="table-th">Round</th><th className="table-th">Mode</th><th className="table-th">Status</th>
              {isRecruiter && <th className="table-th text-right">Actions</th>}
            </tr></thead>
            <tbody>
              {list.data.map((iv) => (
                <tr key={iv.id} className="hover:bg-slate-50">
                  <td className="table-td whitespace-nowrap">{formatLocalDateTime(iv.scheduled_at)}<p className="text-xs text-slate-500">{iv.duration_minutes} min</p></td>
                  {isRecruiter && <td className="table-td"><Link to={`/candidates/${iv.candidate_id}`} className="font-medium hover:text-brand-600">{iv.candidate_name || 'Unnamed'}</Link></td>}
                  <td className="table-td">{iv.job_title}</td>
                  <td className="table-td">{iv.round_name || '—'}<p className="text-xs text-slate-500">{iv.interviewer || ''}</p></td>
                  <td className="table-td capitalize">{iv.mode}<p className="text-xs text-slate-500 max-w-[180px] truncate">{iv.location_or_link || ''}</p></td>
                  <td className="table-td"><StatusBadge status={iv.status} /></td>
                  {isRecruiter && <td className="table-td">
                    <div className="flex justify-end gap-1">
                      <select className="input py-1 text-xs w-32" value={iv.status} onChange={(e) => setStatus(iv, e.target.value)} aria-label="Interview status">
                        {['scheduled', 'completed', 'cancelled', 'no_show'].map((s) => <option key={s} value={s}>{humanize(s)}</option>)}
                      </select>
                      <button className="btn-ghost btn-sm" title="Feedback" onClick={() => setFeedbackFor(iv)}><MessageSquare className="h-4 w-4" /></button>
                      <button className="btn-ghost btn-sm" title="Edit" onClick={() => { setForm({ ...iv, scheduled_at: iv.scheduled_at.slice(0, 16), location_or_link: iv.location_or_link || '', interviewer: iv.interviewer || '', round_name: iv.round_name || '' }); setFormError('') }}>Edit</button>
                      <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" title="Delete" onClick={() => setToDelete(iv)}><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>}
                </tr>
              ))}
            </tbody>
          </Table>
        ) : <EmptyState icon={CalendarClock} title="No interviews" description={isRecruiter ? 'Schedule an interview for a shortlisted candidate.' : 'You have no interviews yet.'} />}
      </div>

      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? 'Edit interview' : 'Schedule interview'}
        footer={<><button className="btn-secondary" onClick={() => setForm(null)}>Cancel</button>
          <button className="btn-primary" onClick={save} disabled={busy || !form?.application_id || !form?.scheduled_at}>{busy && <Spinner className="h-4 w-4 text-white" />}Save</button></>}>
        {form && <div className="space-y-4">
          <ErrorAlert message={formError} />
          <Field label="Candidate & position">
            <select className="input" value={form.application_id} onChange={f('application_id')} disabled={Boolean(form.id)}>
              <option value="">Select an application…</option>
              {form.id && <option value={form.application_id}>{form.candidate_name} — {form.job_title}</option>}
              {candidates.data?.items?.map((a) => <option key={a.id} value={a.id}>{a.candidate_name || 'Unnamed'} — {a.job_title} ({a.status})</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Date & time"><input type="datetime-local" className="input" value={form.scheduled_at} onChange={f('scheduled_at')} /></Field>
            <Field label="Duration (min)"><input type="number" min={10} max={480} className="input" value={form.duration_minutes} onChange={f('duration_minutes')} /></Field>
            <Field label="Mode">
              <select className="input" value={form.mode} onChange={f('mode')}><option value="online">Online</option><option value="onsite">On-site</option><option value="phone">Phone</option></select>
            </Field>
            <Field label="Round"><input className="input" value={form.round_name} onChange={f('round_name')} placeholder="e.g. Technical" /></Field>
          </div>
          <Field label={form.mode === 'onsite' ? 'Address' : 'Meeting link / phone'}><input className="input" value={form.location_or_link} onChange={f('location_or_link')} /></Field>
          <Field label="Interviewer"><input className="input" value={form.interviewer} onChange={f('interviewer')} /></Field>
        </div>}
      </Modal>
      <FeedbackModal application={feedbackFor && { id: feedbackFor.application_id, candidate_name: feedbackFor.candidate_name }}
        interviewId={feedbackFor?.id} onClose={() => setFeedbackFor(null)} />
      <ConfirmDialog open={Boolean(toDelete)} title="Delete interview?" confirmLabel="Delete"
        message="The interview will be removed. The application status is not changed." onConfirm={remove} onCancel={() => setToDelete(null)} />
    </>
  )
}
