const KEY = 'pp_session'
export const getSession = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) } catch { return null } }
export const setSession = (s) => (s ? sessionStorage.setItem(KEY, JSON.stringify(s)) : sessionStorage.removeItem(KEY))

const detail = async (res, fallback) => {
  const d = (await res.json().catch(() => ({}))).detail
  return typeof d === 'string' ? d : fallback
}

async function call(path, options = {}) {
  const session = getSession()
  const headers = { ...options.headers, ...(session && { Authorization: `Bearer ${session.token}` }) }
  const res = await fetch(path, { ...options, headers })
  if (res.status === 401 && session) {
    setSession(null)
    sessionStorage.setItem('pp_notice', await detail(res, 'Your session ended. Sign in again.'))
    location.reload()
  }
  return res
}

export const getConfig = () => fetch('/api/config').then((r) => r.json())

export async function login(email, password) {
  const res = await fetch('/api/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }),
  })
  if (!res.ok) throw new Error(await detail(res, 'Could not sign in.'))
  return res.json()
}

export async function getDocuments() {
  const res = await call('/api/documents')
  if (!res.ok) throw new Error('Could not load policies. Is the backend running?')
  return res.json()
}

export async function uploadPdf(file) {
  const body = new FormData()
  body.append('file', file)
  const res = await call('/api/upload', { method: 'POST', body })
  if (!res.ok) throw new Error(await detail(res, 'Upload failed.'))
}

// The backend sends one JSON event per line.
export async function ask(payload, onEvent, signal) {
  const res = await call('/api/query', {
    method: 'POST', signal, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
  })
  if (!res.ok) throw new Error(await detail(res, `Request failed (${res.status}).`))
  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let buffer = ''
  for (;;) {
    const { value, done } = await reader.read()
    if (done) return
    const lines = (buffer + value).split('\n')
    buffer = lines.pop()
    lines.filter(Boolean).forEach((line) => onEvent(JSON.parse(line)))
  }
}

async function send(path, method, body) {
  const res = await call(path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body && JSON.stringify(body) })
  if (!res.ok) throw new Error(await detail(res, 'Something went wrong.'))
  return res.json()
}
export const removeDocument = (name) => send(`/api/documents/${encodeURIComponent(name)}`, 'DELETE')
export const listUsers = () => send('/api/users', 'GET')
export const saveUser = (email, password, role) => send('/api/users', 'POST', { email, password, role })
export const removeUser = (email) => send(`/api/users/${encodeURIComponent(email)}`, 'DELETE')

export const sendFeedback = (id, helpful) => send('/api/feedback', 'POST', { id, helpful })
export const getInsights = () => send('/api/insights', 'GET')

export const googleLoginUrl = '/api/auth/google/start'

export const listRequests = () => send('/api/access-requests', 'GET')
export const approveRequest = (email, role) => send(`/api/access-requests/${encodeURIComponent(email)}/approve`, 'POST', { role })
export const denyRequest = (email) => send(`/api/access-requests/${encodeURIComponent(email)}/deny`, 'POST')
