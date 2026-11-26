import { Outlet } from 'react-router-dom'
import { CheckCircle2, ScanSearch } from 'lucide-react'

export default function AuthLayout() {
  return (
    <div className="min-h-full grid lg:grid-cols-2">
      <div className="hidden lg:flex flex-col justify-between bg-navy-900 p-12 text-white">
        <div className="flex items-center gap-2.5">
          <div className="rounded-lg bg-brand-600 p-2"><ScanSearch className="h-6 w-6" /></div>
          <span className="text-lg font-semibold">TalentLens</span>
        </div>
        <div>
          <h1 className="text-3xl font-semibold leading-tight">AI-assisted resume screening that keeps recruiters in control.</h1>
          <ul className="mt-8 space-y-3 text-slate-300">
            {['Parse PDF & DOCX resumes in bulk', 'Explainable match scores with matched and missing skills',
              'Semantic matching with Sentence Transformers', 'No protected characteristics used in scoring'].map((t) => (
              <li key={t} className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-brand-500" />{t}</li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-slate-500">Scores assist review — final hiring decisions are always made by people.</p>
      </div>
      <div className="flex items-center justify-center p-6 sm:p-12 bg-white">
        <div className="w-full max-w-md"><Outlet /></div>
      </div>
    </div>
  )
}
