from types import SimpleNamespace

import pandas as pd
import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.services import region_service, timeseries_service
from app.constants import data_paths


def _write_timeseries_files(tmp_path):
    temp_file = tmp_path / "temp.parquet"
    rain_file = tmp_path / "rain.parquet"

    temp_df = pd.DataFrame(
        {
            "date": pd.date_range("2024-01-01", periods=3, freq="D"),
            "district_id": ["40308"] * 3,
            "temp_mean": [15.0, 16.0, 17.5],
            "temp_min": [12.0, 13.0, 14.5],
            "temp_max": [20.0, 21.0, 22.5],
        }
    )
    temp_df.to_parquet(temp_file, compression="zstd", index=False)

    rain_df = pd.DataFrame(
        {
            "date": pd.date_range("2023-07-01", periods=2, freq="D"),
            "district_id": ["40308", "40308"],
            "rainfall_mm": [0.25, 0.0],
        }
    )
    rain_df.to_parquet(rain_file, compression="zstd", index=False)

    return temp_file, rain_file


def _override_timeseries_paths(monkeypatch, temp_file, rain_file):
    monkeypatch.setattr(data_paths, "TEMPERATURE_DISTRICT_DAILY", temp_file)
    monkeypatch.setattr(data_paths, "RAINFALL_DISTRICT_DAILY", rain_file)

    timeseries_service.VARIABLE_SOURCES["temp_mean"]["path"] = temp_file
    timeseries_service.VARIABLE_SOURCES["temp_min"]["path"] = temp_file
    timeseries_service.VARIABLE_SOURCES["temp_max"]["path"] = temp_file
    timeseries_service.VARIABLE_SOURCES["precipitation"]["path"] = rain_file


@pytest.fixture()
def client():
    return TestClient(app)


def test_explore_timeseries_endpoint_returns_data(monkeypatch, tmp_path, client):
    temp_file, rain_file = _write_timeseries_files(tmp_path)
    _override_timeseries_paths(monkeypatch, temp_file, rain_file)

    payload = {"district_id": "40308", "variable_id": "temp_mean"}
    response = client.post("/api/explore/timeseries", json=payload)

    assert response.status_code == 200
    body = response.json()
    assert body["district_id"] == "40308"
    assert body["variable_id"] == "temp_mean"
    assert len(body["points"]) == 3
    assert body["points"][-1]["value"] == 17.5


def test_district_detail_endpoint_includes_latest_values(monkeypatch, tmp_path, client):
    temp_file, rain_file = _write_timeseries_files(tmp_path)
    _override_timeseries_paths(monkeypatch, temp_file, rain_file)

    def _fake_get_district(district_id):
        return SimpleNamespace(
            district_name="Test District",
            district_id=district_id,
            province_name="Test Province",
            province_id="P-1",
        )

    monkeypatch.setattr(region_service, "get_district_by_id", _fake_get_district)

    response = client.get("/api/regions/districts/40308")
    assert response.status_code == 200

    body = response.json()
    assert body["district_id"] == "40308"
    snapshot_map = {item["variable_id"]: item for item in body["latest_values"]}
    assert snapshot_map["temp_mean"]["value"] == 17.5
    assert snapshot_map["temp_max"]["value"] == 22.5
    assert snapshot_map["precipitation"]["value"] == 0.0

