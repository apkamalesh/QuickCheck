"""PDF -> page-aware chunks -> embedding windows. CLI: python ingest.py"""
from pathlib import Path
import fitz  # PyMuPDF
from langchain_text_splitters import RecursiveCharacterTextSplitter
from config import settings

def splitter(tokenizer, size, overlap):
    return RecursiveCharacterTextSplitter.from_huggingface_tokenizer(
        tokenizer, chunk_size=size, chunk_overlap=overlap)

def ingest_pdf(path: Path, retriever) -> int:
    tok = retriever.embedder.tokenizer
    chunker = splitter(tok, settings.chunk_tokens, settings.chunk_overlap)
    windower = splitter(tok, settings.window_tokens, settings.window_overlap)
    ids, texts, metas = [], [], []
    with fitz.open(path) as doc:
        title = (doc.metadata.get("title") or "").strip() or path.stem.replace("_", " ")
        title = title.replace("[", "(").replace("]", ")")  # keep citations parseable
        pages = doc.page_count
        department = (doc.metadata.get("subject") or "").strip() or "General"
        # Chunks never cross pages, so every citation has exactly one page.
        for number, page in enumerate(doc, start=1):
            for c, chunk in enumerate(chunker.split_text(page.get_text("text", sort=True))):
                parent = f"{path.name}:{number}:{c}"
                for w, window in enumerate(windower.split_text(chunk)):
                    ids.append(f"{parent}#{w}")
                    texts.append(window)
                    metas.append({"filename": path.name, "policy_title": title,
                                  "page_number": number, "page_count": pages, "department": department,
                                  "chunk_id": parent, "chunk_text": chunk})
    if not ids:
        raise ValueError("No extractable text (scanned PDF? run OCR first).")
    retriever.replace(path.name, ids, texts, metas)
    return len({m["chunk_id"] for m in metas})

if __name__ == "__main__":
    from retriever import Retriever
    r = Retriever()
    for pdf in sorted(settings.raw_dir.glob("*.pdf")):
        try:
            print(f"{pdf.name}: {ingest_pdf(pdf, r)} chunks")
        except Exception as e:
            print(f"{pdf.name}: FAILED ({e})")
