"""Remove old ERA5 temperature parquet and re-download using DAILY_AGGR.

Run from repo root so paths resolve correctly. Requires GEE auth.

Use the same date range as your existing historical data (e.g. full history):

  python -m data_pipeline.jobs.regenerate_temperature_era5 --start-year YYYY --end-year YYYY
  python -m data_pipeline.jobs.regenerate_temperature_era5 --start-date YYYY-MM-DD --end-date YYYY-MM-DD
"""

from __future__ import annotations

import argparse
import shutil
from pathlib import Path

from data_pipeline.jobs.download_temperature import download_temperature

# Same paths as download_temperature.py (relative to repo root)
TEMPERATURE_DIR = Path("data/timeseries/temperature")
OUTPUT_FILE = TEMPERATURE_DIR / "district_daily.parquet"
OUTPUT_DIR = TEMPERATURE_DIR / "district_daily"


def remove_existing() -> None:
    """Delete existing temperature parquet file and year-partition directory."""
    if OUTPUT_FILE.exists():
        OUTPUT_FILE.unlink()
        print(f"Removed {OUTPUT_FILE}")
    if OUTPUT_DIR.exists():
        shutil.rmtree(OUTPUT_DIR)
        print(f"Removed {OUTPUT_DIR}/")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Regenerate ERA5 temperature data (DAILY_AGGR): remove old parquet, then re-download."
    )
    parser.add_argument("--start-year", type=int, help="First calendar year (use with --end-year).")
    parser.add_argument("--end-year", type=int, help="Last calendar year (use with --start-year).")
    parser.add_argument("--start-date", type=str, metavar="YYYY-MM-DD", help="Start date (use with --end-date).")
    parser.add_argument("--end-date", type=str, metavar="YYYY-MM-DD", help="End date (use with --start-date).")
    parser.add_argument(
        "--no-delete",
        action="store_true",
        help="Skip deleting existing files (append/overwrite only).",
    )
    args = parser.parse_args()

    if args.start_year is not None and args.end_year is not None:
        start_date = f"{args.start_year}-01-01"
        end_date = f"{args.end_year}-12-31"
    elif args.start_date and args.end_date:
        start_date = args.start_date
        end_date = args.end_date
    else:
        parser.error("Provide either (--start-year and --end-year) or (--start-date and --end-date).")

    if not args.no_delete:
        remove_existing()

    # Use partition_by_year for multi-year to avoid large in-memory frames
    partition_by_year = "-" in start_date and "-" in end_date
    if partition_by_year:
        try:
            y1, y2 = int(start_date[:4]), int(end_date[:4])
            partition_by_year = y2 - y1 >= 1
        except ValueError:
            partition_by_year = False

    print(f"Downloading temperature (ERA5-Land DAILY_AGGR) {start_date} → {end_date} ...")
    download_temperature(
        start_date=start_date,
        end_date=end_date,
        partition_by_year=partition_by_year,
    )
    print("Done.")


if __name__ == "__main__":
    main()
