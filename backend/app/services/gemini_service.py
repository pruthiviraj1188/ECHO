"""Google Gemini SDK wrapper for embeddings and structured/grounded generation."""

from functools import lru_cache
import logging
import time
from typing import Any, TypeVar

from google import genai
from google.genai import types
import numpy as np
from pydantic import BaseModel

from app.core.config import get_settings

logger = logging.getLogger("echo.gemini")
T = TypeVar("T", bound=BaseModel)


@lru_cache(maxsize=1)
def get_genai_client() -> genai.Client:
    settings = get_settings()
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is not configured.")
    return genai.Client(api_key=settings.gemini_api_key)


def normalize_vector(values: list[float]) -> list[float]:
    """L2-normalize an embedding vector (required when truncating gemini-embedding-001)."""
    arr = np.asarray(values, dtype=np.float32)
    norm = float(np.linalg.norm(arr))
    if norm > 0.0:
        arr = arr / norm
    return arr.tolist()


def _with_retry(fn, max_attempts: int = 4, base_delay: float = 1.5):
    """Execute a Gemini API call with exponential backoff on rate limits."""
    last_exc: Exception | None = None
    for attempt in range(max_attempts):
        try:
            return fn()
        except Exception as exc:
            last_exc = exc
            msg = str(exc).lower()
            is_retryable = any(k in msg for k in ("429", "quota", "rate", "resource_exhausted", "503", "timeout"))
            if not is_retryable or attempt == max_attempts - 1:
                raise
            delay = base_delay * (2**attempt)
            logger.warning("Gemini transient error (attempt %d/%d), retrying in %.1fs: %s", attempt + 1, max_attempts, delay, exc)
            time.sleep(delay)
    assert last_exc is not None
    raise last_exc


def embed_texts(
    texts: list[str],
    task_type: str = "RETRIEVAL_DOCUMENT",
    batch_size: int = 20,
) -> list[list[float]]:
    """Embed a list of texts in batches, returning L2-normalized vectors of EMBEDDING_DIM."""
    if not texts:
        return []
    settings = get_settings()
    client = get_genai_client()
    all_vectors: list[list[float]] = []

    for start in range(0, len(texts), batch_size):
        batch = texts[start : start + batch_size]

        def _call():
            return client.models.embed_content(
                model=settings.gemini_embed_model,
                contents=batch,
                config=types.EmbedContentConfig(
                    output_dimensionality=settings.embedding_dim,
                    task_type=task_type,
                ),
            )

        resp = _with_retry(_call)
        embeddings = getattr(resp, "embeddings", None) or []
        for emb in embeddings:
            vec = normalize_vector(list(emb.values))
            if len(vec) != settings.embedding_dim:
                raise ValueError(
                    f"Expected embedding dim {settings.embedding_dim}, got {len(vec)}"
                )
            all_vectors.append(vec)

    return all_vectors


def embed_query(text: str) -> list[float]:
    """Embed a single search query."""
    vectors = embed_texts([text], task_type="RETRIEVAL_QUERY", batch_size=1)
    return vectors[0]


def generate_json(
    prompt: str,
    schema: type[T],
    system_instruction: str,
    temperature: float = 0.1,
) -> T:
    """Call Gemini with enforced JSON schema output."""
    settings = get_settings()
    client = get_genai_client()

    def _call():
        return client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
                response_mime_type="application/json",
                response_schema=schema,
            ),
        )

    resp = _with_retry(_call)
    raw_text = (resp.text or "").strip()
    return schema.model_validate_json(raw_text)


def generate_text(
    prompt: str,
    system_instruction: str,
    temperature: float = 0.2,
) -> str:
    """Call Gemini for plain text generation."""
    settings = get_settings()
    client = get_genai_client()

    def _call():
        return client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system_instruction,
                temperature=temperature,
            ),
        )

    resp = _with_retry(_call)
    return (resp.text or "").strip()
