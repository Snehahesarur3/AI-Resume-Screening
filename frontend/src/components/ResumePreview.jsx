import { useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { errorMessage, resumesApi } from '../services/api'
import { ErrorAlert, Modal, PageLoader } from './ui'

/** Shows the original PDF (authenticated blob URL) or the extracted text for DOCX. */
export default function ResumePreview({ resume, onClose }) {
  const [url, setUrl] = useState(null)
  const [text, setText] = useState(null)
  const [tab, setTab] = useState(resume?.file_type === 'pdf' ? 'file' : 'text')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (!resume) return undefined
    let objectUrl
    setLoading(true)
    Promise.all([resumesApi.fileBlob(resume.id), resumesApi.get(resume.id)])
      .then(([blob, detail]) => {
        objectUrl = URL.createObjectURL(blob)
        setUrl(objectUrl)
        setText(detail.raw_text || '')
      })
      .catch((e) => setError(errorMessage(e)))
      .finally(() => setLoading(false))
    return () => objectUrl && URL.revokeObjectURL(objectUrl)
  }, [resume])

  return (
    <Modal open={Boolean(resume)} onClose={onClose} title={resume?.original_filename} size="xl"
      footer={url && <a href={url} download={resume.original_filename} className="btn-secondary"><Download className="h-4 w-4" />Download original</a>}>
      <div className="flex gap-1 mb-3">
        {resume?.file_type === 'pdf' && <button className={tab === 'file' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => setTab('file')}>Document</button>}
        <button className={tab === 'text' ? 'btn-primary btn-sm' : 'btn-ghost btn-sm'} onClick={() => setTab('text')}>Extracted text</button>
      </div>
      {loading ? <PageLoader /> : error ? <ErrorAlert message={error} /> : tab === 'file' && url
        ? <iframe title="Resume preview" src={url} className="w-full h-[65vh] rounded-lg border border-slate-200" />
        : <pre className="whitespace-pre-wrap text-xs leading-relaxed bg-slate-50 rounded-lg p-4 max-h-[65vh] overflow-y-auto font-mono text-slate-700">{text || 'No text could be extracted from this file.'}</pre>}
    </Modal>
  )
}
