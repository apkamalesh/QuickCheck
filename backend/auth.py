"""Sign-in with salted scrypt password hashes and signed, expiring tokens (stdlib only)."""
import base64, hashlib, hmac, json, os, time
from fastapi import Depends, Header, HTTPException
from config import settings

def _hash(password, salt):
    return hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1).hex()

def make_user(password):
    salt = os.urandom(16)
    return {"salt": salt.hex(), "hash": _hash(password, salt)}

def load_users():
    try:
        return json.loads(settings.users_file.read_text())
    except FileNotFoundError:
        return {}

def check_login(email, password):
    user = load_users().get(email)
    if not user or "salt" not in user:  # Google-only accounts have no password
        _hash(password, bytes(16))  # same work either way
        return None
    salt = bytes.fromhex(user["salt"])
    same = hmac.compare_digest(_hash(password, salt), user["hash"] if user else "-")
    return user["role"] if user and same else None

def _sign(text):
    return hmac.new(settings.secret_key.encode(), text.encode(), hashlib.sha256).hexdigest()

def issue(email, role):
    data = {"e": email, "r": role, "x": time.time() + settings.token_hours * 3600}
    body = base64.urlsafe_b64encode(json.dumps(data).encode()).decode()
    return f"{body}.{_sign(body)}"

def current_user(authorization: str = Header("")):
    body, _, sig = authorization.removeprefix("Bearer ").partition(".")
    try:
        if not hmac.compare_digest(sig, _sign(body)):
            raise ValueError
        data = json.loads(base64.urlsafe_b64decode(body))
    except Exception:
        raise HTTPException(401, "Sign in required.")
    if data["x"] < time.time() or data["e"] not in load_users():
        raise HTTPException(401, "Your session ended. Sign in again.")
    return data

def hr_only(user=Depends(current_user)):
    if user["r"] != "hr":
        raise HTTPException(403, "Only HR can do this.")
    return user

def save_users(users):
    settings.users_file.parent.mkdir(parents=True, exist_ok=True)
    settings.users_file.write_text(json.dumps(users, indent=2))
