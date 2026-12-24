import { useEffect, useRef, useState } from 'react'
import { Menu, Send } from 'lucide-react'
import { ask, getConfig, removeDocument, getDocuments, getSession, setSession as saveSession, uploadPdf } from './api'
import Login from './components/Login'
import Dashboard from './components/Dashboard'
import UsersPanel from './components/UsersPanel'
import AnswerCard from './components/AnswerCard'
import Sidebar from './components/Sidebar'
import SourceDrawer from './components/SourceDrawer'

const SAMPLES = [
  'How many days of annual and sick leave do employees get?',
  'What is the reimbursement limit for WFH equipment?',
  'What is the procedure for reporting a security incident?',
  'Who won the Cricket World Cup last year?',
]
const STAGES = { searching: 'Searching handbooks…', reranking: 'Reranking clauses…', generating: 'Generating cited answer…' }

export default function App() {
  const [docs, setDocs] = useState([])
  const [input, setInput] = useState('')
  const [question, setQuestion] = useState('')
  const [stage, setStage] = useState('')
  const [result, setResult] = useState(null)
  const [error, setError] = useState('')
  const [active, setActive] = useState(null)
  const [settings, setSettings] = useState({ hybrid: true, rerank: true, threshold: 0.3 })
  const [dark, setDark] = useState(() => localStorage.getItem('pp_theme') === 'dark')
  const [menu, setMenu] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState('')
  const request = useRef(null)
  const [session, setSessionState] = useState(getSession)
  const [loginNotice, setLoginNotice] = useState('')
  const [config, setConfig] = useState(null)
  const [usersOpen, setUsersOpen] = useState(false)
  const [history, setHistory] = useState([])
  useEffect(() => {
    if (!result?.id) return
    setHistory((h) => [{ q: question, result }, ...h.filter((x) => x.result.id !== result.id)].slice(0, 10))
  }, [result])
  function pick(item) {
    setQuestion(item.q); setResult(item.result); setActive(null); setError(''); setMenu(false)
  }
  const appName = config?.app_name || 'Policy Assistant'
  useEffect(() => { document.title = appName }, [appName])
  // Google sign-in returns here with the result in the URL fragment.
  useEffect(() => {
    if (!location.hash.startsWith('#sso')) return
    const params = new URLSearchParams(location.hash.slice(1))
    window.history.replaceState(null, '', location.pathname)
    if (params.get('sso_error')) return setLoginNotice(params.get('sso_error'))
    try {
      const token = params.get('sso')
      const body = token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')
      const claims = JSON.parse(atob(body))
      const s = { token, email: claims.e, role: claims.r }
      saveSession(s); setSessionState(s)
    } catch { setLoginNotice('Google sign-in failed. Please try again.') }
  }, [])

  const loadDocs = () => getDocuments().then(setDocs).catch((e) => setNotice(e.message))
  useEffect(() => { getConfig().then(setConfig).catch(() => {}) }, [])
  useEffect(() => { if (session) loadDocs() }, [session])
  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    localStorage.setItem('pp_theme', dark ? 'dark' : 'light')
  }, [dark])

  function reset() {
    request.current?.abort()
    setQuestion(''); setInput(''); setStage(''); setResult(null); setError(''); setActive(null); setMenu(false)
  }

  function signOut() {
    reset(); saveSession(null); setSessionState(null); setDocs([]); setHistory([])
  }

  async function removePolicy(name) {
    if (!window.confirm(`Remove ${name}? It will no longer be searchable.`)) return
    try { await removeDocument(name); setNotice(`Removed ${name}`); await loadDocs() } catch (e) { setNotice(e.message) }
  }

  async function send(text) {
    const q = text.trim()
    if (q.length < 3 || stage) return
    request.current = new AbortController()
    setQuestion(q); setInput(''); setResult(null); setError(''); setActive(null); setStage('searching')
    let finished = false
    try {
      await ask({ question: q, hybrid: settings.hybrid, rerank: settings.rerank, threshold: settings.rerank ? settings.threshold : null }, (event) => {
        if (event.stage === 'done') { finished = true; setResult(event) }
        else if (event.stage === 'error') {
          finished = true
          setError(event.message.includes('503') ? 'The AI model is busy (error 503). Wait a minute, then try again.' : event.message)
        } else setStage(event.stage)
      }, request.current.signal)
      if (!finished) setError('The connection closed early. Try again.')
    } catch (e) {
      if (e.name === 'AbortError') return
      setError(e.message)
    }
    setStage('')
  }

  async function upload(file) {
    setUploading(true); setNotice('')
    try { await uploadPdf(file); await loadDocs(); setNotice(`Indexed ${file.name}`) }
    catch (e) { setNotice(e.message) }
    setUploading(false)
  }

  const open = active !== null && result
  if (!session) return <Login appName={appName} provider={config?.provider} googleSso={config?.google_sso} notice={loginNotice} onLogin={(s) => { saveSession(s); setSessionState(s) }} />
  return (
    <div className={`min-h-screen md:pl-[260px] ${open ? 'xl:pr-[340px]' : ''}`}>
      <button className="fixed right-3 top-3 z-40 rounded-md border border-line bg-card p-2 md:hidden" onClick={() => setMenu(!menu)} aria-label="Menu"><Menu className="size-4" /></button>
      <Sidebar {...{ docs, settings, setSettings, uploading, notice, dark, setDark, session, appName }} onSignOut={signOut} onRemove={removePolicy} onUsers={() => setUsersOpen(true)} history={history} onPick={pick} open={menu} onNew={reset} onUpload={upload} />

      <main className="mx-auto flex min-h-screen max-w-[820px] flex-col px-8 pt-10">
        <div className="flex-1 space-y-6 pb-8">
          {!question && session.role === 'hr' ? <Dashboard docs={docs} onRemove={removePolicy} /> : !question ? (
            <div className="pt-[12vh]">
              <h1 className="font-head text-3xl font-bold tracking-tight">Ask your company handbook</h1>
              <p className="mt-2 text-muted">Answers come from your policy PDFs, with the page cited.</p>
              <div className="mt-8 grid gap-3 sm:grid-cols-2">
                {SAMPLES.map((s) => (
                  <button key={s} onClick={() => send(s)} className="rounded-xl border border-line bg-card p-4 text-left text-sm hover:border-accent">{s}</button>
                ))}
              </div>
            </div>
          ) : <h1 className="font-head text-xl font-semibold tracking-tight">{question}</h1>}

          {stage && (
            <div role="status" className="space-y-3 rounded-xl border border-line bg-card p-6">
              <p className="text-sm text-muted">{STAGES[stage]}</p>
              {['w-full', 'w-11/12', 'w-2/3'].map((w) => <div key={w} className={`h-3 rounded bg-line motion-safe:animate-pulse ${w}`} />)}
            </div>
          )}
          {error && (
            <div role="alert" className="rounded-xl bg-[#FEF3C7] p-4 text-sm text-[#92400E]">
              {error} <button className="font-semibold underline" onClick={() => send(question)}>Try again</button>
            </div>
          )}
          {result && <AnswerCard result={result} onCite={setActive} />}
        </div>

        {session.role !== 'hr' && <div className="sticky bottom-0 bg-bg pb-6 pt-2">
          <div className="flex items-end gap-2 rounded-2xl border border-line bg-card p-2 shadow-md focus-within:border-accent">
            <textarea rows="1" value={input} maxLength={1000} aria-label="Question" placeholder="Ask about leave, expenses, security…"
              className="flex-1 resize-none bg-transparent px-2 py-2 outline-none" onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(input) } }} />
            <span className="hidden pb-2.5 font-mono text-xs text-muted sm:block">Enter to send</span>
            <button onClick={() => send(input)} disabled={!!stage || input.trim().length < 3} className="flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-sm font-medium text-on"><Send className="size-4" />Send</button>
          </div>
          <p className="mt-2 text-center text-xs text-muted">PolicyPilot is a guide, not an official decision. Confirm important matters with HR. Answers are written by {config?.provider || 'an AI service'}, which receives the matching policy text.</p>
        </div>}
      </main>

      {usersOpen && <UsersPanel me={session.email} onClose={() => setUsersOpen(false)} />}
      {open && <SourceDrawer sources={result.sources} active={active} onSelect={setActive} onClose={() => setActive(null)} />}
    </div>
  )
}
