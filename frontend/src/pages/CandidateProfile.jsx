import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import {
  AlertTriangle, ArrowLeft, Award, Briefcase, Eye, FolderGit2, GraduationCap, Mail, MapPin, Pencil, Phone, Plus, Trash2,
  UploadCloud, X,
} from 'lucide-react'
import { applicationsApi, candidatesApi, errorMessage, resumesApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { useToast } from '../context/ToastContext'
import SkillInput from '../components/SkillInput'
import ResumePreview from '../components/ResumePreview'
import {
  Card, ConfirmDialog, EmptyState, ErrorAlert, Field, PageHeader, PageLoader, ScoreBar, SkillChip, Spinner, StatusBadge,
} from '../components/ui'
import { formatBytes, formatDate, formatYears } from '../utils/format'

function ListEditor({ items, onChange, fields, addLabel }) {
  return (
    <div className="space-y-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2 items-start">
          <div className="grid gap-2 flex-1" style={{ gridTemplateColumns: fields.map((f) => f.width || '1fr').join(' ') }}>
            {fields.map((f) => (
              <input key={f.key} className="input" placeholder={f.label} value={item[f.key] ?? ''} aria-label={f.label}
                onChange={(e) => onChange(items.map((x, j) => (j === i ? { ...x, [f.key]: e.target.value } : x)))} />
            ))}
          </div>
          <button type="button" className="btn-ghost px-2 text-slate-400 hover:text-red-600" onClick={() => onChange(items.filter((_, j) => j !== i))} aria-label="Remove row">
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <button type="button" className="btn-ghost btn-sm" onClick={() => onChange([...items, {}])}><Plus className="h-4 w-4" />{addLabel}</button>
    </div>
  )
}

export default function CandidateProfile({ self = false }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const profile = useApi(() => (self ? candidatesApi.me() : candidatesApi.get(id)), [self, id])
  const apps = useApi(() => applicationsApi.list(self ? { page_size: 50 } : { candidate_id: id, page_size: 50 }), [self, id])
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [preview, setPreview] = useState(null)
  const [toDelete, setToDelete] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [uploadNote, setUploadNote] = useState(null)
  const fileRef = useRef(null)

  if (profile.loading && !profile.data) return <PageLoader />
  if (profile.error) return <ErrorAlert message={profile.error} onRetry={profile.reload} />
  const c = profile.data

  const startEdit = () => {
    setForm({
      full_name: c.full_name || '', email: c.email || '', phone: c.phone || '', location: c.location || '',
      headline: c.headline || '', summary: c.summary || '',
      total_experience_years: c.total_experience_years ?? '',
      skills: c.skills.map((s) => s.skill_name),
      education: c.education.map((e) => ({ degree: e.degree, level: e.level, year: e.year, institution: e.institution })),
      experience: c.experience.map((e) => ({ title: e.title, start: e.start, end: e.end, details: e.details })),
      companies: c.companies, certifications: c.certifications,
      projects: c.projects.map((p) => ({ title: p.title, description: p.description })),
    })
    setEditing(true)
    setError('')
  }

  const save = async () => {
    setSaving(true)
    setError('')
    try {
      const clean = (arr, key) => arr.filter((x) => (x[key] || '').toString().trim())
      const body = {
        ...form,
        total_experience_years: form.total_experience_years === '' ? null : Number(form.total_experience_years),
        email: form.email || null, phone: form.phone || null, location: form.location || null, headline: form.headline || null,
        summary: form.summary || null,
        education: clean(form.education, 'degree'), experience: clean(form.experience, 'title'), projects: clean(form.projects, 'title'),
      }
      profile.setData(await candidatesApi.update(c.id, body))
      setEditing(false)
      toast.success('Profile updated — match scores will be recalculated')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const uploadResume = async (file) => {
    if (!file) return
    if (!/\.(pdf|docx)$/i.test(file.name)) return toast.error('Only PDF or DOCX files are allowed')
    if (file.size > 5 * 1024 * 1024) return toast.error('File exceeds 5 MB')
    setUploading(true)
    setUploadNote(null)
    try {
      const [res] = await resumesApi.upload([file])
      setUploadNote(res)
      toast.success(res.status === 'duplicate' ? 'This resume was already uploaded' : 'Resume uploaded and parsed')
      profile.reload()
    } catch (e) {
      toast.error(errorMessage(e, 'Upload failed'))
    } finally {
      setUploading(false)
    }
  }

  const deleteResume = async () => {
    try {
      await resumesApi.remove(toDelete.id)
      toast.success('Resume deleted')
      setToDelete(null)
      profile.reload()
    } catch (e) {
      toast.error(errorMessage(e))
      setToDelete(null)
    }
  }

  const f = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const uncertain = [!c.email && 'email', !c.phone && 'phone', c.total_experience_years == null && 'experience', !c.education.length && 'education', !c.skills.length && 'skills'].filter(Boolean)

  return (
    <>
      <PageHeader title={self ? 'My resume & profile' : (c.full_name || 'Unnamed candidate')}
        subtitle={self ? 'Information extracted from your resume. Review and correct anything inaccurate.' : c.headline}
        back={!self && <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-slate-700 mb-2"><ArrowLeft className="h-4 w-4" />Back</button>}
        actions={!editing && <button className="btn-primary" onClick={startEdit}><Pencil className="h-4 w-4" />Edit profile</button>} />

      {uncertain.length > 0 && !editing && (
        <div className="mb-4 flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <AlertTriangle className="h-5 w-5 shrink-0" />
          <p>Could not extract: <strong>{uncertain.join(', ')}</strong>. These are left blank rather than guessed — please fill them in if known.</p>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {editing ? (
            <Card title="Edit extracted information">
              <div className="space-y-4">
                <ErrorAlert message={error} />
                <div className="grid sm:grid-cols-2 gap-3">
                  <Field label="Full name"><input className="input" value={form.full_name} onChange={f('full_name')} /></Field>
                  <Field label="Headline"><input className="input" value={form.headline} onChange={f('headline')} /></Field>
                  <Field label="Email"><input type="email" className="input" value={form.email} onChange={f('email')} /></Field>
                  <Field label="Phone"><input className="input" value={form.phone} onChange={f('phone')} /></Field>
                  <Field label="Location"><input className="input" value={form.location} onChange={f('location')} /></Field>
                  <Field label="Total experience (years)"><input type="number" min={0} max={60} step={0.1} className="input" value={form.total_experience_years} onChange={f('total_experience_years')} /></Field>
                </div>
                <Field label="Summary"><textarea rows={3} className="input" value={form.summary} onChange={f('summary')} /></Field>
                <Field label="Skills"><SkillInput id="cand-skills" value={form.skills} onChange={(v) => setForm({ ...form, skills: v })} /></Field>
                <Field label="Education">
                  <ListEditor items={form.education} onChange={(v) => setForm({ ...form, education: v })} addLabel="Add education"
                    fields={[{ key: 'degree', label: 'Degree' }, { key: 'institution', label: 'Institution' }, { key: 'year', label: 'Year', width: '90px' }]} />
                </Field>
                <Field label="Work experience">
                  <ListEditor items={form.experience} onChange={(v) => setForm({ ...form, experience: v })} addLabel="Add role"
                    fields={[{ key: 'title', label: 'Role / company' }, { key: 'start', label: 'Start', width: '110px' }, { key: 'end', label: 'End', width: '110px' }]} />
                </Field>
                <Field label="Previous companies"><SkillInput id="cand-companies" value={form.companies} onChange={(v) => setForm({ ...form, companies: v })} placeholder="Add company" /></Field>
                <Field label="Projects">
                  <ListEditor items={form.projects} onChange={(v) => setForm({ ...form, projects: v })} addLabel="Add project"
                    fields={[{ key: 'title', label: 'Title' }, { key: 'description', label: 'Description', width: '2fr' }]} />
                </Field>
                <Field label="Certifications"><SkillInput id="cand-certs" value={form.certifications} onChange={(v) => setForm({ ...form, certifications: v })} placeholder="Add certification" /></Field>
                <div className="flex justify-end gap-2 pt-2">
                  <button className="btn-secondary" onClick={() => setEditing(false)} disabled={saving}>Cancel</button>
                  <button className="btn-primary" onClick={save} disabled={saving}>{saving && <Spinner className="h-4 w-4 text-white" />}Save changes</button>
                </div>
              </div>
            </Card>
          ) : (
            <>
              <Card>
                <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-600">
                  <span className="flex items-center gap-1.5"><Mail className="h-4 w-4" />{c.email || '—'}</span>
                  <span className="flex items-center gap-1.5"><Phone className="h-4 w-4" />{c.phone || '—'}</span>
                  <span className="flex items-center gap-1.5"><MapPin className="h-4 w-4" />{c.location || '—'}</span>
                  <span className="flex items-center gap-1.5"><Briefcase className="h-4 w-4" />{formatYears(c.total_experience_years)}</span>
                </div>
                {c.summary && <p className="mt-4 text-sm text-slate-700">{c.summary}</p>}
                <div className="mt-4">
                  <p className="text-xs font-medium text-slate-500 mb-2">Skills</p>
                  <div className="flex flex-wrap gap-1.5">
                    {c.skills.length ? c.skills.map((s) => <SkillChip key={s.skill_name} name={s.skill_name} variant={s.source === 'manual' ? 'brand' : 'neutral'} />) : <span className="text-sm text-slate-500">None extracted</span>}
                  </div>
                </div>
              </Card>
              <Card title={<span className="flex items-center gap-2"><Briefcase className="h-4 w-4" />Work experience</span>}>
                {c.experience.length ? (
                  <ol className="space-y-4">
                    {c.experience.map((e, i) => (
                      <li key={i} className="border-l-2 border-brand-100 pl-4">
                        <p className="text-sm font-medium text-slate-900">{e.title || 'Untitled role'}</p>
                        {(e.start || e.end) && <p className="text-xs text-slate-500">{e.start} – {e.end}</p>}
                        {e.details?.length > 0 && <ul className="mt-1 list-disc pl-5 text-sm text-slate-600">{e.details.map((d, j) => <li key={j}>{d}</li>)}</ul>}
                      </li>
                    ))}
                  </ol>
                ) : <p className="text-sm text-slate-500">No work experience extracted.</p>}
                {c.companies.length > 0 && <p className="mt-4 text-xs text-slate-500">Companies: {c.companies.join(', ')}</p>}
              </Card>
              <div className="grid gap-6 md:grid-cols-2">
                <Card title={<span className="flex items-center gap-2"><GraduationCap className="h-4 w-4" />Education</span>}>
                  {c.education.length ? <ul className="space-y-2 text-sm">{c.education.map((e, i) => (
                    <li key={i}><p className="font-medium text-slate-800">{e.degree}</p><p className="text-xs text-slate-500">{[e.institution, e.year].filter(Boolean).join(' · ')}</p></li>
                  ))}</ul> : <p className="text-sm text-slate-500">Not found.</p>}
                </Card>
                <Card title={<span className="flex items-center gap-2"><Award className="h-4 w-4" />Certifications</span>}>
                  {c.certifications.length ? <ul className="list-disc pl-5 text-sm space-y-1">{c.certifications.map((x) => <li key={x}>{x}</li>)}</ul> : <p className="text-sm text-slate-500">None listed.</p>}
                </Card>
              </div>
              <Card title={<span className="flex items-center gap-2"><FolderGit2 className="h-4 w-4" />Projects</span>}>
                {c.projects.length ? <ul className="space-y-3">{c.projects.map((p, i) => (
                  <li key={i}><p className="text-sm font-medium text-slate-900">{p.title}</p>{p.description && <p className="text-sm text-slate-600">{p.description}</p>}</li>
                ))}</ul> : <p className="text-sm text-slate-500">None listed.</p>}
              </Card>
            </>
          )}
        </div>

        <div className="space-y-6">
          <Card title="Resumes" bodyClass="p-0">
            {self && (
              <div className="p-4 border-b border-slate-100">
                <button className="btn-primary w-full" onClick={() => fileRef.current?.click()} disabled={uploading}>
                  {uploading ? <><Spinner className="h-4 w-4 text-white" />Parsing…</> : <><UploadCloud className="h-4 w-4" />{c.resumes.length ? 'Upload new version' : 'Upload resume'}</>}
                </button>
                <input ref={fileRef} type="file" accept=".pdf,.docx" hidden onChange={(e) => { uploadResume(e.target.files[0]); e.target.value = '' }} />
                <p className="mt-2 text-xs text-slate-500">PDF or DOCX, max 5 MB. Your existing applications will use the new version.</p>
                {uploadNote?.message && <p className="mt-2 text-xs text-amber-700">{uploadNote.message}</p>}
              </div>
            )}
            {c.resumes.length ? (
              <ul className="divide-y divide-slate-100">
                {c.resumes.map((r) => (
                  <li key={r.id} className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <p className="flex-1 text-sm font-medium text-slate-800 truncate" title={r.original_filename}>{r.original_filename}</p>
                      {r.is_active && <span className="text-[10px] font-semibold uppercase text-brand-600">Active</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                      <StatusBadge status={r.parse_status} /> {formatBytes(r.file_size)} · {formatDate(r.created_at)}
                    </div>
                    {r.parse_error && <p className="mt-1 text-xs text-amber-700">{r.parse_error}</p>}
                    <div className="mt-2 flex gap-1">
                      <button className="btn-secondary btn-sm" onClick={() => setPreview(r)}><Eye className="h-3.5 w-3.5" />Preview</button>
                      <button className="btn-ghost btn-sm text-red-600 hover:bg-red-50" onClick={() => setToDelete(r)}><Trash2 className="h-3.5 w-3.5" />Delete</button>
                    </div>
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No resume uploaded" />}
          </Card>

          <Card title={self ? 'My applications' : 'Applications'} bodyClass="p-0">
            {apps.data?.items?.length ? (
              <ul className="divide-y divide-slate-100">
                {apps.data.items.map((a) => (
                  <li key={a.id} className="px-4 py-3">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-slate-800 truncate">{a.job_title}</p>
                      <StatusBadge status={a.status} />
                    </div>
                    <div className="mt-2"><ScoreBar score={a.overall_score} size="sm" /></div>
                    {a.resume_id && <Link to={`/analysis/${a.resume_id}/${a.job_id}`} className="mt-1 inline-block text-xs text-brand-600 hover:underline">View analysis</Link>}
                  </li>
                ))}
              </ul>
            ) : <EmptyState title="No applications" />}
          </Card>
        </div>
      </div>

      {preview && <ResumePreview resume={preview} onClose={() => setPreview(null)} />}
      <ConfirmDialog open={Boolean(toDelete)} title="Delete resume?" confirmLabel="Delete"
        message={`"${toDelete?.original_filename}" and its AI analyses will be permanently deleted.`}
        onConfirm={deleteResume} onCancel={() => setToDelete(null)} />
    </>
  )
}
