from __future__ import annotations

import argparse
from pathlib import Path

import pandas as pd

from data_pipeline.aggregation.parquet_writer import write_yearly_partitions
from data_pipeline.aggregation.timeseries_builder import (
    Paths,
    compute_monthly_pet_hargreaves,
    load_district_latitudes,
    load_monthly_precip,
    load_monthly_temperature,
)
from data_pipeline.indices.spi_calculator import SpiConfig, compute_spi_monthly
from data_pipeline.indices.spei_calculator import SpeiConfig, compute_spei_monthly


def main() -> None:
    parser = argparse.ArgumentParser(description="Compute climate indices (SPI/SPEI) from local Parquet time-series.")
    parser.add_argument("--data-dir", default="data", help="Base data directory (default: data)")
    parser.add_argument("--cal-start", type=int, default=1991, help="Calibration start year (default: 1991)")
    parser.add_argument("--cal-end", type=int, default=2020, help="Calibration end year (default: 2020)")
    args = parser.parse_args()

    data_dir = Path(args.data_dir)
    paths = Paths(data_dir=data_dir)

    print("Loading monthly precipitation (CHIRPS)...")
    monthly_p = load_monthly_precip(paths)
    if monthly_p.empty:
        raise SystemExit("No monthly precipitation data found. Ensure rainfall Parquet exists.")

    print("Loading monthly temperature (ERA5)...")
    monthly_t = load_monthly_temperature(paths)
    if monthly_t.empty:
        raise SystemExit("No monthly temperature data found. Ensure temperature Parquet exists.")

    print("Computing district latitudes...")
    lats = load_district_latitudes(paths)

    print("Computing monthly PET (Hargreaves)...")
    monthly_pet = compute_monthly_pet_hargreaves(monthly_t, lats)
    if monthly_pet.empty:
        raise SystemExit("Failed to compute PET. Check district geometries and temperature data.")

    # SPI
    spi_cfg = SpiConfig(calibration_start_year=args.cal_start, calibration_end_year=args.cal_end)
    print(f"Computing SPI scales {spi_cfg.scales}...")
    spi_by_scale = compute_spi_monthly(monthly_p, spi_cfg)

    spi_dir = data_dir / "timeseries" / "indices" / "spi"
    spi_dir.mkdir(parents=True, exist_ok=True)
    for scale, df in spi_by_scale.items():
        if df.empty:
            print(f"SPI-{scale}: no rows")
            continue
        # Rename to match backend variable_id ("spi3", "spi6", "spi12")
        col_old = f"spi{scale}"
        col_new = f"spi{scale}"
        df = df.rename(columns={col_old: col_new})
        # write as spi{scale}_monthly_YYYY.parquet in same folder
        df["_year"] = pd.to_datetime(df["date"]).dt.year
        for year, part in df.groupby("_year"):
            out = spi_dir / f"spi{scale}_monthly_{int(year)}.parquet"
            part = part.drop(columns=["_year"])
            part.to_parquet(out, index=False)
        print(f"SPI-{scale}: wrote years {int(df['_year'].min())}->{int(df['_year'].max())}")

    # SPEI-6
    spei_cfg = SpeiConfig(calibration_start_year=args.cal_start, calibration_end_year=args.cal_end)
    print(f"Computing SPEI-{spei_cfg.scale}...")
    spei_df = compute_spei_monthly(monthly_p, monthly_pet, spei_cfg)
    spei_dir = data_dir / "timeseries" / "indices" / "spei"
    spei_dir.mkdir(parents=True, exist_ok=True)
    if not spei_df.empty:
        spei_df["_year"] = pd.to_datetime(spei_df["date"]).dt.year
        for year, part in spei_df.groupby("_year"):
            out = spei_dir / f"spei{spei_cfg.scale}_monthly_{int(year)}.parquet"
            part = part.drop(columns=["_year"])
            part.to_parquet(out, index=False)
        print(f"SPEI-{spei_cfg.scale}: wrote years {int(spei_df['_year'].min())}->{int(spei_df['_year'].max())}")
    else:
        print("SPEI: no rows")

    print("Done.")


if __name__ == "__main__":
    main()

