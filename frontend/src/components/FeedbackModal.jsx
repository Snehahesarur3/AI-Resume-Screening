import { useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { applicationsApi, errorMessage } from '../services/api'
import { useToast } from '../context/ToastContext'
import { ErrorAlert, Field, Modal, PageLoader, Spinner } from './ui'
import { RECOMMENDATIONS, formatDate } from '../utils/format'

/** Record and view recruiter feedback for an application (optionally tied to an interview). */
export default function FeedbackModal({ application, interviewId, onClose }) {
  const toast = useToast()
  const [list, setList] = useState(null)
  const [form, setForm] = useState({ rating: 4, recommendation: 'hire', comments: '' })
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const appId = application?.id
  useEffect(() => {
    if (!appId) return
    setList(null)
    setError('')
    applicationsApi.feedback(appId).then(setList).catch((e) => setError(errorMessage(e)))
  }, [appId])

  const submit = async () => {
    setBusy(true)
    setError('')
    try {
      const fb = await applicationsApi.addFeedback(application.id, { ...form, interview_id: interviewId || null, comments: form.comments || null })
      setList([fb, ...(list || [])])
      setForm({ rating: 4, recommendation: 'hire', comments: '' })
      toast.success('Feedback recorded')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal open={Boolean(application)} onClose={onClose} size="lg"
      title={`Interview feedback · ${application?.candidate_name || 'Candidate'}`}
      footer={<><button className="btn-secondary" onClick={onClose}>Close</button>
        <button className="btn-primary" onClick={submit} disabled={busy}>{busy && <Spinner className="h-4 w-4 text-white" />}Save feedback</button></>}>
      <div className="space-y-4">
        <ErrorAlert message={error} />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Rating">
            <div className="flex gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} type="button" role="radio" aria-checked={form.rating === n} aria-label={`${n} star`}
                  onClick={() => setForm({ ...form, rating: n })}>
                  <Star className={`h-6 w-6 ${n <= form.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`} />
                </button>
              ))}
            </div>
          </Field>
          <Field label="Recommendation">
            <select className="input" value={form.recommendation} onChange={(e) => setForm({ ...form, recommendation: e.target.value })}>
              {Object.entries(RECOMMENDATIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
        </div>
        <Field label="Comments"><textarea rows={3} className="input" value={form.comments} maxLength={5000}
          onChange={(e) => setForm({ ...form, comments: e.target.value })} /></Field>
        <div>
          <p className="text-sm font-medium text-slate-700 mb-2">Previous feedback</p>
          {!list ? <PageLoader /> : list.length ? (
            <ul className="space-y-3">
              {list.map((fb) => (
                <li key={fb.id} className="rounded-lg border border-slate-200 p-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="font-medium">{fb.recruiter_name} · {RECOMMENDATIONS[fb.recommendation]}</span>
                    <span className="text-amber-500">{'★'.repeat(fb.rating)}<span className="text-slate-300">{'★'.repeat(5 - fb.rating)}</span></span>
                  </div>
                  {fb.comments && <p className="mt-1 text-sm text-slate-600">{fb.comments}</p>}
                  <p className="mt-1 text-xs text-slate-400">{formatDate(fb.created_at, true)}</p>
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slate-500">No feedback yet.</p>}
        </div>
      </div>
    </Modal>
  )
}
