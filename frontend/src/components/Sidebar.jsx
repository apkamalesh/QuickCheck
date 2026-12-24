import { Compass, FileText, LogOut, Moon, Plus, Sun, BarChart3, Trash2, Upload, Users } from 'lucide-react'

function Toggle({ label, checked, onChange }) {
  return (
    <label className="flex items-center justify-between text-sm">
      {label}
      <input type="checkbox" className="size-4 accent-accent" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

export default function Sidebar({ docs, settings, setSettings, onNew, onUpload, uploading, notice, dark, setDark, open, session, onSignOut, appName, onRemove, onUsers, onInsights, history, onPick }) {
  const set = (key) => (value) => setSettings({ ...settings, [key]: value })
  return (
    <aside className={`${open ? 'flex' : 'hidden'} md:flex fixed inset-y-0 left-0 z-30 w-[260px] flex-col gap-6 border-r border-line bg-card p-4 overflow-y-auto`}>
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2 font-head text-lg font-bold tracking-tight"><Compass className="size-5 text-accent" />{appName}</span>
        <button onClick={() => setDark(!dark)} aria-label="Toggle dark mode">{dark ? <Sun className="size-4" /> : <Moon className="size-4" />}</button>
      </div>
      {history.length > 0 && (
        <section className="space-y-1">
          <h2 className="mb-1 text-sm font-semibold">Recent</h2>
          {history.map((h) => (
            <button key={h.result.id} onClick={() => onPick(h)} title={h.q}
              className="block w-full truncate rounded-md px-2 py-1 text-left text-sm text-muted hover:bg-bg hover:text-ink">{h.q}</button>
          ))}
        </section>
      )}

      <section className="space-y-2">
        <h2 className="text-sm font-semibold">Policies</h2>
        {docs.map((d) => (
          <div key={d.filename} className="flex gap-2 text-sm">
            <FileText className="mt-0.5 size-4 shrink-0 text-muted" />
            <div className="min-w-0 flex-1">
              <p className="truncate" title={d.title}>{d.filename}</p>
              <p className="text-xs text-muted">{d.pages} pages, {d.department}</p>
            </div>
            {session.role === 'hr' && <button className="shrink-0 self-start text-muted hover:text-ink" onClick={() => onRemove(d.filename)} aria-label={`Remove ${d.filename}`}><Trash2 className="size-4" /></button>}
          </div>
        ))}
        {session.role === 'hr' && <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line py-2 text-sm text-muted focus-within:outline-2">
          <Upload className="size-4" />{uploading ? 'Indexing…' : 'Upload PDF'}
          <input type="file" accept=".pdf" className="sr-only" disabled={uploading}
            onChange={(e) => { if (e.target.files[0]) onUpload(e.target.files[0]); e.target.value = '' }} />
        </label>}
        {notice && <p role="status" className="text-xs text-muted">{notice}</p>}
      </section>

      {session.role === 'hr' ? <section className="mt-auto space-y-3">
        <h2 className="text-sm font-semibold">Retrieval</h2>
        <Toggle label="Hybrid search" checked={settings.hybrid} onChange={set('hybrid')} />
        <Toggle label="Reranker" checked={settings.rerank} onChange={set('rerank')} />
        <label className="block text-sm">
          <span className="flex justify-between">Confidence threshold<span className="font-mono">{settings.rerank ? settings.threshold.toFixed(2) : 'auto'}</span></span>
          <input type="range" min="0" max="0.9" step="0.05" className="w-full accent-accent" disabled={!settings.rerank}
            value={settings.threshold} onChange={(e) => set('threshold')(Number(e.target.value))} />
        </label>
      </section> : <div className="mt-auto" />}
      <div className="border-t border-line pt-3 text-sm">
        <p className="truncate text-muted" title={session.email}>{session.email}</p>
        {session.role === 'hr' && <button className="mt-1 mb-2 flex items-center gap-1.5 font-medium" onClick={onUsers}><Users className="size-4" />Manage users</button>}
        <button className="mt-1 flex items-center gap-1.5 font-medium" onClick={onSignOut}><LogOut className="size-4" />Sign out</button>
      </div>
    </aside>
  )
}
