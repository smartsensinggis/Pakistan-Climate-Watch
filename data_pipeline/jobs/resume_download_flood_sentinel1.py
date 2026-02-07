"""Resume Sentinel-1 flood downloads from the latest saved month.

This script looks at existing parquet partitions on disk to find the latest
saved date, then resumes from the *next month* up to the *last completed month*.

Run from repo root inside your conda env:
  python data-pipeline/jobs/resume_download_flood_sentinel1.py

Print-only (no download):
  python data-pipeline/jobs/resume_download_flood_sentinel1.py --print-only

Custom dirs (if you stored data somewhere else previously):
  python data-pipeline/jobs/resume_download_flood_sentinel1.py --extent-dir D:\\old\\flood_extent --frequency-dir D:\\old\\flood_water_frequency
"""

from __future__ import annotations

import argparse
import sys
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import pandas as pd

# Ensure repo root is on sys.path so `import data_pipeline...` works even when
# executing this file via `python data-pipeline/jobs/...` on Windows.
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))

from data_pipeline.jobs.download_flood_sentinel1 import download_flood_sentinel1


DEFAULT_EXTENT_DIR = Path("data/timeseries/flood/flood_extent")
DEFAULT_FREQUENCY_DIR = Path("data/timeseries/flood/flood_water_frequency")


def _max_date_in_folder(folder: Path) -> Optional[date]:
    if not folder.exists() or not folder.is_dir():
        return None
    files = list(folder.glob("*.parquet"))
    if not files:
        return None

    latest: Optional[date] = None
    for p in files:
        try:
            df = pd.read_parquet(p, columns=["date"])
        except Exception:
            continue
        if df is None or df.empty or "date" not in df.columns:
            continue
        d = pd.to_datetime(df["date"], errors="coerce").max()
        if pd.isna(d):
            continue
        d_date = d.date()
        latest = d_date if latest is None or d_date > latest else latest
    return latest


def _next_month_start(d: date) -> date:
    return date(d.year + (d.month // 12), (d.month % 12) + 1, 1)


def _last_day_of_prev_month(today: date) -> date:
    return date(today.year, today.month, 1) - timedelta(days=1)


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Resume Sentinel-1 flood downloads from latest saved month.")
    p.add_argument("--extent-dir", default=str(DEFAULT_EXTENT_DIR), help="Folder containing flood extent year parquets.")
    p.add_argument(
        "--frequency-dir",
        default=str(DEFAULT_FREQUENCY_DIR),
        help="Folder containing flood water frequency year parquets.",
    )
    p.add_argument("--threshold-db", type=float, default=-17.0, help="VV backscatter threshold in dB (default: -17).")
    p.add_argument("--scale", type=int, default=30, help="Scale in meters (default: 30).")
    p.add_argument(
        "--end-date",
        help="Optional end date (YYYY-MM-DD). Default: last day of previous month.",
    )
    p.add_argument("--print-only", action="store_true", help="Only print computed start/end, do not download.")
    return p.parse_args()


def main() -> None:
    args = parse_args()
    extent_dir = Path(args.extent_dir)
    freq_dir = Path(args.frequency_dir)

    max_extent = _max_date_in_folder(extent_dir)
    max_freq = _max_date_in_folder(freq_dir)

    print("Extent dir:", extent_dir)
    print("Frequency dir:", freq_dir)
    print("Latest extent date:", max_extent.isoformat() if max_extent else "None")
    print("Latest frequency date:", max_freq.isoformat() if max_freq else "None")

    # We download both products together, so choose a safe resume point:
    # use the *earliest* of the two maxima to avoid leaving one behind.
    known = [d for d in [max_extent, max_freq] if d is not None]
    if not known:
        raise SystemExit(
            "No existing flood parquet data found in those folders. "
            "Place your old year files there or run download_flood_sentinel1.py with a manual --start-date."
        )

    last_saved = min(known)
    if max_extent and max_freq and max_extent != max_freq:
        print("⚠️  Extent and frequency latest dates differ; resuming from the earlier one to be safe.")

    start = _next_month_start(last_saved)
    end = date.fromisoformat(args.end_date) if args.end_date else _last_day_of_prev_month(date.today())

    print("Computed resume range:", start.isoformat(), "→", end.isoformat())
    if start > end:
        print("Nothing to do (start is after end).")
        return

    if args.print_only:
        return

    download_flood_sentinel1(
        start_date=start.isoformat(),
        end_date=end.isoformat(),
        threshold_db=args.threshold_db,
        scale=args.scale,
    )


if __name__ == "__main__":
    main()

