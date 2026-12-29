import hashlib
import logging
import math
import os
import re
from typing import Any, Dict, List
from sentence_transformers import SentenceTransformer

from ..core.config import apply_hf_offline_mode, detect_torch_device, embedding_settings

logger = logging.getLogger(__name__)
_model = None
_model_name = None

# Standard lightweight English stopwords to prevent high-frequency words dominating sparse search
STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and", "any", "are", "as",
    "at", "be", "because", "been", "before", "being", "below", "between", "both", "but", "by", "could",
    "did", "do", "does", "doing", "down", "during", "each", "few", "for", "from", "further", "had",
    "has", "have", "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how",
    "i", "if", "in", "into", "is", "it", "its", "itself", "me", "more", "most", "my", "myself", "no",
    "nor", "not", "of", "off", "on", "once", "only", "or", "other", "ought", "our", "ours", "ourselves",
    "out", "over", "own", "same", "she", "should", "so", "some", "such", "than", "that", "the", "their",
    "theirs", "them", "themselves", "then", "there", "these", "they", "this", "those", "through", "to",
    "too", "under", "until", "up", "very", "was", "we", "were", "what", "when", "where", "which", "while",
    "who", "whom", "why", "with", "would", "you", "your", "yours", "yourself", "yourselves"
}

def get_model():
    global _model, _model_name
    model_name = embedding_settings()["model"]
    if _model is not None and _model_name != model_name:
        # Model changed at runtime — drop the cached instance so it reloads.
        _model = None
        _model_name = None
    if _model is None:
        device = detect_torch_device()
        logger.info("Loading embedding model %s on device=%s", model_name, device)
        offline = apply_hf_offline_mode()
        try:
            _model = SentenceTransformer(model_name, device=device)
        except Exception:
            if offline:
                logger.warning("Local cache miss for %s; downloading from Hugging Face", model_name)
                os.environ.pop("HF_HUB_OFFLINE", None)
                os.environ.pop("TRANSFORMERS_OFFLINE", None)
                _model = SentenceTransformer(model_name, device=device)
            else:
                raise
        _model_name = model_name
        if device == "cuda":
            try:
                _model.half()
            except Exception:
                pass
    return _model


def embedding_dim() -> int:
    """Return the dense vector dimension of the configured embedding model."""
    m = get_model()
    dim = None
    if hasattr(m, "get_embedding_dimension"):
        dim = m.get_embedding_dimension()
    elif hasattr(m, "get_sentence_embedding_dimension"):
        dim = m.get_sentence_embedding_dimension()
    if not dim:
        raise RuntimeError("Could not determine embedding dimension")
    return int(dim)


def embed(texts: List[str], batch_size: int = 32) -> List[List[float]]:
    m = get_model()
    try:
        import torch

        with torch.inference_mode():
            return m.encode(
                texts,
                batch_size=batch_size,
                normalize_embeddings=True,
                show_progress_bar=False,
            ).tolist()
    except ImportError:
        return m.encode(
            texts,
            batch_size=batch_size,
            normalize_embeddings=True,
            show_progress_bar=False,
        ).tolist()

def embed_sparse(text: str) -> Dict[str, List[Any]]:
    """Generate a sparse lexical vector with 31-bit hashing and sublinear TF scaling.

    Features:
    - Filters common English stopwords so domain keywords dominate relevance.
    - Uses 31-bit integer hash space (2^31 - 1) to eliminate hash collisions.
    - Aggregates duplicate bucket collisions via sum-pooling.
    - Applies sublinear term-frequency saturation: 1.0 + ln(TF).
    - Sorts indices in ascending order as required by Qdrant SparseVector specification.
    """
    words = re.findall(r"\b[a-zA-Z0-9_\-]{2,}\b", text.lower())
    if not words:
        return {"indices": [], "values": []}

    freq: dict[str, int] = {}
    for w in words:
        if w in STOPWORDS:
            continue
        freq[w] = freq.get(w, 0) + 1

    # Fallback if text consists entirely of stopwords
    if not freq:
        for w in words:
            freq[w] = freq.get(w, 0) + 1

    MAX_IDX = (1 << 31) - 1
    buckets: dict[int, float] = {}
    for term, count in freq.items():
        idx = int(hashlib.md5(term.encode("utf-8")).hexdigest(), 16) % MAX_IDX
        weight = 1.0 + math.log(count)
        buckets[idx] = buckets.get(idx, 0.0) + weight

    sorted_items = sorted(buckets.items())
    return {
        "indices": [k for k, _ in sorted_items],
        "values": [round(v, 4) for _, v in sorted_items],
    }


