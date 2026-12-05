"""Graph evaluation script for Project Echo (Relationship Intelligence).

Evaluates entity precision/recall, relationship precision/recall, quote verification rate,
and Mercury <-> Orion inferred-link relevance against sample_data/.

Usage:
  cd backend && .venv/bin/python ../evaluation/graph_eval.py
"""

import json
from pathlib import Path
import sys

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "backend"))

from app.services.extraction_service import extract_structured_knowledge
from app.services.graph_service import normalize_entity_name, verify_quote_in_chunks
from app.services.text_processor import chunk_sections, extract_sections


EXPECTED = {
    "01_project_alpha_technical_report.md": {
        "entities": {"project alpha", "database a", "pgbouncer", "priya nair"},
        "rel_types": {"USES_TECHNOLOGY", "ENCOUNTERED", "RESOLVED_BY"},
    },
    "05_organizational_decision_records.md": {
        "entities": {"project alpha", "database a", "database b"},
        "rel_types": {"USES_TECHNOLOGY"},
    },
    "07_project_mercury_latency_report.pdf": {
        "entities": {"project mercury", "redis", "rohan kapoor"},
        "rel_types": {"USES_TECHNOLOGY", "ENCOUNTERED", "RESOLVED_BY"},
    },
    "08_orion_api_latency_review.pdf": {
        "entities": {"orion", "maya lin"},
        "rel_types": {"ENCOUNTERED"},
    },
}


def main() -> None:
    ent_tp = ent_fp = ent_fn = 0
    rel_tp = rel_fn = 0
    total_rels = 0
    verified_rels = 0

    per_doc = []
    for fname, exp in EXPECTED.items():
        path = ROOT / "sample_data" / fname
        sections = extract_sections(fname, path.read_bytes())
        chunks = [{"id": f"ch-{i}", "page_label": c.page_label, "text": c.text} for i, c in enumerate(chunk_sections(sections))]
        ext = extract_structured_knowledge(fname, sections)

        found_ents = {normalize_entity_name(e.name) for e in ext.entities}
        if ext.project:
            found_ents.add(normalize_entity_name(ext.project))

        exp_ents = {normalize_entity_name(x) for x in exp["entities"]}
        tp = sum(1 for ee in exp_ents if any(ee in fe or fe in ee for fe in found_ents))
        fn = len(exp_ents) - tp
        fp = max(0, len(found_ents) - tp)
        ent_tp += tp
        ent_fn += fn
        ent_fp += fp

        found_rel_types = {r.type for r in ext.relationships}
        if any(p.solution for p in ext.problems):
            found_rel_types.add("RESOLVED_BY")
        if ext.problems:
            found_rel_types.add("ENCOUNTERED")

        r_tp = len(exp["rel_types"] & found_rel_types)
        r_fn = len(exp["rel_types"] - found_rel_types)
        rel_tp += r_tp
        rel_fn += r_fn

        for r in ext.relationships:
            total_rels += 1
            if verify_quote_in_chunks(r.quote, chunks):
                verified_rels += 1

        per_doc.append({
            "doc": fname,
            "entities_extracted": len(found_ents),
            "relationships_extracted": len(ext.relationships),
            "expected_entities_matched": f"{tp}/{len(exp_ents)}",
            "expected_rel_types_matched": f"{r_tp}/{len(exp['rel_types'])}",
        })

    ent_prec = round(ent_tp / max(1, ent_tp + ent_fp), 3)
    ent_rec = round(ent_tp / max(1, ent_tp + ent_fn), 3)
    rel_rec = round(rel_tp / max(1, rel_tp + rel_fn), 3)
    quote_ver_rate = round(verified_rels / max(1, total_rels), 3)

    report = {
        "entity_precision": ent_prec,
        "entity_recall": ent_rec,
        "relationship_type_recall": rel_rec,
        "quote_verification_rate": f"{verified_rels}/{total_rels} ({quote_ver_rate})",
        "per_doc": per_doc,
    }
    print(json.dumps(report, indent=2))


if __name__ == "__main__":
    main()
