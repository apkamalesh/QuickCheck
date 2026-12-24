import json, threading, time
from typing import Literal
from pathlib import Path
from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from auth import check_login, current_user, hr_only, issue, load_users, make_user, save_users
from config import settings
from generator import REFUSAL, generate
from ingest import ingest_pdf
from logs import log_feedback, log_question, summary
from retriever import Retriever
from sso import access as access_router, router as sso_router

if len(settings.secret_key) < 32:
    raise RuntimeError('Set SECRET_KEY (32+ characters) in .env. Make one with: '
                       'python -c "import secrets; print(secrets.token_hex(32))"')

PROVIDERS = {"gemini": "Google Gemini", "openai": "OpenAI", "groq": "Groq"}
app = FastAPI(title=settings.app_name)
app.include_router(sso_router)
app.include_router(access_router)
retriever = Retriever()
ingest_lock = threading.Lock()
users_lock = threading.Lock()
failures = {}  # email -> (failed attempts, locked until)

class Login(BaseModel):
    email: str = Field(max_length=200)
    password: str = Field(max_length=200)

class Query(BaseModel):
    question: str = Field(min_length=3, max_length=1000)
    hybrid: bool = True
    rerank: bool = True
    threshold: float | None = Field(None, ge=0, le=1)

@app.get("/api/config")
def config():
    return {"provider": PROVIDERS[settings.llm_provider], "app_name": settings.app_name,
            "google_sso": bool(settings.google_client_id and settings.google_client_secret)}

@app.post("/api/login")
def login(c: Login):
    email = c.email.strip().lower()
    count, locked_until = failures.get(email, (0, 0))
    if locked_until > time.time():
        raise HTTPException(429, "Too many attempts. Try again in 5 minutes.")
    role = check_login(email, c.password)
    if not role:
        count += 1
        failures[email] = (count, time.time() + 300 if count >= 5 else 0)
        raise HTTPException(401, "Wrong email or password.")
    failures.pop(email, None)
    return {"token": issue(email, role), "role": role, "email": email}

@app.get("/api/documents")
def documents(user=Depends(current_user)):
    out = []
    for d in retriever.documents():
        path = settings.raw_dir / d["filename"]
        ts = path.stat().st_mtime if path.exists() else 0
        out.append({**d, "updated": time.strftime("%Y-%m-%d", time.localtime(ts)),
                    "review_due": bool(ts) and time.time() - ts > settings.review_days * 86400})
    return out

@app.post("/api/upload")
def upload(file: UploadFile, user=Depends(hr_only)):
    name = Path(file.filename or "").name
    data = file.file.read(settings.max_upload_mb * 1024 * 1024 + 1)
    if not name.lower().endswith(".pdf") or not data.startswith(b"%PDF"):
        raise HTTPException(400, "Upload a PDF file.")
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(413, "File too large.")
    with ingest_lock:
        settings.raw_dir.mkdir(parents=True, exist_ok=True)
        path = settings.raw_dir / name
        path.write_bytes(data)
        try:
            return {"filename": name, "chunks": ingest_pdf(path, retriever)}
        except Exception as e:
            path.unlink(missing_ok=True)
            raise HTTPException(422, str(e))

class UserIn(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=10, max_length=200)
    role: Literal["hr", "employee"]

@app.delete("/api/documents/{filename}")
def remove_document(filename: str, user=Depends(hr_only)):
    name = Path(filename).name
    with ingest_lock:
        retriever.remove(name)
        (settings.raw_dir / name).unlink(missing_ok=True)
    return {"removed": name}

@app.get("/api/users")
def users(user=Depends(hr_only)):
    return [{"email": e, "role": u["role"]} for e, u in load_users().items()]

@app.post("/api/users")  # adding an existing email resets that password
def save_user(u: UserIn, user=Depends(hr_only)):
    email = u.email.strip().lower()
    if "@" not in email:
        raise HTTPException(400, "Enter a valid email address.")
    with users_lock:
        everyone = load_users()
        everyone[email] = {**make_user(u.password), "role": u.role}
        if not any(x["role"] == "hr" for x in everyone.values()):
            raise HTTPException(400, "At least one HR account must remain.")
        save_users(everyone)
    return {"saved": email}

@app.delete("/api/users/{email}")
def delete_user(email: str, user=Depends(hr_only)):
    email = email.strip().lower()
    if email == user["e"]:
        raise HTTPException(400, "You can't remove your own account.")
    with users_lock:
        everyone = load_users()
        everyone.pop(email, None)
        save_users(everyone)
    return {"removed": email}

class FeedbackIn(BaseModel):
    id: str = Field(min_length=32, max_length=32)
    helpful: bool

@app.post("/api/feedback")
def feedback(f: FeedbackIn, user=Depends(current_user)):
    log_feedback(f.id, f.helpful)
    return {"saved": True}

@app.get("/api/insights")
def insights(user=Depends(hr_only)):
    return summary()

@app.post("/api/query")
def query(q: Query, user=Depends(current_user)):
    # Only HR may change retrieval settings; employees always get the defaults.
    hybrid, rerank, threshold = (q.hybrid, q.rerank, q.threshold) if user["r"] == "hr" else (True, True, None)
    def stream():
        start = time.perf_counter()
        emit = lambda **event: json.dumps(event) + "\n"
        try:
            yield emit(stage="searching")
            candidates = retriever.search(q.question, hybrid)
            yield emit(stage="reranking")
            sources = retriever.rank(q.question, candidates, rerank)
            top = max((s["score"] for s in sources), default=0.0)
            default = settings.rerank_threshold if rerank else settings.dense_threshold
            cutoff = default if threshold is None else threshold
            answer, refused = REFUSAL, True
            if sources and top >= cutoff:
                yield emit(stage="generating")
                answer, refused = generate(q.question, sources)
            ms = round((time.perf_counter() - start) * 1000)
            status = "refused" if refused else "cited"
            rid = log_question(q.question, status, round(top, 3), ms)
            yield emit(stage="done", id=rid, answer=answer, sources=sources, metrics={
                "latency_ms": round((time.perf_counter() - start) * 1000),
                "chunks": len(sources), "top_score": round(top, 3),
                "status": "refused" if refused else "cited"})
        except Exception as e:
            yield emit(stage="error", message=str(e))
    return StreamingResponse(stream(), media_type="application/x-ndjson")
