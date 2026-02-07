"""Audit Sentinel-1 flood outputs (extent + water frequency) for missing months/districts.

Usage (run from repo root, in your conda env):
  python data-pipeline/jobs/audit_flood_sentinel1_outputs.py
  python data-pipeline/jobs/audit_flood_sentinel1_outputs.py --kind extent
  python data-pipeline/jobs/audit_flood_sentinel1_outputs.py --kind frequency
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Dict, List, Tuple

import pandas as pd

# Ensure repo root is on sys.path so this script can be run from anywhere.
REPO_ROOT = Path(__file__).resolve().parents[2]
if str(REPO_ROOT) not in sys.path:
    sys.path.insert(0, str(REPO_ROOT))


EXTENT_DIR = Path("data/timeseries/flood/flood_extent")
FREQUENCY_DIR = Path("data/timeseries/flood/flood_water_frequency")


def _year_files(folder: Path) -> List[Path]:
    if not folder.exists():
        return []
    files = [p for p in folder.glob("*.parquet") if p.stem.isdigit() and len(p.stem) == 4]
    return sorted(files, key=lambda p: int(p.stem))


def _read_minimal(path: Path) -> pd.DataFrame:
    df = pd.read_parquet(path)
    if "date" not in df.columns:
        raise ValueError(f"Missing 'date' column in {path}")
    if "district_id" not in df.columns:
        raise ValueError(f"Missing 'district_id' column in {path}")
    # Normalize and keep only what's needed for audits.
    out = df[["date", "district_id"]].copy()
    out["date"] = pd.to_datetime(out["date"], errors="coerce")
    out["district_id"] = out["district_id"].astype(str)
    out = out.dropna(subset=["date"])
    out["year"] = out["date"].dt.year
    out["month"] = out["date"].dt.month
    return out


def _audit_folder(label: str, folder: Path) -> None:
    print(f"\n=== {label} ===")
    print(f"Folder: {folder}")
    files = _year_files(folder)
    if not files:
        print("No year parquet partitions found.")
        return

    print("Year files:", ", ".join(p.name for p in files))

    combined_parts: List[pd.DataFrame] = []
    for p in files:
        df = _read_minimal(p)
        df["_file"] = p.name
        combined_parts.append(df)

    all_df = pd.concat(combined_parts, ignore_index=True) if combined_parts else pd.DataFrame()
    if all_df.empty:
        print("No rows found across partitions.")
        return

    min_d = all_df["date"].min()
    max_d = all_df["date"].max()
    print(f"Overall date range: {min_d.date().isoformat()} → {max_d.date().isoformat()}")
    print(f"Unique months: {all_df[['year','month']].drop_duplicates().shape[0]}")
    print(f"Unique districts: {all_df['district_id'].nunique()}")

    # Missing months within each year file (based on month numbers present).
    by_year: Dict[int, List[int]] = {}
    for year, part in all_df.groupby("year"):
        months = sorted(int(m) for m in part["month"].dropna().unique())
        by_year[int(year)] = months

    for year in sorted(by_year.keys()):
        months = by_year[year]
        missing = [m for m in range(1, 13) if m not in months]
        present_str = ", ".join(f"{m:02d}" for m in months) if months else "(none)"
        missing_str = ", ".join(f"{m:02d}" for m in missing) if missing else "(none)"
        print(f"- {year}: months present [{present_str}] | missing [{missing_str}]")

    # Duplicates: district_id + date more than once (across concatenated partitions).
    dup = (
        all_df.groupby(["district_id", "date"])
        .size()
        .reset_index(name="count")
        .query("count > 1")
        .sort_values(["count"], ascending=False)
    )
    if len(dup) > 0:
        print(f"⚠️  Duplicates found (district_id+date): {len(dup)} rows. Top 10:")
        print(dup.head(10).to_string(index=False))
    else:
        print("✅ No duplicates (district_id+date).")

    # District completeness per month label.
    month_counts = (
        all_df.groupby(["date"])["district_id"]
        .nunique()
        .reset_index(name="district_count")
        .sort_values("date")
    )
    max_count = int(month_counts["district_count"].max())
    min_count = int(month_counts["district_count"].min())
    print(f"Districts per month: min={min_count} max={max_count}")

    incomplete = month_counts[month_counts["district_count"] < max_count]
    if len(incomplete) > 0:
        print(f"⚠️  Months with fewer districts than max ({max_count}): {len(incomplete)}")
        print(incomplete.tail(12).to_string(index=False))
    else:
        print("✅ All months have consistent district coverage (based on max observed).")


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Audit Sentinel-1 flood parquet outputs.")
    p.add_argument(
        "--kind",
        choices=["extent", "frequency", "both"],
        default="both",
        help="Which product to audit.",
    )
    return p.parse_args()


def main() -> None:
    args = parse_args()
    if args.kind in ("extent", "both"):
        _audit_folder("Flood extent (km²)", EXTENT_DIR)
    if args.kind in ("frequency", "both"):
        _audit_folder("Flood water frequency (%)", FREQUENCY_DIR)


if __name__ == "__main__":
    main()

