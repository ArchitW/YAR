"""Tests for bounded per-stage latency metrics (F10b)."""

from app.core.metrics import (
    MAX_SAMPLES_PER_STAGE,
    metrics_snapshot,
    record_stage,
    reset_metrics,
    stage_snapshot,
    timed_stage,
)


def test_percentile_snapshot_for_recorded_samples():
    reset_metrics()
    try:
        for value in range(1, 101):
            record_stage("retrieval.embed_ms", float(value))

        summary = stage_snapshot("retrieval.embed_ms")
        assert summary["count"] == 100
        assert summary["min_ms"] == 1.0
        assert summary["p50_ms"] == 50.0
        assert summary["p95_ms"] == 95.0
        assert summary["p99_ms"] == 99.0
        assert summary["max_ms"] == 100.0
    finally:
        reset_metrics()


def test_metrics_are_bounded_and_ignore_invalid_samples():
    reset_metrics()
    try:
        for value in range(MAX_SAMPLES_PER_STAGE + 50):
            record_stage("chat.llm_ms", float(value))
        record_stage("chat.llm_ms", float("nan"))
        record_stage("chat.llm_ms", -5.0)

        summary = stage_snapshot("chat.llm_ms")
        assert summary["count"] == MAX_SAMPLES_PER_STAGE
        assert summary["max_ms"] == float(MAX_SAMPLES_PER_STAGE + 49)
        assert summary["min_ms"] >= 0.0
    finally:
        reset_metrics()


def test_timed_stage_records_elapsed_time():
    reset_metrics()
    try:
        with timed_stage("ingest.embed_ms"):
            total = 0
            for i in range(10000):
                total += i
        assert total > 0
        snapshot = metrics_snapshot()
        assert snapshot["window_size"] == MAX_SAMPLES_PER_STAGE
        assert snapshot["stages"]["ingest.embed_ms"]["count"] == 1
        assert snapshot["stages"]["ingest.embed_ms"]["p99_ms"] >= 0.0
    finally:
        reset_metrics()


def test_missing_stage_returns_zeroed_summary():
    reset_metrics()
    summary = stage_snapshot("never.recorded")
    assert summary == {
        "count": 0,
        "min_ms": 0.0,
        "p50_ms": 0.0,
        "p95_ms": 0.0,
        "p99_ms": 0.0,
        "max_ms": 0.0,
    }
