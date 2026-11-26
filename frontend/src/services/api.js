import axios from 'axios'

const TOKEN_KEY = 'rs_token'

export const tokenStore = {
  get: () => localStorage.getItem(TOKEN_KEY),
  set: (t) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '',
  timeout: 120000,
})

api.interceptors.request.use((config) => {
  const token = tokenStore.get()
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

let onUnauthorized = null
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn }

api.interceptors.response.use(
  (res) => res,
  (error) => {
    if (error.response?.status === 401 && !error.config?.url?.includes('/api/auth/login')) {
      tokenStore.clear()
      onUnauthorized?.()
    }
    return Promise.reject(error)
  },
)

/** Human-readable message from an Axios error (never includes tokens). */
export function errorMessage(err, fallback = 'Something went wrong') {
  const detail = err?.response?.data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail)) return detail.map((d) => d.msg || d.message).join('; ')
  if (err?.code === 'ECONNABORTED') return 'The request timed out'
  if (err?.message === 'Network Error') return 'Cannot reach the server. Is the backend running?'
  return fallback
}

const qs = (params) => {
  const sp = new URLSearchParams()
  Object.entries(params || {}).forEach(([k, v]) => {
    if (v === undefined || v === null || v === '') return
    if (Array.isArray(v)) v.forEach((x) => x !== '' && sp.append(k, x))
    else sp.append(k, v)
  })
  const s = sp.toString()
  return s ? `?${s}` : ''
}

const data = (p) => p.then((r) => r.data)

export const authApi = {
  login: (body) => data(api.post('/api/auth/login', body)),
  register: (body) => data(api.post('/api/auth/register', body)),
  me: () => data(api.get('/api/auth/me')),
  updateMe: (body) => data(api.put('/api/auth/me', body)),
}

export const jobsApi = {
  list: (params) => data(api.get(`/api/jobs${qs(params)}`)),
  get: (id) => data(api.get(`/api/jobs/${id}`)),
  create: (body) => data(api.post('/api/jobs', body)),
  update: (id, body) => data(api.put(`/api/jobs/${id}`, body)),
  remove: (id) => data(api.delete(`/api/jobs/${id}`)),
  rankings: (id, params) => data(api.get(`/api/jobs/${id}/rankings${qs(params)}`)),
}

export const resumesApi = {
  upload: (files, jobId, onProgress) => {
    const fd = new FormData()
    files.forEach((f) => fd.append('files', f))
    if (jobId) fd.append('job_id', jobId)
    return data(api.post('/api/resumes/upload', fd, {
      onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      timeout: 600000,
    }))
  },
  list: (params) => data(api.get(`/api/resumes${qs(params)}`)),
  get: (id) => data(api.get(`/api/resumes/${id}`)),
  remove: (id) => data(api.delete(`/api/resumes/${id}`)),
  fileBlob: (id) => api.get(`/api/resumes/${id}/file`, { responseType: 'blob' }).then((r) => r.data),
}

export const analysisApi = {
  get: (resumeId, jobId) => data(api.get(`/api/analysis/${resumeId}/${jobId}`)),
  run: (resumeId, jobId) => data(api.post(`/api/analysis/${resumeId}/${jobId}`)),
}

export const candidatesApi = {
  list: (params) => data(api.get(`/api/candidates${qs(params)}`)),
  me: () => data(api.get('/api/candidates/me')),
  get: (id) => data(api.get(`/api/candidates/${id}`)),
  update: (id, body) => data(api.put(`/api/candidates/${id}`, body)),
}

export const applicationsApi = {
  list: (params) => data(api.get(`/api/applications${qs(params)}`)),
  get: (id) => data(api.get(`/api/applications/${id}`)),
  create: (body) => data(api.post('/api/applications', body)),
  updateStatus: (id, body) => data(api.put(`/api/applications/${id}/status`, body)),
  withdraw: (id) => data(api.delete(`/api/applications/${id}`)),
  feedback: (id) => data(api.get(`/api/applications/${id}/feedback`)),
  addFeedback: (id, body) => data(api.post(`/api/applications/${id}/feedback`, body)),
}

export const interviewsApi = {
  list: (params) => data(api.get(`/api/interviews${qs(params)}`)),
  create: (body) => data(api.post('/api/interviews', body)),
  update: (id, body) => data(api.put(`/api/interviews/${id}`, body)),
  remove: (id) => data(api.delete(`/api/interviews/${id}`)),
}

export const dashboardApi = {
  summary: () => data(api.get('/api/dashboard/summary')),
  analytics: () => data(api.get('/api/dashboard/analytics')),
}

export default api
