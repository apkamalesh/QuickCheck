import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { listUsers, removeUser, saveUser } from '../api'

const field = 'w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent'

export default function UsersPanel({ me, onClose }) {
  const [users, setUsers] = useState([])
  const [form, setForm] = useState({ email: '', password: '', role: 'employee' })
  const [msg, setMsg] = useState('')
  const load = () => listUsers().then(setUsers).catch((e) => setMsg(e.message))
  useEffect(() => { load() }, [])

  async function act(task, done) {
    setMsg('')
    try { await task(); setMsg(done); await load() } catch (e) { setMsg(e.message) }
  }
  function submit(e) {
    e.preventDefault()
    if (form.password.length < 10) return setMsg('Password needs at least 10 characters.')
    act(() => saveUser(form.email, form.password, form.role), 'Saved.').then(() => setForm({ ...form, password: '' }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-label="Manage users">
      <div className="max-h-full w-full max-w-md space-y-4 overflow-y-auto rounded-xl border border-line bg-card p-6">
        <div className="flex items-center justify-between">
          <h2 className="font-head text-lg font-semibold">Manage users</h2>
          <button onClick={onClose} aria-label="Close"><X className="size-4" /></button>
        </div>
        <ul className="divide-y divide-line text-sm">
          {users.map((u) => (
            <li key={u.email} className="flex items-center justify-between gap-2 py-2">
              <span className="truncate">{u.email} <span className="font-mono text-xs text-muted">{u.role}</span></span>
              <button disabled={u.email === me} className="text-xs font-medium underline"
                onClick={() => window.confirm(`Remove ${u.email}?`) && act(() => removeUser(u.email), 'Removed.')}>Remove</button>
            </li>
          ))}
        </ul>
        <form onSubmit={submit} className="space-y-3 border-t border-line pt-4">
          <p className="text-sm font-medium">Add a user or reset a password</p>
          <input className={field} type="email" required placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          <input className={field} type="password" required placeholder="Password (10+ characters)" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          <select className={field} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
            <option value="employee">Employee</option><option value="hr">HR</option>
          </select>
          <button className="w-full rounded-lg bg-accent py-2 text-sm font-medium text-on">Save user</button>
        </form>
        {msg && <p role="status" className="text-sm text-muted">{msg}</p>}
      </div>
    </div>
  )
}
