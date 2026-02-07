"""Service for computing climatology (historical averages) and moving averages.

Climatology baseline periods:
- Temperature/Rainfall: 1991-2020 (WMO standard)
- Vegetation (NDVI/VCI): 2001-2020 (MODIS era)
"""

from __future__ import annotations

import logging
from datetime import date
from typing import Dict, List, Optional, Tuple

import pandas as pd

from app.config import settings
from app.data.duckdb_client import db_client

logger = logging.getLogger(__name__)

# Baseline periods by variable type
BASELINE_PERIODS: Dict[str, Tuple[int, int]] = {
    "temp_mean": (1991, 2020),
    "temp_min": (1991, 2020),
    "temp_max": (1991, 2020),
    "precipitation": (1991, 2020),
    "precipitation_anomaly": (1991, 2020),
    "ndvi": (2001, 2020),
    "vci": (2001, 2020),
}

# Data paths for climatology computation
CLIMATOLOGY_SOURCES: Dict[str, Dict[str, str]] = {
    "temp_mean": {
        "path": "timeseries/temperature/district_daily",
        "column": "temp_mean",
        "frequency": "daily",
    },
    "temp_min": {
        "path": "timeseries/temperature/district_daily",
        "column": "temp_min",
        "frequency": "daily",
    },
    "temp_max": {
        "path": "timeseries/temperature/district_daily",
        "column": "temp_max",
        "frequency": "daily",
    },
    "precipitation": {
        "path": "timeseries/rainfall/chirps_district_daily",
        "column": "rainfall_mm",
        "frequency": "daily",
    },
    "ndvi": {
        "path": "timeseries/vegetation/ndvi_district_16day.parquet",
        "column": "ndvi",
        "frequency": "16day",
    },
}


def get_baseline_period(variable_id: str) -> Tuple[int, int]:
    """Get the baseline period for a variable."""
    return BASELINE_PERIODS.get(variable_id, (1991, 2020))


def compute_climatology(
    district_id: str,
    variable_id: str,
) -> Optional[List[Dict]]:
    """Compute climatology (historical average) for a district and variable.

    Returns a list of dicts with:
    - period_key: MM-DD for daily data, MM for monthly
    - mean: average value for that period
    - std: standard deviation
    - min: minimum value
    - max: maximum value
    """
    source = CLIMATOLOGY_SOURCES.get(variable_id)
    if not source:
        logger.warning(f"No climatology source defined for {variable_id}")
        return None

    baseline_start, baseline_end = get_baseline_period(variable_id)
    path = source["path"]
    column = source["column"]
    frequency = source["frequency"]

    # Build parquet source path
    source_path = settings.data_dir / path
    if source_path.is_dir():
        parquet_source = f"{source_path.as_posix()}/*.parquet"
    elif source_path.exists():
        parquet_source = source_path.as_posix()
    else:
        logger.warning(f"Climatology source not found: {source_path}")
        return None

    # Determine period key format based on frequency
    if frequency == "daily":
        period_expr = "STRFTIME(CAST(date AS DATE), '%m-%d')"
    elif frequency == "16day":
        # Use month-day but group by 16-day periods
        period_expr = "STRFTIME(CAST(date AS DATE), '%m-%d')"
    else:
        period_expr = "STRFTIME(CAST(date AS DATE), '%m')"

    sql = f"""
        SELECT
            {period_expr} AS period_key,
            AVG({column}) AS mean,
            STDDEV({column}) AS std,
            MIN({column}) AS min_val,
            MAX({column}) AS max_val
        FROM read_parquet('{parquet_source}')
        WHERE CAST(district_id AS VARCHAR) = ?
          AND EXTRACT(YEAR FROM CAST(date AS DATE)) >= {baseline_start}
          AND EXTRACT(YEAR FROM CAST(date AS DATE)) <= {baseline_end}
          AND {column} IS NOT NULL
        GROUP BY {period_expr}
        ORDER BY period_key
    """

    try:
        df = db_client.fetch_df(sql, str(district_id))
    except Exception as exc:
        logger.warning(f"Climatology query failed for {district_id}/{variable_id}: {exc}")
        return None

    if df.empty:
        return None

    result = []
    for _, row in df.iterrows():
        result.append({
            "period_key": row["period_key"],
            "mean": float(row["mean"]) if pd.notna(row["mean"]) else None,
            "std": float(row["std"]) if pd.notna(row["std"]) else None,
            "min": float(row["min_val"]) if pd.notna(row["min_val"]) else None,
            "max": float(row["max_val"]) if pd.notna(row["max_val"]) else None,
        })

    return result


def compute_moving_average(
    points: List[Dict],
    window: int = 7,
) -> List[Dict]:
    """Compute moving average for a time series.

    Args:
        points: List of dicts with 'date' and 'value' keys
        window: Window size for moving average (default: 7 days)

    Returns:
        List of dicts with 'date' and 'value' (moving average)
    """
    if not points or len(points) < window:
        return []

    # Convert to DataFrame for easy rolling computation
    df = pd.DataFrame(points)
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values("date")

    # Compute rolling mean
    df["ma"] = df["value"].rolling(window=window, min_periods=window).mean()

    # Filter out NaN values (first window-1 points)
    df = df.dropna(subset=["ma"])

    result = []
    for _, row in df.iterrows():
        result.append({
            "date": row["date"].date() if hasattr(row["date"], "date") else row["date"],
            "value": float(row["ma"]),
        })

    return result


def get_climatology_for_dates(
    climatology: List[Dict],
    dates: List[date],
) -> List[Optional[float]]:
    """Map climatology values to specific dates.

    Args:
        climatology: List of climatology dicts with period_key and mean
        dates: List of dates to get climatology for

    Returns:
        List of climatology means for each date (None if not found)
    """
    if not climatology:
        return [None] * len(dates)

    # Build lookup dict
    lookup = {item["period_key"]: item["mean"] for item in climatology}

    result = []
    for d in dates:
        period_key = d.strftime("%m-%d")
        result.append(lookup.get(period_key))

    return result
