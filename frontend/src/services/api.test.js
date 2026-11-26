import { afterEach, describe, expect, it, vi } from 'vitest'
import api, { errorMessage, jobsApi, setUnauthorizedHandler, tokenStore } from './api'

/** Replace the network layer with a fake adapter that records requests. */
function fakeAdapter(status = 200, body = {}) {
  const calls = []
  api.defaults.adapter = async (config) => {
    calls.push(config)
    const response = { data: body, status, statusText: '', headers: {}, config }
    if (status >= 400) {
      const err = new Error(`Request failed with status ${status}`)
      err.response = response
      err.config = config
      throw err
    }
    return response
  }
  return calls
}

afterEach(() => setUnauthorizedHandler(null))

describe('api client', () => {
  it('attaches the bearer token when logged in', async () => {
    tokenStore.set('abc123')
    const calls = fakeAdapter(200, { items: [] })
    await jobsApi.list()
    expect(calls[0].headers.Authorization).toBe('Bearer abc123')
  })

  it('sends no Authorization header when logged out', async () => {
    const calls = fakeAdapter(200, {})
    await jobsApi.list()
    expect(calls[0].headers.Authorization).toBeUndefined()
  })

  it('builds query strings, repeating array params and skipping empty values', async () => {
    const calls = fakeAdapter(200, [])
    await jobsApi.rankings(7, { skill: ['Java', 'Spring Boot'], location: '', min_score: 50, status: undefined })
    expect(calls[0].url).toBe('/api/jobs/7/rankings?skill=Java&skill=Spring+Boot&min_score=50')
  })

  it('clears the token and notifies on 401', async () => {
    tokenStore.set('expired')
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fakeAdapter(401, { detail: 'Invalid or expired authentication token' })
    await expect(jobsApi.list()).rejects.toBeTruthy()
    expect(tokenStore.get()).toBeNull()
    expect(handler).toHaveBeenCalledOnce()
  })

  it('does not log out on a failed login attempt', async () => {
    const handler = vi.fn()
    setUnauthorizedHandler(handler)
    fakeAdapter(401, { detail: 'Incorrect email or password' })
    await expect(api.post('/api/auth/login', {})).rejects.toBeTruthy()
    expect(handler).not.toHaveBeenCalled()
  })
})

describe('errorMessage', () => {
  it('uses the API detail string', () => {
    expect(errorMessage({ response: { data: { detail: 'Job not found' } } })).toBe('Job not found')
  })
  it('joins validation error lists', () => {
    const err = { response: { data: { detail: [{ msg: 'too short' }, { message: 'required' }] } } }
    expect(errorMessage(err)).toBe('too short; required')
  })
  it('explains network failures and timeouts', () => {
    expect(errorMessage({ message: 'Network Error' })).toMatch(/Cannot reach the server/)
    expect(errorMessage({ code: 'ECONNABORTED' })).toBe('The request timed out')
  })
  it('falls back to a default', () => {
    expect(errorMessage({}, 'Nope')).toBe('Nope')
  })
})
