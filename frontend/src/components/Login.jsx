import { useState } from 'react'
import { Compass } from 'lucide-react'
import { googleLoginUrl, login } from '../api'

const field = 'w-full rounded-lg border border-line bg-bg px-3 py-2 outline-none focus:border-accent'

export default function Login({ onLogin, provider, appName, googleSso, notice }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState(sessionStorage.getItem('pp_notice') || '')
  const [busy, setBusy] = useState(false)
  const shown = error || notice

  async function submit(e) {
    e.preventDefault()
    setBusy(true); setError(''); sessionStorage.removeItem('pp_notice')
    try { onLogin(await login(email, password)) } catch (err) { setError(err.message); setBusy(false) }
  }

  return (
    <div className="flex min-h-screen items-center justify-center p-6">
      <form onSubmit={submit} className="w-full max-w-sm space-y-4 rounded-xl border border-line bg-card p-8">
        <h1 className="flex items-center gap-2 font-head text-2xl font-bold tracking-tight"><Compass className="size-6 text-accent" />{appName}</h1>
        <p className="text-sm text-muted">Sign in with your work account to ask about company policies.</p>
        
        <label className="block text-sm font-medium">Email
          <input className={`${field} mt-1`} type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="block text-sm font-medium">Password
          <input className={`${field} mt-1`} type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        {googleSso && (
          <>
            <a href={googleLoginUrl} className="block w-full rounded-lg border border-line py-2 text-center text-sm font-medium hover:border-accent">Sign in with Google</a>
            <p className="text-center text-xs text-muted">or use email and password</p>
          </>
        )}
        {shown && <p role="alert" className="rounded-lg bg-[#FEF3C7] p-3 text-sm text-[#92400E]">{shown}</p>}
        <button disabled={busy} className="w-full rounded-lg bg-accent py-2 text-sm font-medium text-on">{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="text-xs text-muted">Your questions and the matching policy text are sent to {provider || 'an AI service'} to write answers.</p>
      </form>
    </div>
  )
}
