import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Briefcase, User } from 'lucide-react'
import { useAuth } from '../context/AuthContext'
import { errorMessage } from '../services/api'
import { ErrorAlert, Field, Spinner } from '../components/ui'

export default function Register() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const [form, setForm] = useState({ full_name: '', email: '', password: '', confirm: '', role: 'candidate', company_name: '', designation: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })

  const submit = async (e) => {
    e.preventDefault()
    setError('')
    if (form.password !== form.confirm) return setError('Passwords do not match')
    if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) return setError('Password must contain letters and numbers')
    setBusy(true)
    try {
      const { confirm, ...body } = form
      if (body.role !== 'recruiter') { delete body.company_name; delete body.designation }
      const user = await register(body)
      navigate(user.role === 'candidate' ? '/my/resume' : '/', { replace: true })
    } catch (err) {
      setError(errorMessage(err, 'Registration failed'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div>
      <h2 className="text-2xl font-semibold text-slate-900">Create your account</h2>
      <p className="mt-1 text-sm text-slate-500">Choose how you will use TalentLens.</p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <ErrorAlert message={error} />
        <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Account type">
          {[['candidate', 'Candidate', User, 'Find & apply to jobs'], ['recruiter', 'Recruiter', Briefcase, 'Screen & hire talent']].map(([v, label, Icon, desc]) => (
            <button type="button" key={v} role="radio" aria-checked={form.role === v} onClick={() => setForm({ ...form, role: v })}
              className={`rounded-lg border p-3 text-left transition ${form.role === v ? 'border-brand-500 bg-brand-50 ring-2 ring-brand-500/20' : 'border-slate-200 hover:border-slate-300'}`}>
              <Icon className={`h-5 w-5 ${form.role === v ? 'text-brand-600' : 'text-slate-400'}`} />
              <p className="mt-2 text-sm font-semibold text-slate-800">{label}</p>
              <p className="text-xs text-slate-500">{desc}</p>
            </button>
          ))}
        </div>
        <Field label="Full name"><input required minLength={2} className="input" value={form.full_name} onChange={set('full_name')} autoComplete="name" /></Field>
        <Field label="Email"><input type="email" required className="input" value={form.email} onChange={set('email')} autoComplete="email" /></Field>
        {form.role === 'recruiter' && (
          <div className="grid grid-cols-2 gap-3">
            <Field label="Company"><input className="input" value={form.company_name} onChange={set('company_name')} /></Field>
            <Field label="Designation"><input className="input" value={form.designation} onChange={set('designation')} /></Field>
          </div>
        )}
        <div className="grid grid-cols-2 gap-3">
          <Field label="Password" hint="8+ chars, letters & numbers">
            <input type="password" required minLength={8} maxLength={72} className="input" value={form.password} onChange={set('password')} autoComplete="new-password" />
          </Field>
          <Field label="Confirm password">
            <input type="password" required className="input" value={form.confirm} onChange={set('confirm')} autoComplete="new-password" />
          </Field>
        </div>
        <button className="btn-primary w-full py-2.5" disabled={busy}>
          {busy && <Spinner className="h-4 w-4 text-white" />} Create account
        </button>
      </form>
      <p className="mt-6 text-sm text-slate-500 text-center">
        Already registered? <Link to="/login" className="font-medium text-brand-600 hover:underline">Sign in</Link>
      </p>
    </div>
  )
}
