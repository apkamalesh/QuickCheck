import { useEffect, useRef } from 'react'
import { X } from 'lucide-react'

export default function SourceDrawer({ sources, active, onSelect, onClose }) {
  const ref = useRef(null)
  useEffect(() => { ref.current?.scrollIntoView({ block: 'nearest' }) }, [active])
  return (
    <aside className="fixed inset-y-0 right-0 z-20 w-[340px] max-w-full overflow-y-auto border-l border-line bg-card p-4 shadow-xl xl:shadow-none">
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-head font-semibold">Sources</h2>
        <button onClick={onClose} aria-label="Close sources"><X className="size-4" /></button>
      </div>
      {sources.map((s, i) => (
        <div key={s.id} ref={i === active ? ref : null} onClick={() => onSelect(i)}
          className={`mb-3 rounded-lg border p-3 ${i === active ? 'border-accent ring-1 ring-accent' : 'border-line'}`}>
          <p className="text-sm font-semibold">{i + 1}. {s.policy_title}</p>
          <p className="font-mono text-xs text-muted">{s.filename}, p. {s.page_number}</p>
          <div className="my-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 rounded bg-line"><div className="h-full rounded bg-accent" style={{ width: `${Math.max(0, Math.min(1, s.score)) * 100}%` }} /></div>
            <span className="font-mono text-xs">{s.score.toFixed(2)}</span>
          </div>
          <p className={`whitespace-pre-line text-sm leading-relaxed text-muted ${i === active ? '' : 'line-clamp-3'}`}>{s.text}</p>
        </div>
      ))}
    </aside>
  )
}