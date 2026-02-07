"""Compute Vegetation Condition Index (VCI) from NDVI timeseries.

VCI Formula: VCI = (NDVI - NDVI_min) / (NDVI_max - NDVI_min) * 100

Baseline period: 2001-2020 (MODIS data availability).
Using a fixed baseline ensures VCI values are comparable over time.
"""

from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

DEFAULT_INPUT_FILE = Path("data/timeseries/vegetation/ndvi_district_16day.parquet")
DEFAULT_OUTPUT_DIR = Path("data/timeseries/indices/vci")

# Fixed baseline period for VCI calculation (MODIS era)
BASELINE_START_YEAR = 2001
BASELINE_END_YEAR = 2020


def load_ndvi(input_file: Path) -> pd.DataFrame:
    if not input_file.exists():
        raise SystemExit(f"NDVI input not found: {input_file}")
    return pd.read_parquet(input_file)


def compute_vci(
    df: pd.DataFrame,
    baseline_start: int = BASELINE_START_YEAR,
    baseline_end: int = BASELINE_END_YEAR,
) -> pd.DataFrame:
    """Compute VCI using a fixed baseline period for min/max NDVI.

    Args:
        df: NDVI data with columns: date, district_id, ndvi
        baseline_start: Start year of baseline period (default: 2001)
        baseline_end: End year of baseline period (default: 2020)

    Returns:
        DataFrame with VCI values (0-100 scale) and baseline statistics
    """
    df = df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df["year"] = df["date"].dt.year
    if "period_key" not in df.columns:
        df["period_key"] = df["date"].dt.strftime("%m-%d")

    df["ndvi"] = pd.to_numeric(df["ndvi"], errors="coerce")

    # Use FIXED baseline period (2001-2020 for MODIS era)
    # This ensures VCI values are comparable over time
    baseline_data = df[
        (df["year"] >= baseline_start) & (df["year"] <= baseline_end)
    ]

    if baseline_data.empty:
        print(f"Warning: No data in baseline period {baseline_start}-{baseline_end}. "
              f"Using all available data as fallback.")
        baseline_data = df

    baseline = (
        baseline_data.groupby(["district_id", "period_key"])["ndvi"]
        .agg(["min", "max", "mean", "std"])
        .reset_index()
        .rename(columns={
            "min": "baseline_min",
            "max": "baseline_max",
            "mean": "baseline_mean",
            "std": "baseline_std",
        })
    )

    df = df.drop(
        columns=[col for col in ["baseline_min", "baseline_max", "baseline_mean",
                                  "baseline_std", "vci"] if col in df.columns]
    )
    df = df.merge(baseline, on=["district_id", "period_key"], how="left")

    rng = df["baseline_max"] - df["baseline_min"]
    df["vci"] = ((df["ndvi"] - df["baseline_min"]) / rng) * 100.0
    df.loc[rng == 0, "vci"] = None
    df["vci"] = df["vci"].clip(lower=0, upper=100)

    # Add baseline period metadata
    df["baseline_period"] = f"{baseline_start}-{baseline_end}"

    df["date"] = df["date"].dt.date
    return df


def write_partitions(df: pd.DataFrame, output_dir: Path) -> None:
    output_dir.mkdir(parents=True, exist_ok=True)
    df = df.sort_values(["district_id", "date"])
    for year, part in df.groupby("year"):
        target = output_dir / f"{int(year)}.parquet"
        part.to_parquet(target, index=False, compression="zstd")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Compute VCI from NDVI 16-day district time series."
    )
    parser.add_argument(
        "--input-file",
        type=Path,
        default=DEFAULT_INPUT_FILE,
        help="Input NDVI Parquet file.",
    )
    parser.add_argument(
        "--output-dir",
        type=Path,
        default=DEFAULT_OUTPUT_DIR,
        help="Output directory for VCI Parquet partitions.",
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
    df = load_ndvi(args.input_file)
    print(f"Using baseline period: {args.baseline_start}-{args.baseline_end}")
    vci_df = compute_vci(
        df,
        baseline_start=args.baseline_start,
        baseline_end=args.baseline_end,
    )
    write_partitions(vci_df, args.output_dir)
    print(f"Wrote VCI partitions to {args.output_dir}")


if __name__ == "__main__":
    main()
