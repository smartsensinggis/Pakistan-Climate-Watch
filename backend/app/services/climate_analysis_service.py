"""Location-based climate normals and anomaly calculations."""

from __future__ import annotations

import threading
import time
from calendar import monthrange
from datetime import date, datetime, timedelta
from typing import Any
from zoneinfo import ZoneInfo

import pandas as pd

from app.config import settings
from app.schemas.climate import ClimateAnalysisRequest, LocationResult
from app.services import open_meteo_client
from app.services.open_meteo_client import DAILY_VARIABLES, OpenMeteoError

_ARCHIVE_CACHE: dict[tuple[Any, ...], tuple[float, dict[str, Any]]] = {}
_CACHE_LOCK = threading.Lock()
_ARCHIVE_CACHE_MAX_SIZE = 64
_ARCHIVE_DELAY_DAYS = 5
_PAKISTAN_TIMEZONE = ZoneInfo("Asia/Karachi")


class ClimateDataUnavailable(RuntimeError):
    """Raised when a valid request has no usable data from the provider."""


def _latest_available_date() -> date:
    return _current_date() - timedelta(days=_ARCHIVE_DELAY_DAYS)


def _current_date() -> date:
    return datetime.now(_PAKISTAN_TIMEZONE).date()


def _archive_data(
    latitude: float,
    longitude: float,
    start_date: date,
    end_date: date,
    variable: str,
) -> dict[str, Any]:
    key = (latitude, longitude, start_date, end_date, variable)
    now = time.monotonic()
    ttl = max(0, int(settings.cache_ttl))
    with _CACHE_LOCK:
        cached = _ARCHIVE_CACHE.get(key)
        if cached and ttl and now - cached[0] < ttl:
            return cached[1]
        if cached:
            _ARCHIVE_CACHE.pop(key, None)

    payload = open_meteo_client.fetch_daily_archive(
        latitude, longitude, start_date, end_date, variable
    )
    if ttl:
        with _CACHE_LOCK:
            if len(_ARCHIVE_CACHE) >= _ARCHIVE_CACHE_MAX_SIZE:
                _ARCHIVE_CACHE.pop(next(iter(_ARCHIVE_CACHE)))
            _ARCHIVE_CACHE[key] = (now, payload)
    return payload


def _complete_monthly_values(frame: pd.DataFrame, variable: str) -> pd.DataFrame:
    """Aggregate only complete calendar months to avoid biased partial totals/means."""
    if frame.empty:
        return pd.DataFrame(columns=["year", "month", "value"])
    monthly = (
        frame.assign(year=frame["date"].dt.year, month=frame["date"].dt.month)
        .groupby(["year", "month"], as_index=False)
        .agg(
            value=(variable, "sum" if variable == "precipitation_sum" else "mean"),
            observed_days=(variable, "count"),
        )
    )
    monthly["expected_days"] = monthly.apply(
        lambda row: monthrange(int(row["year"]), int(row["month"]))[1], axis=1
    )
    return monthly.loc[
        monthly["observed_days"] == monthly["expected_days"],
        ["year", "month", "value"],
    ]


