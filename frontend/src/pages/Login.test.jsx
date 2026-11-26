import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AuthProvider } from '../context/AuthContext'
import { authApi } from '../services/api'
import Login from './Login'

vi.mock('../services/api', async (importOriginal) => {
  const actual = await importOriginal()
  return { ...actual, authApi: { ...actual.authApi, login: vi.fn(), me: vi.fn() } }
})

function renderLogin(from) {
  return render(
    <MemoryRouter initialEntries={[{ pathname: '/login', state: from ? { from } : undefined }]}>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/" element={<p>Home page</p>} />
          <Route path="/jobs" element={<p>Jobs page</p>} />
        </Routes>
      </AuthProvider>
    </MemoryRouter>,
  )
}

async function fillAndSubmit() {
  await userEvent.type(screen.getByLabelText('Email'), '  recruiter@demo.com ')
  await userEvent.type(screen.getByLabelText('Password'), 'Demo@1234')
  await userEvent.click(screen.getByRole('button', { name: /sign in/i }))
}

const USER = { id: 1, email: 'recruiter@demo.com', full_name: 'Demo', role: 'recruiter' }

describe('Login page', () => {
  // Block body on purpose: Vitest runs a function *returned* from beforeEach as teardown,
  // and mockReset() returns the mock itself.
  beforeEach(() => { vi.mocked(authApi.login).mockReset() })

  it('logs in with a trimmed email, stores the token and goes home', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ access_token: 'tok', user: USER })
    renderLogin()
    await fillAndSubmit()
    expect(authApi.login).toHaveBeenCalledWith({ email: 'recruiter@demo.com', password: 'Demo@1234' })
    expect(await screen.findByText('Home page')).toBeInTheDocument()
    expect(localStorage.getItem('rs_token')).toBe('tok')
  })

  it('returns to the page the user originally asked for', async () => {
    vi.mocked(authApi.login).mockResolvedValue({ access_token: 'tok', user: USER })
    renderLogin('/jobs')
    await fillAndSubmit()
    expect(await screen.findByText('Jobs page')).toBeInTheDocument()
  })

  it('shows the API error and stays on the page when login fails', async () => {
    vi.mocked(authApi.login).mockRejectedValue({ response: { status: 401, data: { detail: 'Incorrect email or password' } } })
    renderLogin()
    await fillAndSubmit()
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect email or password')
    expect(screen.queryByText('Home page')).not.toBeInTheDocument()
    expect(localStorage.getItem('rs_token')).toBeNull()
    expect(screen.getByRole('button', { name: /sign in/i })).toBeEnabled()
  })
})
