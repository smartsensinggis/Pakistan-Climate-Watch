"""Compute monthly precipitation anomalies from CHIRPS district daily data.

Baseline period: WMO standard 1991-2020 climatological reference period.
This ensures anomalies are comparable over time and don't shift as new data is added.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

DEFAULT_INPUT_DIR = Path("data/timeseries/rainfall/chirps_district_daily")
DEFAULT_INPUT_FILE = Path("data/timeseries/rainfall/chirps_district_daily.parquet")
DEFAULT_OUTPUT_DIR = Path("data/timeseries/rainfall/precipitation_anomaly")

# WMO standard climatological baseline period
BASELINE_START_YEAR = 1991
BASELINE_END_YEAR = 2020


def load_rainfall(input_dir: Path, input_file: Path) -> pd.DataFrame:
    if input_dir.exists() and input_dir.is_dir():
        files = sorted(input_dir.glob("*.parquet"))
        if not files:
            raise SystemExit(f"No Parquet files found in {input_dir}.")
        return pd.concat([pd.read_parquet(f) for f in files], ignore_index=True)
    if input_file.exists():
        return pd.read_parquet(input_file)
    raise SystemExit(
        f"No rainfall input found. Expected {input_dir} or {input_file}."
    )


def compute_monthly_anomalies(
    df: pd.DataFrame,
    baseline_start: int = BASELINE_START_YEAR,
    baseline_end: int = BASELINE_END_YEAR,
) -> pd.DataFrame:
    """Compute monthly precipitation anomalies using a fixed baseline period.

    Args:
        df: Daily rainfall data with columns: date, district_id, district_name,
            province_id, province_name, rainfall_mm
        baseline_start: Start year of baseline period (default: 1991)
        baseline_end: End year of baseline period (default: 2020)

    Returns:
        DataFrame with monthly anomalies (anomaly_mm, anomaly_pct) and
        baseline statistics (baseline_mean_mm)
    """
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df["year"] = df["date"].dt.year
    df["month"] = df["date"].dt.month

    group_cols = [
        "district_id",
        "district_name",
        "province_id",
        "province_name",
        "year",
        "month",
    ]
    monthly = (
        df.groupby(group_cols, dropna=False)["rainfall_mm"]
        .sum()
        .reset_index()
        .rename(columns={"rainfall_mm": "monthly_total_mm"})
    )

    # Use FIXED baseline period (WMO standard: 1991-2020)
    # This ensures anomalies don't shift as new data is added
    baseline_data = monthly[
        (monthly["year"] >= baseline_start) & (monthly["year"] <= baseline_end)
    ]

    if baseline_data.empty:
        print(f"Warning: No data in baseline period {baseline_start}-{baseline_end}. "
              f"Using all available data as fallback.")
        baseline_data = monthly

    baseline = (
        baseline_data.groupby(["district_id", "month"], dropna=False)["monthly_total_mm"]
        .mean()
        .reset_index()
        .rename(columns={"monthly_total_mm": "baseline_mean_mm"})
    )

    # Also compute baseline std for potential z-score calculations
    baseline_std = (
        baseline_data.groupby(["district_id", "month"], dropna=False)["monthly_total_mm"]
        .std()
        .reset_index()
        .rename(columns={"monthly_total_mm": "baseline_std_mm"})
    )
    baseline = baseline.merge(baseline_std, on=["district_id", "month"], how="left")

    monthly = monthly.merge(baseline, on=["district_id", "month"], how="left")
    monthly["anomaly_mm"] = monthly["monthly_total_mm"] - monthly["baseline_mean_mm"]
    monthly["anomaly_pct"] = (
        monthly["anomaly_mm"] / monthly["baseline_mean_mm"]
    ) * 100.0
    monthly.loc[monthly["baseline_mean_mm"] == 0, "anomaly_pct"] = None

    # Add baseline period metadata
    monthly["baseline_period"] = f"{baseline_start}-{baseline_end}"

    monthly["date"] = pd.to_datetime(
        monthly["year"].astype(str)
        + "-"
        + monthly["month"].astype(str).str.zfill(2)
        + "-01"
    ).dt.date
    return monthly


def write_partitions(df: pd.DataFrame, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    df = df.sort_values(["district_id", "date"])
    for year, part in df.groupby("year"):
        target = output_dir / f"{int(year)}.parquet"
        part.to_parquet(target, index=False, compression="zstd")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Compute monthly precipitation anomalies by district."
    )
    parser.add_argument(
        "--input-dir",
        type=Path,
        default=DEFAULT_INPUT_DIR,
        help="Directory with yearly CHIRPS district parquet files.",
    )
    parser.add_argument(
        "--input-file",
        type=Path,
        default=DEFAULT_INPUT_FILE,
        help="Single CHIRPS district parquet file fallback.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Output directory for precipitation anomaly parquet files.",
    )
    parser.add_argument(
        "--baseline-start",
        type=int,
        default=BASELINE_START_YEAR,
        help=f"Start year of baseline period (default: {BASELINE_START_YEAR}).",
    )
    parser.add_argument(
        "--baseline-end",
        type=int,
        default=BASELINE_END_YEAR,
        help=f"End year of baseline period (default: {BASELINE_END_YEAR}).",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    df = load_rainfall(args.input_dir, args.input_file)
    print(f"Using baseline period: {args.baseline_start}-{args.baseline_end}")
    anomalies = compute_monthly_anomalies(
        df,
        baseline_start=args.baseline_start,
        baseline_end=args.baseline_end,
    )
    write_partitions(anomalies, args.output_dir)
    print(f"Wrote anomalies to {args.output_dir}")


if __name__ == "__main__":
    main()
