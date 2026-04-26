"""Service for computing climatology (historical averages) and moving averages.

Climatology baseline periods:
- Temperature/Rainfall: 1980-2020 (stable long baseline)
- Vegetation (NDVI/VCI): 2001-2020 (MODIS era)
"""

from __future__ import annotations

import logging
from datetime import date, datetime
from typing import Dict, List, Optional, Tuple

import pandas as pd

from app.config import settings  # type: ignore[import-not-found]  # pylint: disable=import-error
from app.data.duckdb_client import db_client  # type: ignore[import-not-found]  # pylint: disable=import-error

logger = logging.getLogger(__name__)  # pylint: disable=invalid-name

# Baseline periods by variable type (temperature/rainfall: 1980-2020 for stable long baseline)
BASELINE_PERIODS: Dict[str, Tuple[int, int]] = {
    "temp_mean": (1980, 2020),
    "temp_min": (1980, 2020),
    "temp_max": (1980, 2020),
    "precipitation": (1980, 2020),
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
    return BASELINE_PERIODS.get(variable_id, (1980, 2020))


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
        logger.warning("No climatology source defined for %s", variable_id)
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
        logger.warning("Climatology source not found: %s", source_path)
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
    except Exception as exc:  # pylint: disable=broad-except
        logger.warning("Climatology query failed for %s/%s: %s", district_id, variable_id, exc)
        return None

    if df.empty:
        return None

    result = []
    for _, row in df.iterrows():
        mean_val, std_val, min_val, max_val = row["mean"], row["std"], row["min_val"], row["max_val"]
        result.append({
            "period_key": row["period_key"],
            "mean": float(mean_val) if bool(pd.notna(mean_val)) else None,
            "std": float(std_val) if bool(pd.notna(std_val)) else None,
            "min": float(min_val) if bool(pd.notna(min_val)) else None,
            "max": float(max_val) if bool(pd.notna(max_val)) else None,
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
        date_val = row["date"]
        if isinstance(date_val, (pd.Timestamp, datetime)):
            date_val = date_val.date()
        result.append({
            "date": date_val,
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
