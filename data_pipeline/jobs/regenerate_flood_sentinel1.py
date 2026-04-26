"""Regenerate Sentinel-1 flood data: optionally remove old parquet, then re-download.

Run from repo root. Requires GEE auth.

  # Report latest date of existing flood data (no download)
  python -m data_pipeline.jobs.regenerate_flood_sentinel1 --report-dates

  # Regenerate: delete existing and download for a date range
  python -m data_pipeline.jobs.regenerate_flood_sentinel1 --start-year 2020 --end-year 2024
  python -m data_pipeline.jobs.regenerate_flood_sentinel1 --start-date 2024-01-01 --end-date 2024-12-31
"""

from __future__ import annotations

import argparse
import shutil
from pathlib import Path

import pandas as pd

# Paths under repo root (same as download_flood_sentinel1.py)
REPO_ROOT = Path(__file__).resolve().parents[2]
EXTENT_DIR = REPO_ROOT / "data" / "timeseries" / "flood" / "flood_extent"
FREQUENCY_DIR = REPO_ROOT / "data" / "timeseries" / "flood" / "flood_water_frequency"


def report_dates() -> None:
    """Scan flood parquet dirs and print min/max date and row counts."""
    print("Flood data (Sentinel-1) – date range in existing parquet:\n")

    for label, base_dir in [("flood_extent", EXTENT_DIR), ("flood_water_frequency", FREQUENCY_DIR)]:
        if not base_dir.exists():
            print(f"  {label}: directory not found ({base_dir})")
            continue
        files = list(base_dir.glob("*.parquet"))
        if not files:
            print(f"  {label}: no .parquet files in {base_dir}")
            continue
        dates: list[str] = []
        total_rows = 0
        for f in sorted(files):
            try:
                df = pd.read_parquet(f, columns=["date"])
            except Exception:
                df = pd.read_parquet(f)
            if "date" not in df.columns:
                print(f"  {label}: no 'date' column in {f.name}")
                continue
            df["date"] = pd.to_datetime(df["date"])
            dates.extend(df["date"].dt.strftime("%Y-%m-%d").tolist())
            total_rows += len(df)
        if not dates:
            print(f"  {label}: no date values in parquet files")
            continue
        min_date = min(dates)
        max_date = max(dates)
        print(f"  {label}:")
        print(f"    From: {min_date}")
        print(f"    To:   {max_date}")
        print(f"    Rows: {total_rows} (files: {len(files)})")
        print()

    print("Data directory (repo root):", REPO_ROOT)


def remove_existing() -> None:
    """Delete existing flood extent and frequency year-partition dirs."""
    for d in (EXTENT_DIR, FREQUENCY_DIR):
        if d.exists():
            shutil.rmtree(d)
            print(f"Removed {d}/")
        else:
            print(f"(No existing dir: {d})")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Regenerate Sentinel-1 flood data (extent + water frequency) or report existing date range."
    )
    parser.add_argument(
        "--report-dates",
        action="store_true",
        help="Only report min/max date and row counts for existing flood parquet; do not download.",
    )
    parser.add_argument("--start-year", type=int, help="First calendar year (use with --end-year).")
    parser.add_argument("--end-year", type=int, help="Last calendar year (use with --start-year).")
    parser.add_argument("--start-date", type=str, metavar="YYYY-MM-DD", help="Start date (use with --end-date).")
    parser.add_argument("--end-date", type=str, metavar="YYYY-MM-DD", help="End date (use with --start-date).")
    parser.add_argument(
        "--no-delete",
        action="store_true",
        help="Skip deleting existing files (append/overwrite by year).",
    )
    args = parser.parse_args()

    if args.report_dates:
        report_dates()
        return

    if args.start_year is not None and args.end_year is not None:
        start_date = f"{args.start_year}-01-01"
        end_date = f"{args.end_year}-12-31"
    elif args.start_date and args.end_date:
        start_date = args.start_date
        end_date = args.end_date
    else:
        parser.error(
            "Provide either --report-dates or (--start-year and --end-year) or (--start-date and --end-date)."
        )

    if not args.no_delete:
        remove_existing()

    from data_pipeline.jobs.download_flood_sentinel1 import download_flood_sentinel1

    print(f"Downloading Sentinel-1 flood (extent + water frequency) {start_date} → {end_date} ...")
    download_flood_sentinel1(start_date=start_date, end_date=end_date)
    print("Done.")


if __name__ == "__main__":
    main()
