"""Dense (Chroma + BGE) + sparse (BM25), fused with RRF, then cross-encoder rerank."""
import re
import chromadb
import torch
from rank_bm25 import BM25Okapi
from sentence_transformers import CrossEncoder, SentenceTransformer
from config import settings

QUERY_PREFIX = "Represent this sentence for searching relevant passages: "

def tokenize(text):
    text = text.lower()
    return re.findall(r"[a-z0-9]+", text) + re.findall(r"[a-z]+-\d+", text)

class Retriever:
    def __init__(self):
        self.embedder = SentenceTransformer(settings.embed_model)
        self.reranker = CrossEncoder(settings.rerank_model, max_length=512,
                                     activation_fn=torch.nn.Sigmoid())
        client = chromadb.PersistentClient(path=str(settings.chroma_dir))
        self.col = client.get_or_create_collection("policies", metadata={"hnsw:space": "cosine"})
        self.refresh()

    def refresh(self):
        """Rebuild the in-memory chunk store and BM25 index from Chroma."""
        data = self.col.get(include=["documents", "metadatas"])
        chunks = {}
        for window, m in zip(data["documents"], data["metadatas"]):
            c = chunks.setdefault(m["chunk_id"], {
                "id": m["chunk_id"], "text": m["chunk_text"], "windows": [],
                **{k: m[k] for k in ("filename", "policy_title", "page_number", "page_count", "department")}})
            c["windows"].append(window)
        ids = list(chunks)
        tokens = [tokenize(chunks[i]["text"]) for i in ids]
        bm25 = BM25Okapi(tokens) if ids else None
        self.index = (chunks, ids, [set(t) for t in tokens], bm25)  # atomic swap

    def replace(self, filename, ids, texts, metas):
        vectors = self.embedder.encode(texts, normalize_embeddings=True).tolist()
        self.col.delete(where={"filename": filename})
        for i in range(0, len(ids), 500):
            s = slice(i, i + 500)
            self.col.add(ids=ids[s], documents=texts[s], metadatas=metas[s], embeddings=vectors[s])
        self.refresh()

    def remove(self, filename):
        self.col.delete(where={"filename": filename})
        self.refresh()

    def documents(self):
        docs = {c["filename"]: {"filename": c["filename"], "title": c["policy_title"],
                                "pages": c["page_count"], "department": c["department"]} for c in self.index[0].values()}
        return list(docs.values())

    def search(self, query, hybrid=True):
        chunks, ids, token_sets, bm25 = self.index
        if not ids:
            return []
        n = settings.candidates
        vec = self.embedder.encode(QUERY_PREFIX + query, normalize_embeddings=True).tolist()
        res = self.col.query(query_embeddings=[vec], n_results=n * 3,
                             include=["metadatas", "distances"])
        dense = {}  # chunk_id -> best window similarity, in rank order
        for m, d in zip(res["metadatas"][0], res["distances"][0]):
            if m["chunk_id"] in chunks:
                dense.setdefault(m["chunk_id"], 1 - d)
        rankings = [list(dense)[:n]]
        if hybrid:
            q = set(tokenize(query))
            scores = bm25.get_scores(list(q))
            hits = [i for i in range(len(ids)) if q & token_sets[i]]
            hits.sort(key=lambda i: scores[i], reverse=True)
            rankings.append([ids[i] for i in hits[:n]])
        fused = {}
        for ranking in rankings:
            for rank, cid in enumerate(ranking, start=1):
                fused[cid] = fused.get(cid, 0) + 1 / (settings.rrf_k + rank)
        best = sorted(fused, key=fused.get, reverse=True)[:n]
        return [{**chunks[i], "dense_score": dense.get(i, 0.0)} for i in best]

    def rank(self, query, candidates, rerank=True):
        if not candidates:
            return []
        if rerank:
            pairs = [(query, w) for c in candidates for w in c["windows"]]
            scores = iter(self.reranker.predict(pairs))
            for c in candidates:
                c["score"] = max(float(next(scores)) for _ in c["windows"])
            candidates = sorted(candidates, key=lambda c: c["score"], reverse=True)
        else:
            for c in candidates:
                c["score"] = c["dense_score"]
        return [{k: v for k, v in c.items() if k != "windows"} for c in candidates[:settings.top_k]]
