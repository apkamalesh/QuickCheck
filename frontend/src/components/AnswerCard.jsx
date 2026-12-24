import { useState } from 'react'
import Markdown from 'react-markdown'
import { Check, Copy, ShieldCheck, ThumbsDown, ThumbsUp, TriangleAlert } from 'lucide-react'
import { sendFeedback } from '../api'

export default function AnswerCard({ result, onCite }) {
  const { answer, sources, metrics } = result
  const refused = metrics.status === 'refused'
  const [rated, setRated] = useState(null)
  const [copied, setCopied] = useState(false)
  // Turn [Policy Title, p. X] into numbered links that match the source list.
  const text = answer.replace(/\[([^\[\]]+), p\. (\d+)\]/g, (all, title, page) => {
    const i = sources.findIndex((s) => s.policy_title === title && s.page_number === Number(page))
    return i < 0 ? all : `[${i + 1}](#cite-${i})`
  })
  const pill = 'mx-0.5 rounded-md bg-[#ECFDF5] px-1.5 font-mono text-xs text-[#065F46]'
  const btn = 'inline-flex items-center gap-1.5 rounded-md border border-line px-2.5 py-1 text-xs hover:border-accent disabled:opacity-100'

  async function rate(helpful) {
    setRated(helpful)
    try { await sendFeedback(result.id, helpful) } catch { setRated(null) }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(answer)
      setCopied(true)
      setTimeout(() => setCopied(false), 1500)
    } catch { /* clipboard blocked by the browser */ }
  }

  return (
    <article className="rounded-xl border border-line bg-card p-6">
      <p className={`mb-4 inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium ${refused ? 'bg-[#FEF3C7] text-[#92400E]' : 'bg-[#ECFDF5] text-[#065F46]'}`}>
        {refused ? <TriangleAlert className="size-3.5" /> : <ShieldCheck className="size-3.5" />}
        {refused ? 'Not answered' : 'Cited answer'}
      </p>
      <div className="prose max-w-[720px]">
        <Markdown components={{ a: ({ href, children }) => href?.startsWith('#cite-')
          ? <button className={pill} onClick={() => onCite(Number(href.slice(6)))} aria-label={`Show source ${children}`}>{children}</button>
          : <span>{children}</span> }}>{text}</Markdown>
      </div>
      {sources.length > 0 && (
        <button className="text-sm text-muted underline" onClick={() => onCite(0)}>{refused ? 'See the closest passages checked' : 'See sources'}</button>
      )}
      <p className="mt-4 flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 font-mono text-xs text-muted">
        <span>Latency {metrics.latency_ms} ms</span><span>Chunks {metrics.chunks}</span>
        <span>Top score {metrics.top_score.toFixed(3)}</span><span>Status {refused ? 'Refused' : 'Cited'}</span>
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className={btn} onClick={copy}>
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}{copied ? 'Copied' : 'Copy answer'}
        </button>
        {result.id && (
          <>
            <span className="ml-2 text-xs text-muted">Was this helpful?</span>
            <button className={btn} disabled={rated !== null} onClick={() => rate(true)} aria-pressed={rated === true}>
              <ThumbsUp className="size-3.5" />{rated === true ? 'Thanks' : 'Yes'}
            </button>
            <button className={btn} disabled={rated !== null} onClick={() => rate(false)} aria-pressed={rated === false}>
              <ThumbsDown className="size-3.5" />{rated === false ? 'Thanks' : 'No'}
            </button>
          </>
        )}
      </div>
    </article>
  )
}
