"""Monthly refresh pipeline for all portal variables."""

from __future__ import annotations

import argparse
import subprocess
import sys
from datetime import date, timedelta
from pathlib import Path

import pandas as pd


def _latest_date_from_dir(path: Path) -> date | None:
    if not path.exists() or not path.is_dir():
        return None
    files = sorted(path.glob("*.parquet"))
    if not files:
        return None
    df = pd.read_parquet(files[-1], columns=["date"])
    if df.empty:
        return None
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    latest = df["date"].max()
    if pd.isna(latest):
        return None
    return latest.date()


def _latest_date_from_file(path: Path) -> date | None:
    if not path.exists() or not path.is_file():
        return None
    df = pd.read_parquet(path, columns=["date"])
    if df.empty:
        return None
    df["date"] = pd.to_datetime(df["date"], errors="coerce")
    latest = df["date"].max()
    if pd.isna(latest):
        return None
    return latest.date()


def _run(args: list[str]) -> None:
    print("Running:", " ".join(args))
    subprocess.run(args, check=True)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Monthly refresh for portal datasets.")
    parser.add_argument(
        "--end-date",
        help="Override end date (YYYY-MM-DD). Defaults to today (NDVI) or yesterday (daily).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    today = date.today()
    end_date_daily = date.fromisoformat(args.end_date) if args.end_date else today - timedelta(days=1)
    end_date_ndvi = date.fromisoformat(args.end_date) if args.end_date else today

    temp_dir = Path("data/timeseries/temperature/district_daily")
    rain_dir = Path("data/timeseries/rainfall/chirps_district_daily")
    ndvi_file = Path("data/timeseries/vegetation/ndvi_district_16day.parquet")

    temp_latest = _latest_date_from_dir(temp_dir)
    rain_latest = _latest_date_from_dir(rain_dir)
    ndvi_latest = _latest_date_from_file(ndvi_file)

    temp_start = (temp_latest + timedelta(days=1)) if temp_latest else end_date_daily - timedelta(days=35)
    rain_start = (rain_latest + timedelta(days=1)) if rain_latest else end_date_daily - timedelta(days=35)
    ndvi_start = (ndvi_latest + timedelta(days=1)) if ndvi_latest else end_date_ndvi - timedelta(days=45)

    python = sys.executable

    _run(
        [
            python,
            "-m",
            "data_pipeline.jobs.download_temperature",
            "--start-date",
            temp_start.isoformat(),
            "--end-date",
            end_date_daily.isoformat(),
            "--partition-by-year",
        ]
    )
    _run(
        [
            python,
            "-m",
            "data_pipeline.jobs.download_rainfall",
            "--start-date",
            rain_start.isoformat(),
            "--end-date",
            end_date_daily.isoformat(),
            "--partition-by-year",
        ]
    )
    _run(
        [
            python,
            "-m",
            "data_pipeline.jobs.download_ndvi",
            "--start-date",
            ndvi_start.isoformat(),
            "--end-date",
            end_date_ndvi.isoformat(),
        ]
    )

    _run(
        [
            python,
            "-m",
            "data_pipeline.jobs.download_flood_sentinel1",
            "--start-date",
            rain_start.isoformat(),
            "--end-date",
            end_date_ndvi.isoformat(),
        ]
    )

    # Derived variables
    _run([python, "-m", "backend.scripts.calculate_precipitation_anomaly"])
    _run([python, "-m", "backend.scripts.calculate_vci"])

    # Indices from updated time series
    _run([python, "-m", "data_pipeline.jobs.run_compute_indices"])
    _run([python, "-m", "data_pipeline.jobs.run_compute_agri_indices"])

    print("Monthly refresh complete.")


if __name__ == "__main__":
    main()

