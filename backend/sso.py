"""Google sign-in. Known users get in; new users send a request that HR approves."""
import base64, hmac, json, secrets, threading, time, urllib.parse, urllib.request
from typing import Literal
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import RedirectResponse
from pydantic import BaseModel
from auth import _sign, hr_only, issue, load_users, save_users
from config import settings

router = APIRouter(prefix="/api/auth/google")
access = APIRouter(prefix="/api/access-requests")
AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth"
TOKEN_URL = "https://oauth2.googleapis.com/token"
USERINFO_URL = "https://openidconnect.googleapis.com/v1/userinfo"
REDIRECT = f"{settings.api_base}/api/auth/google/callback"
PENDING = settings.users_file.parent / "access_requests.json"
_lock = threading.Lock()

def load_pending():
    try:
        return json.loads(PENDING.read_text())
    except FileNotFoundError:
        return {}

def save_pending(pending):
    PENDING.parent.mkdir(parents=True, exist_ok=True)
    PENDING.write_text(json.dumps(pending, indent=2))

def _configured():
    if not (settings.google_client_id and settings.google_client_secret):
        raise HTTPException(503, "Google sign-in is not configured.")

def _make_state():
    body = base64.urlsafe_b64encode(json.dumps({"n": secrets.token_urlsafe(16), "x": time.time() + 600}).encode()).decode()
    return f"{body}.{_sign('state:' + body)}"

def _state_ok(state):
    try:
        body, _, sig = state.partition(".")
        if not hmac.compare_digest(sig, _sign("state:" + body)):
            return False
        return json.loads(base64.urlsafe_b64decode(body))["x"] > time.time()
    except Exception:
        return False

def _notice(message):
    return RedirectResponse(f"{settings.frontend_url}/#sso_error={urllib.parse.quote(message)}")

@router.get("/start")
def start():
    _configured()
    query = urllib.parse.urlencode({
        "client_id": settings.google_client_id, "redirect_uri": REDIRECT,
        "response_type": "code", "scope": "openid email profile",
        "state": _make_state(), "prompt": "select_account",
    })
    return RedirectResponse(f"{AUTH_URL}?{query}")

@router.get("/callback")
def callback(code: str = "", state: str = "", error: str = ""):
    if error or not code:
        return _notice("Google sign-in was cancelled.")
    if not _state_ok(state):
        return _notice("Sign-in expired. Please try again.")
    try:
        form = urllib.parse.urlencode({
            "code": code, "client_id": settings.google_client_id,
            "client_secret": settings.google_client_secret, "redirect_uri": REDIRECT,
            "grant_type": "authorization_code",
        }).encode()
        with urllib.request.urlopen(urllib.request.Request(TOKEN_URL, data=form), timeout=10) as r:
            access_token = json.load(r)["access_token"]
        req = urllib.request.Request(USERINFO_URL, headers={"Authorization": f"Bearer {access_token}"})
        with urllib.request.urlopen(req, timeout=10) as r:
            info = json.load(r)
    except Exception:
        return _notice("Could not reach Google. Please try again.")
    email = str(info.get("email", "")).strip().lower()
    if not info.get("email_verified"):
        return _notice("Your Google email is not verified.")
    users = load_users()
    if email in users:
        return RedirectResponse(f"{settings.frontend_url}/#sso={issue(email, users[email]['role'])}")
    with _lock:
        pending = load_pending()
        if email not in pending:
            pending[email] = {"requested": time.strftime("%Y-%m-%d %H:%M")}
            save_pending(pending)
    return _notice("Your access request was sent to HR. You can sign in once HR approves it.")

class Approve(BaseModel):
    role: Literal["hr", "employee"]

@access.get("")
def list_requests(user=Depends(hr_only)):
    return [{"email": e, "requested": r["requested"]} for e, r in sorted(load_pending().items())]

@access.post("/{email}/approve")
def approve(email: str, body: Approve, user=Depends(hr_only)):
    email = email.strip().lower()
    with _lock:
        pending = load_pending()
        if email not in pending:
            raise HTTPException(404, "No pending request for that email.")
        users = load_users()
        users[email] = {"role": body.role}  # Google sign-in only, no password
        save_users(users)
        pending.pop(email)
        save_pending(pending)
    return {"approved": email}

@access.post("/{email}/deny")
def deny(email: str, user=Depends(hr_only)):
    email = email.strip().lower()
    with _lock:
        pending = load_pending()
        pending.pop(email, None)
        save_pending(pending)
    return {"denied": email}
