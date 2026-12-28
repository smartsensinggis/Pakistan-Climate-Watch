"""Small HTTP client for Open-Meteo's geocoding, archive, and forecast APIs."""

from __future__ import annotations

from datetime import date
from typing import Any

import httpx


GEOCODING_URL = "https://geocoding-api.open-meteo.com/v1/search"
ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
DAILY_VARIABLES = {
    "temperature_2m_mean": "°C",
    "temperature_2m_max": "°C",
    "temperature_2m_min": "°C",
    "precipitation_sum": "mm",
}
VARIABLE_MODELS = {
    "temperature_2m_mean": "era5_land",
    "temperature_2m_max": "era5_land",
    "temperature_2m_min": "era5_land",
    "precipitation_sum": "era5",
}
MODEL_NAMES = {
    "era5_land": "ERA5-Land",
    "era5": "ERA5",
}


class OpenMeteoError(RuntimeError):
    """Raised when an Open-Meteo request fails or returns an invalid response."""


def _get_json(url: str, params: dict[str, Any]) -> dict[str, Any]:
    try:
        with httpx.Client(
            timeout=25.0, headers={"User-Agent": "PakistanClimateAnalytics/1.0"}
        ) as client:
            response = client.get(url, params=params)
            response.raise_for_status()
            payload = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        raise OpenMeteoError("Open-Meteo could not fulfill the request.") from exc

    if not isinstance(payload, dict) or payload.get("error"):
        reason = payload.get("reason") if isinstance(payload, dict) else None
        raise OpenMeteoError(reason or "Open-Meteo returned an invalid response.")
    return payload


def search_locations(query: str) -> list[dict[str, Any]]:
    """Search named places, restricted to Pakistan."""
    payload = _get_json(
        GEOCODING_URL,
        {
            "name": query,
            "count": 10,
            "language": "en",
            "format": "json",
            "countryCode": "PK",
        },
    )
    results = payload.get("results", [])
    return results if isinstance(results, list) else []


def fetch_daily_archive(
    latitude: float,
    longitude: float,
    start_date: date,
    end_date: date,
    variable: str,
) -> dict[str, Any]:
    """Fetch one daily variable from a historical model that supports it."""
    if variable not in DAILY_VARIABLES:
        raise ValueError(f"Unsupported climate variable: {variable}")

    return _get_json(
        ARCHIVE_URL,
        {
            "latitude": latitude,
            "longitude": longitude,
            "start_date": start_date.isoformat(),
            "end_date": end_date.isoformat(),
            "daily": variable,
            "timezone": "Asia/Karachi",
            "temperature_unit": "celsius",
            "precipitation_unit": "mm",
            "models": VARIABLE_MODELS[variable],
        },
    )


def fetch_current_day_estimate(
    latitude: float,
    longitude: float,
    target_date: date,
    variable: str,
) -> float:
    """Fetch today's provisional model estimate for daily anomaly analysis."""
    if variable not in DAILY_VARIABLES:
        raise ValueError(f"Unsupported climate variable: {variable}")

    params: dict[str, Any] = {
        "latitude": latitude,
        "longitude": longitude,
        "timezone": "Asia/Karachi",
        "forecast_days": 1,
        "temperature_unit": "celsius",
        "precipitation_unit": "mm",
    }
    if variable == "temperature_2m_mean":
        params["hourly"] = "temperature_2m"
    else:
        params["daily"] = variable

    payload = _get_json(FORECAST_URL, params)
    if variable == "temperature_2m_mean":
        hourly = payload.get("hourly") or {}
        values = [
            value
            for timestamp, value in zip(
                hourly.get("time", []),
                hourly.get("temperature_2m", []),
                strict=True,
            )
            if timestamp[:10] == target_date.isoformat() and value is not None
        ]
        if len(values) != 24:
            raise OpenMeteoError(
                "A complete 24-hour temperature estimate is not available for today."
            )
        return sum(values) / len(values)

    daily = payload.get("daily") or {}
    dates = daily.get("time", [])
    values = daily.get(variable, [])
    try:
        value = values[dates.index(target_date.isoformat())]
    except (ValueError, IndexError) as exc:
        raise OpenMeteoError(
            "The current-day estimate is not available for the selected date."
        ) from exc
    if value is None:
        raise OpenMeteoError(
            "The current-day estimate is not available for the selected variable."
        )
    return float(value)


def fetch_current_conditions(latitude: float, longitude: float) -> dict[str, Any]:
    """Fetch a separate current-model snapshot; it is not a historical observation."""
    return _get_json(
        FORECAST_URL,
        {
            "latitude": latitude,
            "longitude": longitude,
            "current": (
                "temperature_2m,precipitation,relative_humidity_2m," "wind_speed_10m"
            ),
            "timezone": "Asia/Karachi",
            "temperature_unit": "celsius",
            "precipitation_unit": "mm",
            "wind_speed_unit": "kmh",
        },
    )
