from __future__ import annotations

from dataclasses import dataclass
from typing import Iterable, Literal, Optional

import os

# climate-indices uses numba JIT by default; on some Windows setups it can fail to compile
# due to logging objects in the module. Disabling JIT keeps it reliable (just slower).
os.environ.setdefault("NUMBA_DISABLE_JIT", "1")

import numpy as np
import pandas as pd
from climate_indices import compute
from climate_indices.indices import Distribution
from climate_indices import indices


@dataclass(frozen=True)
class SpiConfig:
    scales: tuple[int, ...] = (3, 6, 12)
    distribution: Distribution = Distribution.gamma
    periodicity: compute.Periodicity = compute.Periodicity.monthly
    calibration_start_year: int = 1980
    calibration_end_year: int = 2020


def _month_index(dates: list[pd.Timestamp], start_year: int) -> np.ndarray:
    # 0-based month index from start_year-01
    return np.array([(d.year - start_year) * 12 + (d.month - 1) for d in dates], dtype=int)


def compute_spi_monthly(
    monthly_precip: pd.DataFrame,
    config: SpiConfig,
) -> dict[int, pd.DataFrame]:
    """Compute SPI for each scale. Returns {scale: dataframe} with columns:
    date, district_id, district_name, province_id, province_name, spi{scale}
    """
    df = monthly_precip.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["district_id", "date"])

    start_year = int(df["date"].dt.year.min())
    end_year = int(df["date"].dt.year.max())
    
    # Clamp calibration to available range
    cal_start = max(config.calibration_start_year, start_year)
    cal_end = min(config.calibration_end_year, end_year)
    cal_years = cal_end - cal_start + 1
    
    # Warn if calibration period was truncated due to data availability
    if cal_start > config.calibration_start_year or cal_end < config.calibration_end_year:
        print(
            f"WARNING: SPI calibration period truncated to {cal_start}-{cal_end} ({cal_years} years) "
            f"due to data availability (data range: {start_year}-{end_year}). "
            f"Standard calibration: {config.calibration_start_year}-{config.calibration_end_year}. "
            f"SPI values may not be directly comparable across districts with different calibration periods."
        )
    
    # Validate minimum calibration period (WMO recommends 30+ years, enforce 20 minimum)
    if cal_years < 20:
        raise ValueError(
            f"Insufficient calibration period for SPI: {cal_start}-{cal_end} ({cal_years} years). "
            f"SPI requires at least 20 years for reliable statistics (WMO recommends 30+). "
            f"Data range: {start_year}-{end_year}."
        )

    out_by_scale: dict[int, list[pd.DataFrame]] = {s: [] for s in config.scales}

    for district_id, g in df.groupby("district_id", sort=False):
        g = g.sort_values("date")
        values = pd.to_numeric(g["precipitation_mm"], errors="coerce").to_numpy(dtype=float)
        # climate_indices expects 1D, with missing as np.nan is ok; it will output nan.
        for scale in config.scales:
            spi = indices.spi(
                values=values,
                scale=scale,
                distribution=config.distribution,
                data_start_year=start_year,
                calibration_year_initial=cal_start,
                calibration_year_final=cal_end,
                periodicity=config.periodicity,
            )
            col = f"spi{scale}"
            part = g[["date", "district_id", "district_name", "province_id", "province_name"]].copy()
            part[col] = spi
            out_by_scale[scale].append(part)

    result: dict[int, pd.DataFrame] = {}
    for scale, parts in out_by_scale.items():
        if not parts:
            result[scale] = pd.DataFrame()
            continue
        merged = pd.concat(parts, ignore_index=True)
        merged["date"] = pd.to_datetime(merged["date"]).dt.date
        # Drop nan (first months will be nan due to scale)
        merged = merged.dropna(subset=[f"spi{scale}"])
        result[scale] = merged
    return result

