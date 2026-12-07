"""Tests for Sales Forecasting API."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from app import app


def test_health() -> None:
    client = TestClient(app)
    assert client.get("/api/health").status_code == 200


def test_forecasts_when_built() -> None:
    proc_dir = Path(__file__).resolve().parents[1] / "data" / "processed"
    if not (proc_dir / "forecasts.json").exists():
        return
    client = TestClient(app)
    r = client.get("/api/forecasts")
    assert r.status_code == 200
    data = r.json()
    assert data["total_orders"] == 9800
    assert len(data["series"]["All"]["forecast"]) == 12
