import { useEffect, useState } from 'react'
import { approveRequest, denyRequest, listRequests } from '../api'

export default function AccessRequests() {
  const [items, setItems] = useState([])
  const [roles, setRoles] = useState({})
  const [msg, setMsg] = useState('')
  const load = () => listRequests().then(setItems).catch((e) => setMsg(e.message))
  useEffect(() => { load() }, [])

  async function run(task) {
    setMsg('')
    try { await task(); await load() } catch (e) { setMsg(e.message) }
  }

  if (!items.length && !msg) return null
  return (
    <section className="space-y-3">
      <h2 className="font-head font-semibold">Access requests</h2>
      <p className="text-sm text-muted">People who signed in with Google but aren't set up yet. Approve to give them access.</p>
      {items.length > 0 && (
        <div className="divide-y divide-line rounded-xl border border-line bg-card">
          {items.map((r) => (
            <div key={r.email} className="flex flex-wrap items-center gap-3 p-4 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{r.email}</p>
                <p className="text-xs text-muted">Requested {r.requested}</p>
              </div>
              <select className="rounded-md border border-line bg-bg px-2 py-1"
                value={roles[r.email] || 'employee'}
                onChange={(e) => setRoles({ ...roles, [r.email]: e.target.value })}>
                <option value="employee">Employee</option>
                <option value="hr">HR</option>
              </select>
              <button className="rounded-md bg-accent px-3 py-1 text-on"
                onClick={() => run(() => approveRequest(r.email, roles[r.email] || 'employee'))}>Approve</button>
              <button className="rounded-md border border-line px-3 py-1"
                onClick={() => run(() => denyRequest(r.email))}>Deny</button>
            </div>
          ))}
        </div>
      )}
      {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
    </section>
  )
}
