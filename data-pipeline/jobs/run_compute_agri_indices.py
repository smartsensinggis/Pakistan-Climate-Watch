from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

from data_pipeline.aggregation.timeseries_builder import Paths, load_monthly_temperature
from data_pipeline.indices.rainfall_extremes_calculator import (
    RainExtremesConfig,
    compute_cdd_yearly,
    compute_r20mm_yearly,
)


def _write_yearly(df: pd.DataFrame, out_dir: Path, prefix: str) -> None:
    if df.empty:
        print(f"{prefix}: no rows")
        return
    out_dir.mkdir(parents=True, exist_ok=True)
    df["_year"] = pd.to_datetime(df["date"]).dt.year
    years = sorted(int(y) for y in df["_year"].dropna().unique())
    for year, part in df.groupby("_year"):
        out = out_dir / f"{prefix}_yearly_{int(year)}.parquet"
        part = part.drop(columns=["_year"])
        part.to_parquet(out, index=False)
    print(f"{prefix}: wrote years {years[0]}->{years[-1]}")


def main() -> None:
    parser = argparse.ArgumentParser(
        description="Compute agricultural/extreme indices (CDD, R20mm, GDD) from local daily Parquet."
    )
    parser.add_argument("--data-dir", default="data", help="Base data directory (default: data)")
    parser.add_argument("--dry-threshold-mm", type=float, default=1.0, help="Dry day threshold for CDD (mm)")
    parser.add_argument("--r20-threshold-mm", type=float, default=20.0, help="Heavy rain threshold for R20mm (mm)")
    parser.add_argument("--gdd-base-c", type=float, default=10.0, help="Base temperature for GDD (°C)")
    args = parser.parse_args()

    data_dir = Path(args.data_dir)
    paths = Paths(data_dir=data_dir)

    # Rainfall extremes
    rain_glob = str(data_dir / "timeseries" / "rainfall" / "chirps_district_daily" / "*.parquet")
    cfg = RainExtremesConfig(dry_threshold_mm=args.dry_threshold_mm, r20_threshold_mm=args.r20_threshold_mm)

    print("Computing CDD (yearly max consecutive dry days)...")
    cdd = compute_cdd_yearly(rain_glob, cfg)
    out_dir = data_dir / "timeseries" / "indices" / "etccdi"
    _write_yearly(cdd, out_dir, "cdd")

    print("Computing R20mm (yearly heavy rain days)...")
    r20 = compute_r20mm_yearly(rain_glob, cfg)
    _write_yearly(r20, out_dir, "r20mm")

    # GDD (from daily temp_mean) – yearly sum of max(0, Tmean - base)
    print("Computing GDD (yearly)...")
    # Use DuckDB to sum from daily temperature parquet directly (fast)
    import duckdb

    temp_glob = str(data_dir / "timeseries" / "temperature" / "district_daily" / "*.parquet")
    conn = duckdb.connect()
    sql = f"""
        SELECT
            CAST(CAST(EXTRACT(year FROM CAST(date AS DATE)) AS INTEGER) AS VARCHAR) || '-12-31' AS date,
            CAST(district_id AS VARCHAR) AS district_id,
            MIN(district_name) AS district_name,
            MIN(province_id) AS province_id,
            MIN(province_name) AS province_name,
            SUM(GREATEST(0, temp_mean - {float(args.gdd_base_c)})) AS gdd
        FROM read_parquet('{temp_glob}')
        GROUP BY 1, 2
        ORDER BY 2, 1
    """
    gdd = conn.execute(sql).fetchdf()
    if not gdd.empty:
        gdd["date"] = pd.to_datetime(gdd["date"]).dt.date
        gdd["district_id"] = gdd["district_id"].astype(str)
    _write_yearly(gdd, out_dir, "gdd")

    print("Done.")


if __name__ == "__main__":
    main()

