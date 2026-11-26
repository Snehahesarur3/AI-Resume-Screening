import { Info } from 'lucide-react'
import { ScoreBar } from './ui'

const COMPONENTS = [
  ['required_skill_score', 'required_skills', 'Required skills'],
  ['semantic_score', 'semantic', 'Semantic similarity'],
  ['experience_score', 'experience', 'Relevant experience'],
  ['education_score', 'education', 'Education'],
  ['preferred_skill_score', 'preferred_skills', 'Preferred skills'],
]

export default function ScoreBreakdown({ analysis }) {
  return (
    <div className="space-y-3.5">
      {COMPONENTS.map(([scoreKey, weightKey, label]) => (
        <div key={scoreKey}>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-slate-700">{label}</span>
            <span className="text-xs text-slate-500">weight {Math.round((analysis.weights?.[weightKey] ?? 0) * 100)}%</span>
          </div>
          <ScoreBar score={analysis[scoreKey]} />
        </div>
      ))}
      <div className="pt-2 border-t border-slate-100">
        <div className="flex justify-between text-sm mb-1">
          <span className="text-slate-500 flex items-center gap-1"><Info className="h-3.5 w-3.5" />TF-IDF baseline (reference only)</span>
        </div>
        <ScoreBar score={analysis.tfidf_score} size="sm" />
        <p className="mt-2 text-xs text-slate-500">
          Semantic method: {analysis.semantic_method === 'sentence_transformer' ? 'Sentence-Transformer embeddings' : 'TF-IDF fallback (embedding model unavailable)'}
        </p>
      </div>
    </div>
  )
}
