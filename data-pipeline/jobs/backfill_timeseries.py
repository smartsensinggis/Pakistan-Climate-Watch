"""Batch backfill helper for temperature and rainfall downloads."""

from __future__ import annotations

import argparse
from datetime import date
from typing import Iterable, List

from data_pipeline.jobs import download_rainfall, download_temperature


def iter_year_ranges(start_year: int, end_year: int) -> Iterable[tuple[str, str]]:
    """Yield ISO start/end date tuples per calendar year."""
    for year in range(start_year, end_year + 1):
        start = date(year, 1, 1)
        end = date(year, 12, 31)
        yield start.isoformat(), end.isoformat()


def run_backfill(
    datasets: List[str],
    start_year: int,
    end_year: int,
) -> None:
    """Run the requested dataset downloads year by year."""
    if start_year > end_year:
        raise ValueError("start_year must be <= end_year")

    for start_iso, end_iso in iter_year_ranges(start_year, end_year):
        if "temperature" in datasets:
            download_temperature.download_temperature(
                start_date=start_iso,
                end_date=end_iso,
            )
        if "rainfall" in datasets:
            download_rainfall.download_rainfall(
                start_date=start_iso,
                end_date=end_iso,
            )


def parse_args():
    parser = argparse.ArgumentParser(
        description="Backfill temperature/rainfall district series year by year."
    )
    parser.add_argument(
        "--datasets",
        nargs="+",
        choices=["temperature", "rainfall"],
        default=["temperature", "rainfall"],
        help="Datasets to backfill (default: both).",
    )
    parser.add_argument(
        "--start-year",
        type=int,
        required=True,
        help="First year to backfill (e.g. 2010).",
    )
    parser.add_argument(
        "--end-year",
        type=int,
        required=True,
        help="Last year to backfill (e.g. 2024).",
    )
    return parser.parse_args()


def main():
    args = parse_args()
    run_backfill(args.datasets, args.start_year, args.end_year)


if __name__ == "__main__":
    main()