def _daily_points(
    daily: pd.DataFrame,
    baseline_start: int,
    baseline_end: int,
    analysis_start: date,
    analysis_end: date,
    variable: str,
) -> list[dict[str, Any]]:
    if analysis_start != analysis_end:
        raise ClimateDataUnavailable("Daily analysis requires one reference date.")
    reference_date = analysis_end
    samples = daily.loc[
        daily["date"].dt.year.between(baseline_start, baseline_end)
        & (daily["date"].dt.month == reference_date.month)
        & (daily["date"].dt.day == reference_date.day)
    ].copy()
    expected_years = list(range(baseline_start, baseline_end + 1))
    sample_years = samples["date"].dt.year.tolist()
    if sample_years != expected_years:
        raise ClimateDataUnavailable(
            f"Only {len(samples)} of {len(expected_years)} requested same-date "
            "observations are available."
        )
    if samples.empty:
        return []

    normal = float(samples[variable].mean())
    sample_dates = samples["date"].dt.strftime("%Y-%m-%d").tolist()
    sample_years = samples["date"].dt.year.astype(int).tolist()
    sample_values = samples[variable].astype(float).tolist()
    provisional_flags = (
        samples["_is_provisional"].astype(bool).tolist()
        if "_is_provisional" in samples
        else [False] * len(samples)
    )
    target_index = sample_years.index(reference_date.year)
    target_value = sample_values[target_index]
    target_rank = sum(value <= target_value for value in sample_values)
    target_percentile = target_rank / len(samples) * 100
    points: list[dict[str, Any]] = []
    for sample_date, sample_year, value, is_provisional in zip(
        sample_dates, sample_years, sample_values, provisional_flags, strict=True
    ):
        anomaly = value - normal
        percent_anomaly = (
            (anomaly / normal) * 100
            if variable == "precipitation_sum" and normal > 0
            else None
        )
        points.append(
            {
                "date": date.fromisoformat(sample_date),
                "value": value,
                "normal": normal,
                "anomaly": anomaly,
                "percent_anomaly": percent_anomaly,
                "rank": target_rank if sample_year == reference_date.year else None,
                "percentile": (
                    target_percentile if sample_year == reference_date.year else None
                ),
                "is_provisional": is_provisional,
            }
        )
    return points


