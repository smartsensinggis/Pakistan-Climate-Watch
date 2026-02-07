from fastapi.testclient import TestClient

from app.main import app
from app.services import data_status_service

client = TestClient(app)


def test_metadata_freshness_endpoint(monkeypatch):
    payload = {
        "generated_at": "2024-01-01T00:00:00Z",
        "datasets": [
            {
                "id": "temperature",
                "title": "Temperature (ERA5)",
                "source": "ERA5",
                "frequency": "daily",
                "latest_date": "2024-01-01",
                "days_since_update": 1,
                "row_count": 100,
            }
        ],
    }

    monkeypatch.setattr(
        data_status_service,
        "get_freshness_payload",
        lambda: payload,
    )

    response = client.get("/api/metadata/freshness")
    assert response.status_code == 200
    body = response.json()
    assert body["datasets"][0]["id"] == "temperature"

