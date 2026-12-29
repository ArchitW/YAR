"""Bounded in-process latency metrics for per-stage P50/P95/P99 reporting (F10b)."""

import math
import time
from collections import deque
from contextlib import contextmanager
from threading import Lock
from typing import Any, Iterator

MAX_SAMPLES_PER_STAGE = 2000

_samples: dict[str, deque[float]] = {}
_lock = Lock()


def record_stage(stage: str, duration_ms: float) -> None:
    """Record one latency sample (milliseconds) for a named stage."""
    if not math.isfinite(duration_ms):
        return
    value = max(0.0, float(duration_ms))
    with _lock:
        bucket = _samples.get(stage)
        if bucket is None:
            bucket = deque(maxlen=MAX_SAMPLES_PER_STAGE)
            _samples[stage] = bucket
        bucket.append(value)


@contextmanager
def timed_stage(stage: str) -> Iterator[None]:
    """Measure a block and record its wall-clock duration for the stage."""
    started = time.perf_counter()
    try:
        yield
    finally:
        record_stage(stage, (time.perf_counter() - started) * 1000.0)


def _percentile(sorted_values: list[float], pct: float) -> float:
    """Nearest-rank percentile on an ascending list."""
    if not sorted_values:
        return 0.0
    rank = max(1, math.ceil(pct / 100.0 * len(sorted_values)))
    return sorted_values[min(rank, len(sorted_values)) - 1]


def stage_snapshot(stage: str) -> dict[str, Any]:
    """Return count and percentile summary for one stage."""
    with _lock:
        values = list(_samples.get(stage, ()))
    if not values:
        return {
            "count": 0,
            "min_ms": 0.0,
            "p50_ms": 0.0,
            "p95_ms": 0.0,
            "p99_ms": 0.0,
            "max_ms": 0.0,
        }
    values.sort()
    return {
        "count": len(values),
        "min_ms": round(values[0], 2),
        "p50_ms": round(_percentile(values, 50.0), 2),
        "p95_ms": round(_percentile(values, 95.0), 2),
        "p99_ms": round(_percentile(values, 99.0), 2),
        "max_ms": round(values[-1], 2),
    }


def metrics_snapshot() -> dict[str, Any]:
    """Return a bounded per-stage latency summary for all recorded stages."""
    with _lock:
        stages = sorted(_samples)
    return {
        "window_size": MAX_SAMPLES_PER_STAGE,
        "stages": {stage: stage_snapshot(stage) for stage in stages},
    }


def reset_metrics() -> None:
    """Clear all recorded stage samples (used by tests)."""
    with _lock:
        _samples.clear()
