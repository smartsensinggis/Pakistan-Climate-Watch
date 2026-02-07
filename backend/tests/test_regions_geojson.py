import pandas as pd
from fastapi.testclient import TestClient

from app.main import app
from app.services import region_service, timeseries_service

client = TestClient(app)


def test_district_geojson_endpoint(monkeypatch):
    sample_collection = {
        "type": "FeatureCollection",
        "features": [
            {
                "type": "Feature",
                "geometry": {"type": "Polygon", "coordinates": []},
                "properties": {
                    "district_id": "1",
                    "district_name": "Test District",
                    "province_id": "P-1",
                    "province_name": "Test Province",
                },
            }
        ],
    }

    monkeypatch.setattr(
        region_service,
        "get_district_feature_collection",
        lambda: sample_collection,
    )

    response = client.get("/api/regions/districts/map")
    assert response.status_code == 200
    body = response.json()
    assert body["type"] == "FeatureCollection"
    assert len(body["features"]) == 1


def test_district_snapshot_endpoint(monkeypatch):
    df = pd.DataFrame(
        {
            "district_id": ["1", "2"],
            "date": [pd.Timestamp("2024-01-01").date(), pd.Timestamp("2024-01-02").date()],
            "value": [12.3, 45.6],
        }
    )

    monkeypatch.setattr(
        timeseries_service,
        "get_latest_snapshot_map",
        lambda variable_id: df,
    )

    response = client.get("/api/regions/snapshots/temp_mean")
    assert response.status_code == 200
    body = response.json()
    assert body["variable_id"] == "temp_mean"
    assert body["count"] == 2
    assert body["snapshots"][0]["district_id"] == "1"