LATE_CHUNK_MAX_TOKENS = 8192


def _normalize_offsets(raw_offsets: Any) -> list[tuple[int, int]]:
    """Normalize batch/tensor offset mappings to a flat list of (start, end) char pairs."""
    if hasattr(raw_offsets, "tolist"):
        raw_offsets = raw_offsets.tolist()
    if not raw_offsets:
        return []
    first = raw_offsets[0]
    if isinstance(first, (list, tuple)) and first and isinstance(first[0], (list, tuple)):
        raw_offsets = first
    return [(int(s), int(e)) for s, e in raw_offsets]


def _locate_chunk_spans(
    full_text: str, chunks: List[str], search_chunks: List[str]
) -> list[tuple[int, int] | None]:
    """Locate each chunk in document order, handling repeated chunk text."""
    spans: list[tuple[int, int] | None] = []
    cursor = 0
    for i, chunk in enumerate(chunks):
        ref = search_chunks[i] if i < len(search_chunks) else chunk
        if not ref:
            spans.append(None)
            continue
        start = full_text.find(ref, cursor)
        if start == -1:
            start = full_text.find(ref)
        if start == -1:
            spans.append(None)
            continue
        end = start + len(ref)
        spans.append((start, end))
        cursor = end
    return spans


def _build_windows(
    offsets: list[tuple[int, int]], window_tokens: int, stride: int
) -> list[tuple[int, int, int, int]]:
    """Build overlapping token windows as (start_token, end_token, char_start, char_end)."""
    windows: list[tuple[int, int, int, int]] = []
    total = len(offsets)
    start = 0
    while start < total:
        end = min(start + window_tokens, total)
        filled = [span for span in offsets[start:end] if span[1] > span[0]]
        if filled:
            windows.append((start, end, filled[0][0], filled[-1][1]))
        if end >= total:
            break
        start += stride
    return windows


