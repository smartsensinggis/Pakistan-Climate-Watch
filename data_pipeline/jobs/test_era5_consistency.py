"""Optional: spot-check one (district, date) from temperature parquet vs live GEE.

Requires GEE auth and existing temperature parquet. Run from repo root:

  python -m data_pipeline.jobs.test_era5_consistency
"""

from __future__ import annotations

import sys
from pathlib import Path

import pandas as pd

REPO_ROOT = Path(__file__).resolve().parents[2]
DATA_DIR = REPO_ROOT / "data" / "timeseries" / "temperature"
SINGLE_FILE = DATA_DIR / "district_daily.parquet"
PARTITION_DIR = DATA_DIR / "district_daily"
TOLERANCE_C = 1.0  # allow 1°C difference (spatial mean vs pixel, rounding)


def _load_parquet_sample():
    """Load parquet and return one row with (district_id, date, temp_mean)."""
    if SINGLE_FILE.exists():
        df = pd.read_parquet(SINGLE_FILE)
    elif PARTITION_DIR.exists():
        files = list(PARTITION_DIR.glob("*.parquet"))
        if not files:
            return None
        df = pd.read_parquet(files[0])
    else:
        return None
    df = df.dropna(subset=["temp_mean"])
    if df.empty:
        return None
    row = df.iloc[0]
    return row["district_id"], str(row["date"])[:10], float(row["temp_mean"])


def _gee_value_for_district_date(district_id, date_str) -> float | None:
    """Query ERA5-Land DAILY_AGGR for one district/date; return mean temp in °C."""
    import ee  # noqa: PLC0415

    from data_pipeline.gee.auth import get_pakistan_districts, initialize_gee
    from data_pipeline.gee.temperature_collections import ERA5_DAILY

    if not initialize_gee():
        return None
    districts = get_pakistan_districts()
    # Filter by district_id (property may be district_id or ADM2_CODE)
    filtered = districts.filter(
        ee.Filter.or_(  # pylint: disable=no-member
            ee.Filter.eq("district_id", str(district_id)),
            ee.Filter.eq("ADM2_CODE", district_id),
        )
    )
    size = filtered.size().getInfo()
    if size == 0:
        return None
    geom = filtered.first().geometry()
    coll = (
        ee.ImageCollection(ERA5_DAILY)
        .filterDate(date_str, _next_day(date_str))
        .select("temperature_2m")
    )
    img = coll.first()
    if img is None:
        return None
    result = img.reduceRegion(
        reducer=ee.Reducer.mean(),  # pylint: disable=no-member
        geometry=geom,
        scale=11000,
        maxPixels=1e11,
    )
    val = result.getInfo().get("temperature_2m")
    if val is None:
        return None
    return float(val) - 273.15


def _next_day(iso_date: str) -> str:
    from datetime import date, timedelta

    d = date.fromisoformat(iso_date)
    return (d + timedelta(days=1)).isoformat()


def main() -> int:
    sample = _load_parquet_sample()
    if sample is None:
        print("No temperature parquet found; run regeneration first.", file=sys.stderr)
        return 0  # skip is not failure

    district_id, date_str, parquet_c = sample
    print(f"Spot-check: district_id={district_id}, date={date_str}, parquet temp_mean={parquet_c:.2f} °C")

    gee_c = _gee_value_for_district_date(district_id, date_str)
    if gee_c is None:
        print("Could not get GEE value (auth or no image).", file=sys.stderr)
        return 1

    diff = abs(parquet_c - gee_c)
    if diff > TOLERANCE_C:
        print(f"MISMATCH: parquet={parquet_c:.2f} °C, GEE={gee_c:.2f} °C (diff={diff:.2f})", file=sys.stderr)
        return 1

    print(f"GEE temp_mean={gee_c:.2f} °C — within {TOLERANCE_C} °C of parquet. OK.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
