import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { getInsights } from '../api'

export default function InsightsPanel({ onClose }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { getInsights().then(setData).catch((e) => setError(e.message)) }, [])

  const stats = data && [
    ['Questions asked', data.total],
    ['Not answered', data.refused],
    ['Marked helpful', data.helpful],
    ['Marked not helpful', data.not_helpful],
  ]

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Insights">
      <div className="max-h-full w-full max-w-lg space-y-5 overflow-y-auto rounded-xl border border-line bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-head text-lg font-semibold">Insights</h2>
          <button onClick={onClose} aria-label="Close"><X className="size-4" /></button>
        </div>
        {error && <p role="alert" className="text-sm text-[#92400E]">{error}</p>}
        {!data && !error && <p className="text-sm text-muted">Loading…</p>}
        {data && (
          <>
            <div className="grid grid-cols-2 gap-3">
              {stats.map(([label, value]) => (
                <div key={label} className="rounded-lg border border-line p-3">
                  <p className="font-mono text-xl">{value}</p>
                  <p className="text-xs text-muted">{label}</p>
                </div>
              ))}
            </div>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">Questions not answered</h3>
              <p className="text-xs text-muted">These show where a policy may be missing or worded differently.</p>
              {data.top_refused.length === 0 && <p className="text-sm text-muted">None yet.</p>}
              <ul className="divide-y divide-line text-sm">
                {data.top_refused.map((r) => (
                  <li key={r.question} className="flex justify-between gap-3 py-2">
                    <span>{r.question}</span>
                    <span className="font-mono text-xs text-muted">×{r.count}</span>
                  </li>
                ))}
              </ul>
            </div>
          </>
        )}
      </div>
    </div>
  )
}
