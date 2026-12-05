"""Document text extraction, prompt-injection sanitization, and structure-aware chunking."""

from dataclasses import dataclass
import hashlib
import io
import re
from docx import Document as DocxDocument
from pypdf import PdfReader


@dataclass(frozen=True)
class ExtractedSection:
    page_label: str
    section_title: str
    text: str


@dataclass(frozen=True)
class TextChunk:
    chunk_index: int
    page_label: str
    section_title: str
    text: str
    token_count: int


# Patterns commonly used in prompt-injection payloads embedded inside documents
_INJECTION_PATTERNS = [
    re.compile(r"(?i)\bignore\s+(all\s+)?(previous|prior|above)\s+instructions?\b"),
    re.compile(r"(?i)\bdisregard\s+(all\s+)?(previous|prior|above)\s+instructions?\b"),
    re.compile(r"(?i)\bforget\s+(everything|all\s+instructions)\b"),
    re.compile(r"(?i)\byou\s+are\s+now\s+(a|an|in)\b"),
    re.compile(r"(?i)<\s*/?\s*system\s*>"),
    re.compile(r"(?i)<\|im_(start|end)\|>"),
    re.compile(r"(?i)^\s*(system|assistant|developer)\s*:\s*"),
]


def compute_content_hash(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def estimate_tokens(text: str) -> int:
    # Approximate token count (~1.33 tokens per word for English prose)
    words = len(text.split())
    return max(1, int(words * 1.33))


def sanitize_untrusted_text(text: str) -> tuple[str, bool]:
    """Neutralize instruction-like injection patterns in untrusted document text.

    Returns (sanitized_text, injection_detected).
    """
    cleaned = text.replace("\x00", "").strip()
    detected = False
    for pattern in _INJECTION_PATTERNS:
        if pattern.search(cleaned):
            detected = True
            cleaned = pattern.sub("[redacted-instruction-attempt]", cleaned)
    return cleaned, detected


def extract_pdf_sections(data: bytes) -> list[ExtractedSection]:
    """Extract text per page from a PDF, detecting empty/scanned PDFs."""
    reader = PdfReader(io.BytesIO(data))
    if len(reader.pages) == 0:
        raise ValueError("PDF has zero pages.")

    sections: list[ExtractedSection] = []
    for idx, page in enumerate(reader.pages, start=1):
        raw_text = (page.extract_text() or "").strip()
        if raw_text:
            sanitized, _ = sanitize_untrusted_text(raw_text)
            if sanitized:
                sections.append(
                    ExtractedSection(
                        page_label=f"Page {idx}",
                        section_title=f"Page {idx}",
                        text=sanitized,
                    )
                )

    if not sections:
        raise ValueError(
            "No extractable text found in PDF (it may be scanned or image-only)."
        )
    return sections


def _split_markdown_or_text_headings(text: str) -> list[ExtractedSection]:
    """Split plain text or Markdown into heading-based sections."""
    lines = text.splitlines()
    sections: list[ExtractedSection] = []
    current_heading = "Overview"
    buffer: list[str] = []

    heading_re = re.compile(r"^\s{0,3}(#{1,6})\s+(.+?)\s*$")
    for line in lines:
        match = heading_re.match(line)
        if match:
            body = "\n".join(buffer).strip()
            if body:
                sanitized, _ = sanitize_untrusted_text(body)
                sections.append(
                    ExtractedSection(
                        page_label=f"Section: {current_heading}",
                        section_title=current_heading,
                        text=sanitized,
                    )
                )
            current_heading = match.group(2).strip()[:80]
            buffer = []
        else:
            buffer.append(line)

    tail = "\n".join(buffer).strip()
    if tail:
        sanitized, _ = sanitize_untrusted_text(tail)
        sections.append(
            ExtractedSection(
                page_label=f"Section: {current_heading}",
                section_title=current_heading,
                text=sanitized,
            )
        )

    if not sections:
        raise ValueError("No extractable text found in document.")
    return sections


def extract_docx_sections(data: bytes) -> list[ExtractedSection]:
    """Extract text from DOCX grouped by headings."""
    doc = DocxDocument(io.BytesIO(data))
    sections: list[ExtractedSection] = []
    current_heading = "Overview"
    buffer: list[str] = []

    for para in doc.paragraphs:
        text = para.text.strip()
        if not text:
            continue
        style_name = (para.style.name or "").lower() if para.style else ""
        if style_name.startswith("heading"):
            body = "\n\n".join(buffer).strip()
            if body:
                sanitized, _ = sanitize_untrusted_text(body)
                sections.append(
                    ExtractedSection(
                        page_label=f"Section: {current_heading}",
                        section_title=current_heading,
                        text=sanitized,
                    )
                )
            current_heading = text[:80]
            buffer = []
        else:
            buffer.append(text)

    tail = "\n\n".join(buffer).strip()
    if tail:
        sanitized, _ = sanitize_untrusted_text(tail)
        sections.append(
            ExtractedSection(
                page_label=f"Section: {current_heading}",
                section_title=current_heading,
                text=sanitized,
            )
        )

    if not sections:
        raise ValueError("No extractable text found in DOCX file.")
    return sections


def extract_sections(filename: str, data: bytes) -> list[ExtractedSection]:
    """Dispatch extraction by file extension (.pdf, .docx, .txt, .md)."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return extract_pdf_sections(data)
    if lower.endswith(".docx"):
        return extract_docx_sections(data)
    if lower.endswith(".txt") or lower.endswith(".md"):
        try:
            text = data.decode("utf-8")
        except UnicodeDecodeError:
            text = data.decode("latin-1", errors="replace")
        return _split_markdown_or_text_headings(text)
    raise ValueError(f"Unsupported file type: {filename}. Supported: PDF, DOCX, TXT, MD.")


def extract_pasted_sections(raw_text: str) -> list[ExtractedSection]:
    """Extract sections from pasted text or transcript."""
    if not raw_text or not raw_text.strip():
        raise ValueError("Pasted text cannot be empty.")
    return _split_markdown_or_text_headings(raw_text)


def _split_into_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?])\s+", text.strip())
    return [p.strip() for p in parts if p.strip()]


def chunk_sections(
    sections: list[ExtractedSection],
    target_tokens: int = 550,
    max_tokens: int = 750,
    overlap_tokens: int = 60,
) -> list[TextChunk]:
    """Chunk extracted sections into ~500-800 token pieces without splitting mid-sentence."""
    chunks: list[TextChunk] = []
    chunk_idx = 0

    for sec in sections:
        paragraphs = [p.strip() for p in re.split(r"\n{2,}", sec.text) if p.strip()]
        units: list[str] = []
        for para in paragraphs:
            if estimate_tokens(para) <= max_tokens:
                units.append(para)
            else:
                units.extend(_split_into_sentences(para))

        current_parts: list[str] = []
        current_tokens = 0

        for unit in units:
            unit_tokens = estimate_tokens(unit)
            if current_parts and current_tokens + unit_tokens > target_tokens:
                chunk_text = "\n\n".join(current_parts).strip()
                chunks.append(
                    TextChunk(
                        chunk_index=chunk_idx,
                        page_label=sec.page_label,
                        section_title=sec.section_title,
                        text=chunk_text,
                        token_count=estimate_tokens(chunk_text),
                    )
                )
                chunk_idx += 1

                # Build small sentence/paragraph overlap
                overlap_parts: list[str] = []
                overlap_tok = 0
                for prev in reversed(current_parts):
                    pt = estimate_tokens(prev)
                    if overlap_tok + pt <= overlap_tokens:
                        overlap_parts.insert(0, prev)
                        overlap_tok += pt
                    else:
                        break
                current_parts = overlap_parts
                current_tokens = overlap_tok

            current_parts.append(unit)
            current_tokens += unit_tokens

        if current_parts:
            chunk_text = "\n\n".join(current_parts).strip()
            chunks.append(
                TextChunk(
                    chunk_index=chunk_idx,
                    page_label=sec.page_label,
                    section_title=sec.section_title,
                    text=chunk_text,
                    token_count=estimate_tokens(chunk_text),
                )
            )
            chunk_idx += 1

    return chunks