def _monthly_points(
    daily: pd.DataFrame,
    baseline_start: int,
    baseline_end: int,
    analysis_start: date,
    analysis_end: date,
    variable: str,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    baseline_daily = daily.loc[
        daily["date"].dt.year.between(baseline_start, baseline_end)
    ]
    target_daily = daily.loc[
        daily["date"].between(pd.Timestamp(analysis_start), pd.Timestamp(analysis_end))
    ]
    baseline_months = _complete_monthly_values(baseline_daily, variable)
    target_months = _complete_monthly_values(target_daily, variable)
    if baseline_months.empty:
        return [], []

    normal_records = (
        baseline_months.groupby("month", as_index=False)
        .agg(
            value=("value", "mean"),
            sample_years=("year", "nunique"),
        )
        .sort_values("month")
    )
    normal_months = normal_records["month"].astype(int).tolist()
    normal_values = normal_records["value"].astype(float).tolist()
    sample_year_counts = normal_records["sample_years"].astype(int).tolist()
    normals = dict(zip(normal_months, normal_values, strict=True))
    monthly_normals = [
        {
            "month": month,
            "value": value,
            "sample_years": sample_years,
        }
        for month, value, sample_years in zip(
            normal_months, normal_values, sample_year_counts, strict=True
        )
    ]
    if target_months.empty:
        return [], monthly_normals

    points: list[dict[str, Any]] = []
    for row in target_months.itertuples(index=False):
        month = int(row.month)
        if month not in normals:
            continue
        value = float(row.value)
        normal = normals[month]
        anomaly = value - normal
        percent_anomaly = (
            (anomaly / normal) * 100
            if variable == "precipitation_sum" and normal > 0
            else None
        )
        points.append(
            {
                "date": date(int(row.year), month, 1),
                "value": value,
                "normal": normal,
                "anomaly": anomaly,
                "percent_anomaly": percent_anomaly,
            }
        )
    return points, monthly_normals


def calculate_anomalies(request: ClimateAnalysisRequest) -> dict[str, Any]:
    """Fetch a selected location's series and calculate its custom-normal anomalies."""
    latest = _latest_available_date()
    is_current_day_analysis = (
        request.frequency == "daily" and request.end_date == _current_date()
    )
    analysis_end = min(request.end_date, latest)
    if request.start_date > analysis_end and not is_current_day_analysis:
        raise ClimateDataUnavailable(
            f"The requested period is newer than the latest expected archive date "
            f"({latest.isoformat()})."
        )

    if request.frequency == "daily":
        start = date(
            request.normal_start_year,
            request.start_date.month,
            request.start_date.day,
        )
        end = analysis_end
    else:
        start = min(request.start_date, date(request.normal_start_year, 1, 1))
        end = max(analysis_end, date(request.normal_end_year, 12, 31))
    payload = _archive_data(
        request.latitude,
        request.longitude,
        start,
        end,
        request.variable,
    )
    daily_data = payload.get("daily") or {}
    dates = daily_data.get("time") or []
    values = daily_data.get(request.variable) or []
    if len(dates) != len(values):
        raise OpenMeteoError("Open-Meteo returned mismatched dates and values.")

    daily = pd.DataFrame({"date": pd.to_datetime(dates), request.variable: values})
    daily[request.variable] = pd.to_numeric(daily[request.variable], errors="coerce")
    daily = daily.dropna(subset=[request.variable]).sort_values("date")
    if daily.empty:
        raise ClimateDataUnavailable("No climate data is available for this request.")

    monthly_normals: list[dict[str, Any]] = []
    if request.frequency == "daily":
        daily["_is_provisional"] = False
        if is_current_day_analysis:
            current_value = open_meteo_client.fetch_current_day_estimate(
                request.latitude,
                request.longitude,
                request.end_date,
                request.variable,
            )
            current_row = pd.DataFrame(
                {
                    "date": [pd.Timestamp(request.end_date)],
                    request.variable: [current_value],
                    "_is_provisional": [True],
                }
            )
            daily = pd.concat([daily, current_row], ignore_index=True).sort_values(
                "date"
            )
        points = _daily_points(
            daily,
            request.normal_start_year,
            request.normal_end_year,
            request.start_date,
            request.end_date if is_current_day_analysis else analysis_end,
            request.variable,
        )
    else:
        points, monthly_normals = _monthly_points(
            daily,
            request.normal_start_year,
            request.normal_end_year,
            request.start_date,
            analysis_end,
            request.variable,
        )
    if not points:
        raise ClimateDataUnavailable(
            "No complete analysis periods overlap the selected normal period."
        )

    actual_start = points[0]["date"]
    actual_end = points[-1]["date"]
    location = LocationResult(
        name=request.location_name,
        latitude=request.latitude,
        longitude=request.longitude,
    )
    archive_model = open_meteo_client.MODEL_NAMES[
        open_meteo_client.VARIABLE_MODELS[request.variable]
    ]
    return {
        "location": location,
        "variable": request.variable,
        "frequency": request.frequency,
        "unit": DAILY_VARIABLES[request.variable],
        "requested_start_date": request.start_date,
        "requested_end_date": request.end_date,
        "actual_start_date": actual_start,
        "actual_end_date": actual_end,
        "normal_start_year": request.normal_start_year,
        "normal_end_year": request.normal_end_year,
        "source": (
            "Open-Meteo Historical Weather API + Forecast API"
            if is_current_day_analysis
            else "Open-Meteo Historical Weather API"
        ),
        "model": (
            f"{archive_model} + Forecast API (provisional current day)"
            if is_current_day_analysis
            else archive_model
        ),
        "attribution": "Weather data by Open-Meteo.com",
        "points": points,
        "monthly_normals": monthly_normals,
    }


def get_location_results(query: str) -> list[LocationResult]:
    """Return geocoding matches restricted to Pakistan."""
    results = open_meteo_client.search_locations(query)
    return [
        LocationResult(
            name=", ".join(
                str(part)
                for part in (
                    item.get("name"),
                    item.get("admin1"),
                    item.get("country"),
                )
                if part
            ),
            latitude=item["latitude"],
            longitude=item["longitude"],
            country=item.get("country"),
            admin1=item.get("admin1"),
            timezone=item.get("timezone"),
            elevation=item.get("elevation"),
        )
        for item in results
        if item.get("country_code") == "PK"
        and 23 <= item.get("latitude", -999) <= 38
        and 60 <= item.get("longitude", -999) <= 78
    ]


def get_current_conditions(
    location: LocationResult,
) -> dict[str, Any]:
    """Return a distinct current model snapshot for a geocoded location."""
    payload = open_meteo_client.fetch_current_conditions(
        location.latitude, location.longitude
    )
    current = payload.get("current") or {}
    return {
        "location": location,
        "valid_at": current.get("time", ""),
        "temperature_c": current.get("temperature_2m"),
        "precipitation_mm": current.get("precipitation"),
        "relative_humidity_percent": current.get("relative_humidity_2m"),
        "wind_speed_kmh": current.get("wind_speed_10m"),
        "source": "Open-Meteo Forecast API",
        "model": "Open-Meteo best match",
        "attribution": "Weather data by Open-Meteo.com",
    }
