import { useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { AlertTriangle, CheckCircle2, Copy, FileText, Trophy, UploadCloud, X, XCircle } from 'lucide-react'
import { errorMessage, jobsApi, resumesApi } from '../services/api'
import { useApi } from '../hooks/useApi'
import { Card, ErrorAlert, Field, PageHeader, ScoreBar, Spinner, Table } from '../components/ui'
import { formatBytes } from '../utils/format'

const MAX_MB = 5
const ACCEPT = '.pdf,.docx'

export default function ResumeUpload() {
  const [params] = useSearchParams()
  const [jobId, setJobId] = useState(params.get('job') || '')
  const [files, setFiles] = useState([])
  const [drag, setDrag] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [results, setResults] = useState(null)
  const inputRef = useRef(null)
  const jobs = useApi(() => jobsApi.list({ page_size: 100 }), [])

  const addFiles = (list) => {
    setError('')
    const incoming = Array.from(list)
    const rejected = incoming.filter((f) => !/\.(pdf|docx)$/i.test(f.name) || f.size > MAX_MB * 1024 * 1024)
    if (rejected.length) setError(`${rejected.length} file(s) skipped — only PDF/DOCX up to ${MAX_MB} MB are accepted.`)
    const ok = incoming.filter((f) => !rejected.includes(f))
    setFiles((prev) => {
      const seen = new Set(prev.map((f) => f.name + f.size))
      return [...prev, ...ok.filter((f) => !seen.has(f.name + f.size))].slice(0, 50)
    })
  }

  const upload = async () => {
    setBusy(true)
    setError('')
    setProgress(0)
    try {
      const res = await resumesApi.upload(files, jobId || null, setProgress)
      setResults(res)
      setFiles([])
    } catch (e) {
      setError(errorMessage(e, 'Upload failed'))
    } finally {
      setBusy(false)
    }
  }

  const icons = {
    created: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
    duplicate: <Copy className="h-4 w-4 text-amber-600" />,
    failed: <XCircle className="h-4 w-4 text-red-600" />,
  }

  return (
    <>
      <PageHeader title="Upload resumes" subtitle="Bulk-upload PDF or DOCX resumes. Each file is parsed, de-duplicated and — if a job is selected — scored against it." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files) }}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && inputRef.current?.click()}
            role="button" tabIndex={0}
            className={`card border-2 border-dashed p-10 text-center cursor-pointer transition ${drag ? 'border-brand-500 bg-brand-50' : 'border-slate-300 hover:border-brand-400'}`}>
            <UploadCloud className="mx-auto h-10 w-10 text-brand-500" />
            <p className="mt-3 font-medium text-slate-800">Drop resumes here or click to browse</p>
            <p className="text-sm text-slate-500">PDF or DOCX · up to {MAX_MB} MB each · max 50 files</p>
            <input ref={inputRef} type="file" accept={ACCEPT} multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = '' }} />
          </div>
          <ErrorAlert message={error} />
          {files.length > 0 && (
            <Card title={`${files.length} file(s) ready`} bodyClass="p-0"
              actions={<button className="text-xs text-slate-500 hover:text-red-600" onClick={() => setFiles([])}>Clear all</button>}>
              <ul className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
                {files.map((f) => (
                  <li key={f.name + f.size} className="flex items-center gap-3 px-5 py-2.5">
                    <FileText className="h-4 w-4 text-slate-400" />
                    <span className="flex-1 truncate text-sm">{f.name}</span>
                    <span className="text-xs text-slate-500">{formatBytes(f.size)}</span>
                    <button onClick={() => setFiles(files.filter((x) => x !== f))} className="text-slate-400 hover:text-red-600" aria-label={`Remove ${f.name}`}><X className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
        <Card title="Screening options">
          <Field label="Score against job (optional)" hint="Creates applications and AI match scores for this job.">
            <select className="input" value={jobId} onChange={(e) => setJobId(e.target.value)}>
              <option value="">— Just add to candidate pool —</option>
              {jobs.data?.items?.map((j) => <option key={j.id} value={j.id}>{j.title} ({j.status})</option>)}
            </select>
          </Field>
          <button className="btn-primary w-full mt-5" disabled={!files.length || busy} onClick={upload}>
            {busy ? <><Spinner className="h-4 w-4 text-white" />{progress < 100 ? `Uploading ${progress}%` : 'Parsing & scoring…'}</> : <><UploadCloud className="h-4 w-4" />Upload {files.length || ''} resume{files.length === 1 ? '' : 's'}</>}
          </button>
          {busy && progress >= 100 && <p className="mt-2 text-xs text-slate-500">AI analysis can take a few seconds per resume.</p>}
        </Card>
      </div>

      {results && (
        <Card title="Upload results" className="mt-6" bodyClass="p-0"
          actions={jobId && <Link to={`/jobs/${jobId}/rankings`} className="btn-primary btn-sm"><Trophy className="h-4 w-4" />View rankings</Link>}>
          <Table>
            <thead><tr><th className="table-th">File</th><th className="table-th">Result</th><th className="table-th">Candidate</th><th className="table-th">Score</th><th className="table-th">Notes</th></tr></thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td className="table-td max-w-[200px] truncate">{r.filename}</td>
                  <td className="table-td"><span className="inline-flex items-center gap-1.5 capitalize">{icons[r.status]}{r.status}</span></td>
                  <td className="table-td">{r.candidate_id ? <Link className="text-brand-600 hover:underline" to={`/candidates/${r.candidate_id}`}>{r.candidate_name || 'Unnamed — review'}</Link> : '—'}</td>
                  <td className="table-td">{r.overall_score != null ? <ScoreBar score={r.overall_score} size="sm" /> : '—'}</td>
                  <td className="table-td text-xs text-slate-500">
                    {r.message}
                    {r.uncertain_fields?.length > 0 && <span className="flex items-center gap-1 text-amber-700 mt-0.5"><AlertTriangle className="h-3 w-3" />Check: {r.uncertain_fields.join(', ')}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </Table>
        </Card>
      )}
    </>
  )
}
