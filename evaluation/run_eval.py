"""Evaluation harness for Project Echo.

Runs two modes:
1. --mode=gemini-local : Evaluates extraction, chunking, and Gemini embedding retrieval directly
   against sample_data/ without requiring a live Supabase instance.
2. --mode=live-api     : Evaluates the full deployed/local FastAPI + Supabase + Gemini pipeline.

Usage:
  cd backend && .venv/bin/python ../evaluation/run_eval.py --mode=gemini-local
"""

import argparse
import json
from pathlib import Path
import sys

import numpy as np

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
sys.path.insert(0, str(BACKEND_DIR))

from app.services.extraction_service import extract_structured_knowledge
from app.services.gemini_service import embed_query, embed_texts
from app.services.text_processor import chunk_sections, extract_sections


def cosine_sim(a: list[float], b: list[float]) -> float:
    va = np.asarray(a, dtype=np.float32)
    vb = np.asarray(b, dtype=np.float32)
    denom = float(np.linalg.norm(va) * np.linalg.norm(vb))
    return float(np.dot(va, vb) / denom) if denom > 0 else 0.0


def run_gemini_local() -> dict:
    dataset = json.loads((ROOT / "evaluation" / "eval_dataset.json").read_text())
    sample_files = sorted(
        p for p in (ROOT / "sample_data").iterdir() if p.suffix in (".md", ".txt", ".pdf", ".docx")
    )

    all_chunks = []
    extraction_results = []
    for path in sample_files:
        sections = extract_sections(path.name, path.read_bytes())
        chunks = chunk_sections(sections)
        for ch in chunks:
            all_chunks.append({"doc": path.name, "page_label": ch.page_label, "text": ch.text})
        ext = extract_structured_knowledge(path.name, sections)
        extraction_results.append(
            {
                "doc": path.name,
                "decisions": len(ext.decisions),
                "problems": len(ext.problems),
                "facts": len(ext.facts),
            }
        )

    chunk_vectors = embed_texts([c["text"] for c in all_chunks], task_type="RETRIEVAL_DOCUMENT")

    # Evaluate Retrieval Hit@3
    hits = 0
    answerable = [q for q in dataset["questions"] if q["expected_doc"] is not None]
    for q in answerable:
        qv = embed_query(q["question"])
        scored = sorted(
            [(cosine_sim(qv, cv), c["doc"]) for cv, c in zip(chunk_vectors, all_chunks)],
            reverse=True,
        )
        top3_docs = [doc for _, doc in scored[:3]]
        if q["expected_doc"] in top3_docs:
            hits += 1

    # Evaluate Unanswerable threshold check
    unans = [q for q in dataset["questions"] if q["expected_doc"] is None]
    unans_rejected = 0
    for q in unans:
        qv = embed_query(q["question"])
        top_sim = max(cosine_sim(qv, cv) for cv in chunk_vectors)
        if top_sim < 0.55:
            unans_rejected += 1

    # Evaluate Discovery retrieval Hit@3
    disc_hits = 0
    for d in dataset["discovery_cases"]:
        qv = embed_query(d["problem"])
        scored = sorted(
            [(cosine_sim(qv, cv), c["doc"]) for cv, c in zip(chunk_vectors, all_chunks)],
            reverse=True,
        )
        top3_docs = [doc for _, doc in scored[:3]]
        if d["expected_historical_doc"] in top3_docs:
            disc_hits += 1

    report = {
        "mode": "gemini-local",
        "documents_evaluated": len(sample_files),
        "total_chunks": len(all_chunks),
        "extraction_summary": extraction_results,
        "retrieval_hit_at_3": f"{hits}/{len(answerable)} ({round(hits / len(answerable) * 100, 1)}%)",
        "unanswerable_rejected": f"{unans_rejected}/{len(unans)}",
        "discovery_hit_at_3": f"{disc_hits}/{len(dataset['discovery_cases'])} ({round(disc_hits / len(dataset['discovery_cases']) * 100, 1)}%)",
    }
    print(json.dumps(report, indent=2))
    return report


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", default="gemini-local", choices=["gemini-local"])
    args = parser.parse_args()
    run_gemini_local()
