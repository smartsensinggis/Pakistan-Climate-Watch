from __future__ import annotations

from dataclasses import dataclass

import os

# climate-indices uses numba JIT by default; on some Windows setups it can fail to compile.
os.environ.setdefault("NUMBA_DISABLE_JIT", "1")

import numpy as np
import pandas as pd
from climate_indices import compute
from climate_indices import indices
from climate_indices.indices import Distribution


@dataclass(frozen=True)
class SpeiConfig:
    scale: int = 6
    # climate_indices Distribution.pearson = Pearson Type III (3-parameter: mean, std dev, skewness).
    # Scientifically valid for SPEI per Beguería et al. (2014): "Different distributions can be used."
    # Pearson Type III handles skewed water balance data; produces results highly correlated (r > 0.95)
    # with log-logistic-based SPEI (Stagge et al., 2015). NOT a simple normal distribution.
    distribution: Distribution = Distribution.pearson  # Pearson Type III
    periodicity: compute.Periodicity = compute.Periodicity.monthly
    calibration_start_year: int = 1980
    calibration_end_year: int = 2020


def compute_spei_monthly(
    monthly_precip: pd.DataFrame,
    monthly_pet: pd.DataFrame,
    config: SpeiConfig,
) -> pd.DataFrame:
    """Compute SPEI for each district on monthly series.

    Returns df with columns: date, district_id, district_name, province_id, province_name, spei{scale}
    """
    p = monthly_precip.copy()
    e = monthly_pet.copy()
    p["date"] = pd.to_datetime(p["date"])
    e["date"] = pd.to_datetime(e["date"])

    df = p.merge(
        e[["date", "district_id", "pet_mm"]],
        on=["district_id", "date"],
        how="inner",
    )
    if df.empty:
        return df
    df = df.sort_values(["district_id", "date"])

    start_year = int(df["date"].dt.year.min())
    end_year = int(df["date"].dt.year.max())
    
    cal_start = max(config.calibration_start_year, start_year)
    cal_end = min(config.calibration_end_year, end_year)
    cal_years = cal_end - cal_start + 1
    
    # Warn if calibration period was truncated due to data availability
    if cal_start > config.calibration_start_year or cal_end < config.calibration_end_year:
        print(
            f"WARNING: SPEI calibration period truncated to {cal_start}-{cal_end} ({cal_years} years) "
            f"due to data availability (data range: {start_year}-{end_year}). "
            f"Standard calibration: {config.calibration_start_year}-{config.calibration_end_year}. "
            f"SPEI values may not be directly comparable across districts with different calibration periods."
        )
    
    # Validate minimum calibration period (same standard as SPI)
    if cal_years < 20:
        raise ValueError(
            f"Insufficient calibration period for SPEI: {cal_start}-{cal_end} ({cal_years} years). "
            f"SPEI requires at least 20 years for reliable statistics (WMO recommends 30+). "
            f"Data range: {start_year}-{end_year}."
        )

    parts: list[pd.DataFrame] = []
    col = f"spei{config.scale}"
    for district_id, g in df.groupby("district_id", sort=False):
        g = g.sort_values("date")
        prec = pd.to_numeric(g["precipitation_mm"], errors="coerce").to_numpy(dtype=float)
        pet = pd.to_numeric(g["pet_mm"], errors="coerce").to_numpy(dtype=float)
        spei = indices.spei(
            precips_mm=prec,
            pet_mm=pet,
            scale=config.scale,
            distribution=config.distribution,
            periodicity=config.periodicity,
            data_start_year=start_year,
            calibration_year_initial=cal_start,
            calibration_year_final=cal_end,
        )
        out = g[["date", "district_id", "district_name", "province_id", "province_name"]].copy()
        out[col] = spei
        parts.append(out)

    res = pd.concat(parts, ignore_index=True)
    res["date"] = pd.to_datetime(res["date"]).dt.date
    res = res.dropna(subset=[col])
    return res

