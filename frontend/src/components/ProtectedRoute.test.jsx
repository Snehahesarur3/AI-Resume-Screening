import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import ProtectedRoute from './ProtectedRoute'
import { useAuth } from '../context/AuthContext'

vi.mock('../context/AuthContext', () => ({ useAuth: vi.fn() }))

function renderAt(path) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>Login page</p>} />
        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<p>Home</p>} />
          <Route element={<ProtectedRoute role="recruiter" />}>
            <Route path="/analytics" element={<p>Analytics</p>} />
          </Route>
        </Route>
      </Routes>
    </MemoryRouter>,
  )
}

const as = (user, loading = false) => vi.mocked(useAuth).mockReturnValue({ user, loading })

describe('ProtectedRoute', () => {
  it('shows a loader while the session is being checked', () => {
    as(null, true)
    renderAt('/analytics')
    expect(screen.getByText(/checking session/i)).toBeInTheDocument()
  })

  it('sends guests to the login page', () => {
    as(null)
    renderAt('/analytics')
    expect(screen.getByText('Login page')).toBeInTheDocument()
  })

  it('lets a recruiter into recruiter pages', () => {
    as({ role: 'recruiter' })
    renderAt('/analytics')
    expect(screen.getByText('Analytics')).toBeInTheDocument()
  })

  it('redirects a candidate away from recruiter pages', () => {
    as({ role: 'candidate' })
    renderAt('/analytics')
    expect(screen.queryByText('Analytics')).not.toBeInTheDocument()
    expect(screen.getByText('Home')).toBeInTheDocument()
  })
})
