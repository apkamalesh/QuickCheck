import { useEffect, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { getInsights } from '../api'
import AccessRequests from './AccessRequests'

const card = 'rounded-xl border border-line bg-card p-5'
const badge = 'rounded-md px-2 py-0.5 text-xs font-medium'

export default function Dashboard({ docs, onRemove }) {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    getInsights().then(setData).catch((e) => setError(e.message))
  }, [docs])

  const votes = data ? data.helpful + data.not_helpful : 0
  const helpfulRate = votes ? `${Math.round((100 * data.helpful) / votes)}%` : '—'
  const due = docs.filter((d) => d.review_due).length
  const stats = [
    ['Questions asked', data ? data.total : '—'],
    ['Not answered', data ? data.refused : '—'],
    ['Found helpful', helpfulRate],
    ['Policies due for review', docs.length ? due : '—'],
  ]

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-head text-2xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1 text-muted">How employees use the assistant, and which policies need attention.</p>
      </div>
      {error && <p role="alert" className="rounded-lg bg-[#FEF3C7] p-3 text-sm text-[#92400E]">{error}</p>}

      <AccessRequests />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className={card}>
            <p className="font-mono text-2xl">{value}</p>
            <p className="mt-1 text-xs text-muted">{label}</p>
          </div>
        ))}
      </div>

      <section className="space-y-3">
        <h2 className="font-head font-semibold">Policies</h2>
        {docs.length === 0 && <p className="text-sm text-muted">No policies yet. Upload a PDF from the sidebar.</p>}
        <div className="divide-y divide-line rounded-xl border border-line bg-card">
          {docs.map((d) => (
            <div key={d.filename} className="flex items-center gap-4 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium" title={d.title}>{d.filename}</p>
                <p className="text-xs text-muted">{d.department} · {d.pages} pages · updated {d.updated}</p>
              </div>
              {d.review_due
                ? <span className={`${badge} bg-[#FEF3C7] text-[#92400E]`}>Review due</span>
                : <span className={`${badge} bg-[#ECFDF5] text-[#065F46]`}>Current</span>}
              <button onClick={() => onRemove(d.filename)} className="text-muted hover:text-ink" aria-label={`Remove ${d.filename}`}>
                <Trash2 className="size-4" />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="font-head font-semibold">Questions not answered</h2>
        <p className="text-sm text-muted">These may show a missing or unclear policy. Upload or update a policy to cover them.</p>
        {data && data.top_refused.length === 0 && <p className="text-sm text-muted">None yet.</p>}
        {data && data.top_refused.length > 0 && (
          <ul className={`${card} divide-y divide-line p-0 text-sm`}>
            {data.top_refused.map((r) => (
              <li key={r.question} className="flex justify-between gap-3 px-5 py-3">
                <span>{r.question}</span>
                <span className="font-mono text-xs text-muted">×{r.count}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
