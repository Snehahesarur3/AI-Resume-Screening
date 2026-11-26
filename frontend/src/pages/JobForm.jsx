import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, SlidersHorizontal } from 'lucide-react'
import { errorMessage, jobsApi } from '../services/api'
import { useToast } from '../context/ToastContext'
import SkillInput from '../components/SkillInput'
import { Card, ErrorAlert, Field, PageHeader, PageLoader, Spinner } from '../components/ui'
import { EMPLOYMENT_TYPES } from '../utils/format'

const DEFAULT_WEIGHTS = { required_skills: 0.4, semantic: 0.3, experience: 0.2, education: 0.1, preferred_skills: 0 }
const WEIGHT_LABELS = {
  required_skills: 'Required skills', semantic: 'Semantic similarity', experience: 'Relevant experience',
  education: 'Education', preferred_skills: 'Preferred skills',
}
const EMPTY = {
  title: '', description: '', required_skills: [], preferred_skills: [], min_experience: 0, max_experience: '',
  required_education: '', location: '', employment_type: 'full_time', vacancies: 1, status: 'open', scoring_weights: null,
}

export default function JobForm() {
  const { id } = useParams()
  const editing = Boolean(id)
  const navigate = useNavigate()
  const toast = useToast()
  const [form, setForm] = useState(EMPTY)
  const [loading, setLoading] = useState(editing)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [customWeights, setCustomWeights] = useState(false)

  useEffect(() => {
    if (!editing) return
    jobsApi.get(id).then((j) => {
      setForm({ ...EMPTY, ...j, max_experience: j.max_experience ?? '', required_education: j.required_education ?? '', location: j.location ?? '' })
      setCustomWeights(Boolean(j.scoring_weights))
    }).catch((e) => setError(errorMessage(e))).finally(() => setLoading(false))
  }, [id, editing])

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const weights = form.scoring_weights || DEFAULT_WEIGHTS
  const weightTotal = Object.values(weights).reduce((a, b) => a + Number(b || 0), 0)

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.required_skills.length) return setError('Add at least one required skill')
    if (customWeights && weightTotal <= 0) return setError('At least one weight must be greater than zero')
    const body = {
      ...form,
      min_experience: Number(form.min_experience || 0),
      max_experience: form.max_experience === '' ? null : Number(form.max_experience),
      vacancies: Number(form.vacancies || 1),
      required_education: form.required_education || null,
      location: form.location || null,
      scoring_weights: customWeights ? Object.fromEntries(Object.entries(weights).map(([k, v]) => [k, Number(v || 0)])) : null,
    }
    for (const k of ['id', 'recruiter_id', 'created_at', 'updated_at', 'application_count']) delete body[k]
    setBusy(true)
    try {
      const job = editing ? await jobsApi.update(id, body) : await jobsApi.create(body)
      toast.success(editing ? 'Job updated — affected scores will be recalculated' : 'Job created')
      navigate(editing ? '/jobs' : `/resumes/upload?job=${job.id}`)
    } catch (err) {
      setError(errorMessage(err, 'Could not save job'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <PageHeader title={editing ? 'Edit job' : 'Create job opening'}
        back={<Link to="/jobs" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"><ArrowLeft className="h-4 w-4" />Jobs</Link>} />
      <form onSubmit={submit} className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <ErrorAlert message={error} />
          <Card title="Job details">
            <div className="space-y-4">
              <Field label="Job title *"><input required minLength={2} maxLength={200} className="input" value={form.title} onChange={set('title')} placeholder="e.g. Java Full Stack Developer" /></Field>
              <Field label="Job description *" hint="Used for semantic matching — describe responsibilities and context.">
                <textarea required minLength={20} rows={8} className="input" value={form.description} onChange={set('description')} />
              </Field>
              <Field label="Required skills *" hint="Press Enter or comma to add. Aliases are normalised (e.g. ReactJS → React.js).">
                <SkillInput id="req-skills" value={form.required_skills} onChange={(v) => setForm({ ...form, required_skills: v })} />
              </Field>
              <Field label="Preferred skills">
                <SkillInput id="pref-skills" value={form.preferred_skills} onChange={(v) => setForm({ ...form, preferred_skills: v })} />
              </Field>
            </div>
          </Card>
          <Card title="Scoring weights" actions={
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" checked={customWeights} className="rounded border-slate-300"
                onChange={(e) => { setCustomWeights(e.target.checked); if (e.target.checked && !form.scoring_weights) setForm({ ...form, scoring_weights: DEFAULT_WEIGHTS }) }} />
              Customise
            </label>}>
            <div className="flex items-start gap-3 text-sm text-slate-500 mb-4">
              <SlidersHorizontal className="h-4 w-4 mt-0.5 shrink-0" />
              <p>Final score = weighted average of component scores (each 0–100). Weights are normalised to sum to 100%.</p>
            </div>
            <div className="space-y-3">
              {Object.keys(WEIGHT_LABELS).map((k) => {
                const pct = weightTotal > 0 ? Math.round((Number(weights[k] || 0) / weightTotal) * 100) : 0
                return (
                  <div key={k} className="grid grid-cols-[1fr_auto] sm:grid-cols-[180px_1fr_60px] items-center gap-3">
                    <span className="text-sm text-slate-700">{WEIGHT_LABELS[k]}</span>
                    <input type="range" min={0} max={1} step={0.05} disabled={!customWeights} value={weights[k]}
                      className="col-span-2 sm:col-span-1 order-last sm:order-none accent-brand-600"
                      onChange={(e) => setForm({ ...form, scoring_weights: { ...weights, [k]: Number(e.target.value) } })}
                      aria-label={`${WEIGHT_LABELS[k]} weight`} />
                    <span className="text-sm font-semibold tabular-nums text-right">{pct}%</span>
                  </div>
                )
              })}
            </div>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Requirements">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <Field label="Min experience (yrs)"><input type="number" min={0} max={50} step={0.5} className="input" value={form.min_experience} onChange={set('min_experience')} /></Field>
                <Field label="Max experience (yrs)"><input type="number" min={0} max={50} step={0.5} className="input" value={form.max_experience} onChange={set('max_experience')} placeholder="No max" /></Field>
              </div>
              <Field label="Required education" hint="e.g. Bachelor's, Master's, Diploma, PhD">
                <input className="input" value={form.required_education} onChange={set('required_education')} placeholder="Bachelor's degree in CS" />
              </Field>
              <Field label="Location"><input className="input" value={form.location} onChange={set('location')} placeholder="City or Remote" /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Employment type">
                  <select className="input" value={form.employment_type} onChange={set('employment_type')}>
                    {Object.entries(EMPLOYMENT_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Vacancies"><input type="number" min={1} max={1000} className="input" value={form.vacancies} onChange={set('vacancies')} /></Field>
              </div>
              <Field label="Status">
                <select className="input" value={form.status} onChange={set('status')}>
                  <option value="open">Open (published)</option><option value="draft">Draft</option><option value="closed">Closed</option>
                </select>
              </Field>
            </div>
          </Card>
          <div className="flex gap-2">
            <Link to="/jobs" className="btn-secondary flex-1">Cancel</Link>
            <button className="btn-primary flex-1" disabled={busy}>{busy && <Spinner className="h-4 w-4 text-white" />}{editing ? 'Save changes' : 'Create job'}</button>
          </div>
        </div>
      </form>
    </>
  )
}