def embed_late_chunks(
    full_text: str,
    chunks: List[str],
    original_chunks: List[str] | None = None,
) -> List[List[float]]:
    """Late Chunking (Jina AI / BGE-M3 attention-span pooling architecture).

    Splits the document into overlapping token windows (up to the model context
    limit) so long documents keep full cross-window attention coverage. Each
    chunk is pooled within the window that contains its character span; chunks
    whose span cannot be located or covered fall back to batched standard
    embed() instead of silently receiving another chunk's embedding.
    """
    if not chunks:
        return []
    if not full_text.strip():
        return embed(chunks)

    search_chunks = original_chunks if original_chunks is not None else chunks

    try:
        import torch

        m = get_model()
        device = getattr(m, "device", torch.device("cpu"))
        tokenizer = getattr(m, "tokenizer", None)
        transformer_module = m[0] if len(m) > 0 and hasattr(m[0], "auto_model") else None

        if tokenizer is None or transformer_module is None:
            return embed(chunks)

        # Tokenize the full document with offsets (no truncation) to map windows.
        full_inputs = tokenizer(
            full_text,
            return_offsets_mapping=True,
            add_special_tokens=False,
            truncation=False,
        )
        offsets = _normalize_offsets(full_inputs["offset_mapping"])
        if not offsets:
            return embed(chunks)

        try:
            model_max = int(getattr(tokenizer, "model_max_length", LATE_CHUNK_MAX_TOKENS) or LATE_CHUNK_MAX_TOKENS)
        except (TypeError, ValueError):
            model_max = LATE_CHUNK_MAX_TOKENS
        if model_max <= 0 or model_max > 100_000:
            model_max = LATE_CHUNK_MAX_TOKENS
        max_len = max(64, min(LATE_CHUNK_MAX_TOKENS, model_max))
        window_tokens = max(32, max_len - 2)
        stride = max(1, window_tokens // 2)
        windows = _build_windows(offsets, window_tokens, stride)
        if not windows:
            return embed(chunks)

        spans = _locate_chunk_spans(full_text, chunks, search_chunks)
        assignments: dict[int, list[int]] = {}
        fallback_indices: list[int] = []
        for i, span in enumerate(spans):
            if span is None:
                fallback_indices.append(i)
                continue
            c_start, c_end = span
            window_index = next(
                (
                    wi
                    for wi, (_, _, win_start, win_end) in enumerate(windows)
                    if win_start <= c_start and c_end <= win_end
                ),
                None,
            )
            if window_index is None:
                fallback_indices.append(i)
            else:
                assignments.setdefault(window_index, []).append(i)

        chunk_embeddings: list[list[float] | None] = [None] * len(chunks)
        for window_index, chunk_indices in sorted(assignments.items()):
            win_start_char, win_end_char = windows[window_index][2], windows[window_index][3]
            sub_text = full_text[win_start_char:win_end_char]
            win_inputs = tokenizer(
                sub_text,
                return_tensors="pt",
                return_offsets_mapping=True,
                truncation=True,
                max_length=max_len,
            )
            win_offsets = _normalize_offsets(win_inputs["offset_mapping"])
            model_inputs = {
                k: (v.to(device) if hasattr(v, "to") else torch.tensor(v, device=device))
                for k, v in win_inputs.items()
                if k != "offset_mapping"
            }
            with torch.inference_mode():
                out = transformer_module.auto_model(**model_inputs)
                token_embeds = out.last_hidden_state[0]
            global_offsets = [(s + win_start_char, e + win_start_char) for s, e in win_offsets]

            for i in chunk_indices:
                c_start, c_end = spans[i]
                tok_indices = [
                    idx
                    for idx, (s, e) in enumerate(global_offsets)
                    if e > s and e > c_start and s < c_end
                ]
                if not tok_indices:
                    fallback_indices.append(i)
                    continue
                first_start = global_offsets[tok_indices[0]][0]
                last_end = global_offsets[tok_indices[-1]][1]
                if first_start > c_start or last_end < c_end:
                    # The re-tokenized window truncated or missed part of the span.
                    fallback_indices.append(i)
                    continue
                span_embeds = token_embeds[tok_indices[0] : tok_indices[-1] + 1]
                pooled = span_embeds.mean(dim=0)
                norm = torch.nn.functional.normalize(pooled, p=2, dim=0)
                chunk_embeddings[i] = norm.cpu().tolist()

        if fallback_indices:
            fallback_vecs = embed([chunks[i] for i in fallback_indices], batch_size=32)
            for idx, vec in zip(fallback_indices, fallback_vecs):
                chunk_embeddings[idx] = vec

        missing = [i for i, vec in enumerate(chunk_embeddings) if vec is None]
        if missing:
            missing_vecs = embed([chunks[i] for i in missing], batch_size=32)
            for idx, vec in zip(missing, missing_vecs):
                chunk_embeddings[idx] = vec

        result = [vec for vec in chunk_embeddings if vec is not None]
        if len(result) != len(chunks):
            raise RuntimeError("late chunking produced incomplete embeddings")
        return result
    except Exception as exc:
        logger.warning("Late chunking forward pass failed (%s); using standard embed()", exc)
        return embed(chunks)
