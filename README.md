# PolicyPilot

A company policy assistant. Employees ask questions in plain language and get a short answer with a citation to the exact policy page. Questions the policies don't cover are refused instead of guessed. HR uploads policies, reviews unanswered questions, and manages access.

> Demo project. Built and tested on Windows 11 with sample, fictional policies.

## Features

**For employees**
- Ask a question in normal words and get a cited answer, such as `[Remote Work and Equipment Policy, p. 2]`.
- Click a citation to read the exact passage and its relevance score.
- Copy an answer for email or chat, mark it helpful or not, and reopen recent questions.
- Sign in with email and password, or with Google if HR has approved the account.

**For HR**
- Upload policy PDFs and remove them.
- Dashboard with questions asked, questions not answered, helpfulness, and policies due for review (older than a set number of days).
- Approve or deny Google sign-in requests, and manage users and roles.
- Dark and light themes, remembered across visits.

## How it works

```mermaid
flowchart LR
    subgraph Indexing[Phase 1: when a PDF is uploaded]
        A[PDF] --> B[PyMuPDF<br/>title, page, department]
        B --> C[Split per page<br/>600 tokens, 100 overlap]
        C --> D[BGE embeddings<br/>bge-small-en-v1.5]
        D --> E[(ChromaDB)]
        C --> F[(BM25 keyword index)]
    end
    subgraph Answering[Phase 2: each question]
        Q[Question] --> G[Vector search<br/>top 15]
        Q --> H[Keyword search<br/>top 15]
        G --> I[Reciprocal Rank Fusion]
        H --> I
        I --> J[Reranker<br/>bge-reranker-base<br/>keeps best 5]
        J --> K{Best score >= threshold?}
        K -- no --> R[Refuse, Gemini not called]
        K -- yes --> L[Gemini writes answer]
        L --> M{Cites retrieved pages only?}
        M -- no --> R
        M -- yes --> N[Cited answer]
    end
    E --> G
    F --> H
```

**Why each part exists**
- **Hybrid search:** meaning-based search can miss exact codes such as `HR-104`. Keyword search catches them, and Reciprocal Rank Fusion merges both lists.
- **Reranker:** the first search is fast but rough. A cross-encoder reads the question and each passage together and picks the best five.
- **Confidence threshold:** if the best passage scores below the threshold, the app refuses and never calls the model. The default is 0.30 and HR can change it.
- **Citation check:** an answer that cites a page that wasn't retrieved is replaced with a refusal.

Observed in manual testing with the sample policies: a WFH reimbursement question scored 0.985 and was answered with a citation. An unrelated question ("Who won the Cricket World Cup?") scored about 0.00 and was refused.

## Tech stack

| Layer | Tools |
|---|---|
| Backend | Python 3.12+, FastAPI, Uvicorn, pydantic-settings |
| Documents | PyMuPDF (PDF text and metadata), langchain-text-splitters |
| Retrieval | sentence-transformers (BGE embeddings and reranker), ChromaDB, rank-bm25 |
| Generation | Google Gemini through the OpenAI-compatible SDK (OpenAI and Groq supported by config) |
| Auth | scrypt password hashing, HMAC-signed expiring tokens, Google OpenID Connect |
| Frontend | React 19, Vite 6, Tailwind CSS 4, lucide-react, react-markdown |
| Sample data | reportlab (generates three fictional policy PDFs) |

## Project structure

```
policypilot/
├── backend/
│   ├── main.py            API routes, streaming answers, feedback, insights
│   ├── config.py          settings read from .env
│   ├── ingest.py          PDF to chunks to index
│   ├── retriever.py       hybrid search and reranking
│   ├── generator.py       cited answers and guardrails
│   ├── auth.py            passwords, tokens, roles
│   ├── sso.py             Google sign-in and access requests
│   ├── logs.py            activity log (no email addresses stored)
│   ├── manage_users.py    command-line user management
│   └── requirements.txt
├── frontend/
│   └── src/               React app (App.jsx, components/)
├── data/raw/              policy PDFs and the sample generator
├── evals/eval_set.json    sample questions, including one that should be refused
├── .env.example
└── README.md
```

## Setup (Windows)

**Requirements:** Python 3.12 or newer, Node.js LTS, and a Gemini API key from Google AI Studio.

1. Install the backend packages:
```powershell
cd policypilot\backend
python -m venv ..\.venv
..\.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
```
2. Install the frontend packages:
```powershell
cd ..\frontend
npm.cmd install
```
3. Copy `.env.example` to `.env` in the project root and fill in the values below.
4. Load the sample policies:
```powershell
cd ..\backend
python make_sample_policies.py   # run from data\raw, or copy the generator first
python ingest.py
```
5. Create the first HR account:
```powershell
python manage_users.py add you@example.com hr
```
6. Start both servers. Use `start.bat`, or run `uvicorn main:app` in `backend` and `npm.cmd run dev` in `frontend`. Open `http://localhost:5173`.

The first start downloads the embedding and reranker models, which takes several minutes.

## Configuration

Set these in `.env`:

| Variable | Purpose | Example |
|---|---|---|
| `LLM_PROVIDER` | `gemini`, `openai` or `groq` | `gemini` |
| `LLM_MODEL` | Model name from the provider | `gemini-3.8-flash` |
| `LLM_FALLBACK_MODEL` | Used if the main model is busy | `gemini-3.5-flash-lite` |
| `LLM_API_KEY` | Provider API key | (secret) |
| `SECRET_KEY` | Signs login tokens, 32+ characters | (secret) |
| `RERANK_THRESHOLD` | Minimum score to answer | `0.30` |
| `REVIEW_DAYS` | Days before a policy is flagged for review | `365` |
| `APP_NAME` | Name shown in the interface | `PolicyPilot` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Optional Google sign-in | (secret) |

Never commit `.env`. Add it to `.gitignore`, along with `.venv/`, `data/chroma/`, `data/users.json` and `data/activity.jsonl`.

## Security

- Passwords are hashed with scrypt and a per-user salt. Five wrong attempts lock an email for five minutes.
- Sessions use HMAC-signed tokens that expire after eight hours. Removing a user ends their session.
- Roles are enforced on the server. Employees can't upload, delete or manage users, even by calling the API directly.
- Google sign-in only accepts verified emails. Unknown emails create an access request for HR to approve.
- The activity log stores questions, status and scores, but not email addresses.

## Evaluation

The sample evaluation set is in `evals/eval_set.json`. It has four questions the policies cover and one they don't (which should be refused).

| Metric | Baseline (vector only) | Hybrid + rerank | Notes |
|---|---|---|---|
| Context precision | TBD | TBD | Ragas, run on eval_set.json |
| Context recall | TBD | TBD | Ragas |
| Faithfulness | TBD | TBD | Ragas |
| Refusal accuracy | TBD | TBD | Out-of-scope questions refused |
| Latency (ms) | TBD | TBD | Median, from the activity log |

The results table is filled in only from measured runs. The Ragas script is the next planned step.

## Limitations

- Scanned PDFs (images only) can't be read yet. OCR is planned.
- Text in multi-column PDFs can come out jumbled, which lowers scores.
- Policy text is sent to the LLM provider to write answers. Check that this is acceptable before using real company documents.
- The app runs on a single machine. It keeps state in memory and on disk, so it isn't built for many servers.
- The first answer after startup can be slow while models load.

## Roadmap

- Ragas evaluation script and results table
- OCR for scanned PDFs
- Single sign-on for Microsoft accounts
- Production deployment with HTTPS and a process manager

## Licence

Add your chosen licence here before publishing.
