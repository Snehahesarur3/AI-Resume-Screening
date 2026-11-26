import { useState } from 'react'
import { authApi, errorMessage } from '../services/api'
import { useAuth } from '../context/AuthContext'
import { useToast } from '../context/ToastContext'
import { Card, ErrorAlert, Field, PageHeader, Spinner } from '../components/ui'
import { formatDate } from '../utils/format'

export default function UserProfile() {
  const { user, isRecruiter, refresh } = useAuth()
  const toast = useToast()
  const [form, setForm] = useState({
    full_name: user.full_name, company_name: user.recruiter?.company_name || '',
    designation: user.recruiter?.designation || '', phone: user.recruiter?.phone || '',
  })
  const [pw, setPw] = useState({ current_password: '', new_password: '', confirm: '' })
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [pwError, setPwError] = useState('')

  const saveProfile = async (e) => {
    e.preventDefault()
    setBusy('profile')
    setError('')
    try {
      await authApi.updateMe(isRecruiter ? form : { full_name: form.full_name })
      await refresh()
      toast.success('Profile saved')
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  const changePassword = async (e) => {
    e.preventDefault()
    setPwError('')
    if (pw.new_password !== pw.confirm) return setPwError('New passwords do not match')
    setBusy('pw')
    try {
      await authApi.updateMe({ current_password: pw.current_password, new_password: pw.new_password })
      setPw({ current_password: '', new_password: '', confirm: '' })
      toast.success('Password changed')
    } catch (err) {
      setPwError(errorMessage(err))
    } finally {
      setBusy('')
    }
  }

  return (
    <>
      <PageHeader title="Account settings" subtitle={`${user.email} · ${user.role} · member since ${formatDate(user.created_at)}`} />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Profile">
          <form onSubmit={saveProfile} className="space-y-4">
            <ErrorAlert message={error} />
            <Field label="Full name"><input required minLength={2} className="input" value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} /></Field>
            <Field label="Email" hint="Email cannot be changed"><input className="input" value={user.email} disabled /></Field>
            {isRecruiter && <>
              <Field label="Company"><input className="input" value={form.company_name} onChange={(e) => setForm({ ...form, company_name: e.target.value })} /></Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Designation"><input className="input" value={form.designation} onChange={(e) => setForm({ ...form, designation: e.target.value })} /></Field>
                <Field label="Phone"><input className="input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
              </div>
            </>}
            <button className="btn-primary" disabled={busy === 'profile'}>{busy === 'profile' && <Spinner className="h-4 w-4 text-white" />}Save profile</button>
          </form>
        </Card>
        <Card title="Change password">
          <form onSubmit={changePassword} className="space-y-4">
            <ErrorAlert message={pwError} />
            <Field label="Current password"><input type="password" required className="input" autoComplete="current-password" value={pw.current_password} onChange={(e) => setPw({ ...pw, current_password: e.target.value })} /></Field>
            <Field label="New password" hint="8+ characters, letters and numbers"><input type="password" required minLength={8} maxLength={72} className="input" autoComplete="new-password" value={pw.new_password} onChange={(e) => setPw({ ...pw, new_password: e.target.value })} /></Field>
            <Field label="Confirm new password"><input type="password" required className="input" autoComplete="new-password" value={pw.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} /></Field>
            <button className="btn-primary" disabled={busy === 'pw'}>{busy === 'pw' && <Spinner className="h-4 w-4 text-white" />}Change password</button>
          </form>
        </Card>
      </div>
    </>
  )
}
