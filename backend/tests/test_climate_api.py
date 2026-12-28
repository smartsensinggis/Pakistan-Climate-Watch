from datetime import date

from fastapi.testclient import TestClient

from app.main import app
from app.schemas.climate import LocationResult
from app.services import climate_analysis_service


def test_climate_location_search_is_mounted(monkeypatch):
    monkeypatch.setattr(
        climate_analysis_service,
        "get_location_results",
        lambda query: [
            LocationResult(
                name=f"{query}, Punjab, Pakistan",
                latitude=31.52,
                longitude=74.36,
                country="Pakistan",
                admin1="Punjab",
            )
        ],
    )
    client = TestClient(app)

    response = client.get("/api/climate/locations", params={"query": "Lahore"})

    assert response.status_code == 200
    result = response.json()["results"][0]
    assert result["country"] == "Pakistan"
    assert result["latitude"] == 31.52


def test_climate_location_search_rejects_short_queries():
    client = TestClient(app)

    response = client.get("/api/climate/locations", params={"query": "L"})

    assert response.status_code == 422


def test_climate_anomaly_endpoint_returns_chart_data(monkeypatch):
    location = LocationResult(
        name="Lahore, Punjab, Pakistan",
        latitude=31.52,
        longitude=74.36,
        country="Pakistan",
        admin1="Punjab",
    )
    monkeypatch.setattr(
        climate_analysis_service,
        "calculate_anomalies",
        lambda _request: {
            "location": location,
            "variable": "temperature_2m_mean",
            "frequency": "monthly",
            "unit": "°C",
            "requested_start_date": date(2021, 1, 1),
            "requested_end_date": date(2021, 1, 31),
            "actual_start_date": date(2021, 1, 1),
            "actual_end_date": date(2021, 1, 1),
            "normal_start_year": 1991,
            "normal_end_year": 2020,
            "source": "Open-Meteo Historical Weather API",
            "model": "ERA5-Land",
            "attribution": "Weather data by Open-Meteo.com",
            "points": [
                {
                    "date": date(2021, 1, 1),
                    "value": 12.0,
                    "normal": 10.0,
                    "anomaly": 2.0,
                }
            ],
        },
    )
    client = TestClient(app)

    response = client.post(
        "/api/climate/anomalies",
        json={
            "location_name": location.name,
            "latitude": location.latitude,
            "longitude": location.longitude,
            "variable": "temperature_2m_mean",
            "frequency": "monthly",
            "start_date": "2021-01-01",
            "end_date": "2021-01-31",
            "normal_start_year": 1991,
            "normal_end_year": 2020,
        },
    )

    assert response.status_code == 200
    assert response.json()["points"][0]["anomaly"] == 2.0
    assert response.json()["model"] == "ERA5-Land"


def test_current_endpoint_labels_time_as_validity_not_observation(monkeypatch):
    monkeypatch.setattr(
        climate_analysis_service,
        "get_current_conditions",
        lambda location: {
            "location": location,
            "valid_at": "2026-12-19T12:30",
            "temperature_c": 18.0,
            "precipitation_mm": 0.0,
            "relative_humidity_percent": 45,
            "wind_speed_kmh": 8.0,
            "source": "Open-Meteo Forecast API",
            "model": "Open-Meteo best match",
            "attribution": "Weather data by Open-Meteo.com",
        },
    )
    client = TestClient(app)

    response = client.get(
        "/api/climate/current",
        params={"name": "Lahore", "latitude": 31.52, "longitude": 74.36},
    )

    assert response.status_code == 200
    assert response.json()["valid_at"] == "2026-12-19T12:30"
    assert "observed_at" not in response.json()
