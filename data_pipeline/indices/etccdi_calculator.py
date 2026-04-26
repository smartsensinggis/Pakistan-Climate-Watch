from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from typing import Iterable

import numpy as np
import pandas as pd


@dataclass(frozen=True)
class EtccdiConfig:
    # For TN90p baseline (1980-2020 = stable long baseline)
    calibration_start_year: int = 1980
    calibration_end_year: int = 2020
    # Heatwave threshold for HWDI
    hwdi_tmax_threshold_c: float = 40.0
    # GDD base temperature (°C)
    gdd_base_c: float = 10.0


def _max_consecutive_true(mask: np.ndarray) -> int:
    if mask.size == 0:
        return 0
    # Compute lengths of runs of True
    max_run = 0
    run = 0
    for v in mask:
        if v:
            run += 1
            if run > max_run:
                max_run = run
        else:
            run = 0
    return int(max_run)


def compute_hwdi_yearly(temp_df: pd.DataFrame, config: EtccdiConfig) -> pd.DataFrame:
    """Heat Wave Duration Index: longest run of days where Tmax > threshold."""
    df = temp_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df = df.sort_values(["district_id", "date"])
    df["_year"] = df["date"].dt.year
    df["_hot"] = pd.to_numeric(df["temp_max"], errors="coerce") > config.hwdi_tmax_threshold_c
    out_rows: list[dict] = []
    for (district_id, year), g in df.groupby(["district_id", "_year"], sort=False):
        mask = g["_hot"].to_numpy(dtype=bool)
        out_rows.append(
            {
                "date": date(int(year), 12, 31),
                "district_id": str(district_id),
                "district_name": g["district_name"].iloc[0],
                "province_id": g["province_id"].iloc[0],
                "province_name": g["province_name"].iloc[0],
                "hwdi": _max_consecutive_true(mask),
            }
        )
    return pd.DataFrame(out_rows)


def compute_gdd_yearly(temp_df: pd.DataFrame, config: EtccdiConfig) -> pd.DataFrame:
    """Growing Degree Days: sum(max(0, Tmean - base)) over the year."""
    df = temp_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df["_year"] = df["date"].dt.year
    tmean = pd.to_numeric(df["temp_mean"], errors="coerce")
    df["_gdd_day"] = (tmean - config.gdd_base_c).clip(lower=0)
    agg = (
        df.groupby(["district_id", "_year"], sort=False)
        .agg(
            district_name=("district_name", "first"),
            province_id=("province_id", "first"),
            province_name=("province_name", "first"),
            gdd=("__gdd_day__" if "__gdd_day__" in df.columns else "_gdd_day", "sum"),
        )
        .reset_index()
    )
    # Above groupby uses fallback column name; normalize
    if "__gdd_day__" in agg.columns:
        agg = agg.rename(columns={"__gdd_day__": "gdd"})
    agg["date"] = agg["_year"].apply(lambda y: date(int(y), 12, 31))
    return agg[["date", "district_id", "district_name", "province_id", "province_name", "gdd"]]


def compute_tn90p_thresholds(temp_df: pd.DataFrame, config: EtccdiConfig) -> pd.DataFrame:
    """Compute TN90p thresholds per district and day-of-year on baseline years."""
    df = temp_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df["_year"] = df["date"].dt.year
    baseline = df[
        (df["_year"] >= config.calibration_start_year)
        & (df["_year"] <= config.calibration_end_year)
    ].copy()
    if baseline.empty:
        raise ValueError("No baseline rows available for TN90p threshold computation.")
    
    # Remove Feb 29 to use 365-day calendar (standard for ETCCDI indices)
    # This ensures consistent day-of-year across leap and non-leap years
    # Reference: Zhang et al. (2011), ETCCDI documentation
    baseline = baseline[~((baseline["date"].dt.month == 2) & (baseline["date"].dt.day == 29))]
    
    baseline["_doy"] = baseline["date"].dt.dayofyear
    baseline["temp_min"] = pd.to_numeric(baseline["temp_min"], errors="coerce")
    thresholds = (
        baseline.groupby(["district_id", "_doy"])["temp_min"]
        .quantile(0.9, interpolation="linear")
        .reset_index()
        .rename(columns={"temp_min": "tn90_threshold"})
    )
    thresholds["district_id"] = thresholds["district_id"].astype(str)
    thresholds["_doy"] = thresholds["_doy"].astype(int)
    return thresholds


def compute_tn90p_yearly(temp_df: pd.DataFrame, thresholds: pd.DataFrame) -> pd.DataFrame:
    """Compute TN90p: % of days where Tmin > baseline 90th percentile for that day-of-year."""
    df = temp_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    
    # Remove Feb 29 to match 365-day calendar used in threshold computation
    df = df[~((df["date"].dt.month == 2) & (df["date"].dt.day == 29))]
    
    df["_year"] = df["date"].dt.year
    df["_doy"] = df["date"].dt.dayofyear.astype(int)
    df["district_id"] = df["district_id"].astype(str)
    df["temp_min"] = pd.to_numeric(df["temp_min"], errors="coerce")
    df = df.merge(thresholds, on=["district_id", "_doy"], how="left")
    df["_hot_night"] = df["temp_min"] > df["tn90_threshold"]
    agg = (
        df.groupby(["district_id", "_year"], sort=False)
        .agg(
            district_name=("district_name", "first"),
            province_id=("province_id", "first"),
            province_name=("province_name", "first"),
            hot_nights=("__hot__" if "__hot__" in df.columns else "_hot_night", "sum"),
            total_days=("temp_min", "count"),
        )
        .reset_index()
    )
    if "__hot__" in agg.columns:
        agg = agg.rename(columns={"__hot__": "hot_nights"})
    agg["tn90p"] = (agg["hot_nights"] / agg["total_days"]) * 100.0
    agg["date"] = agg["_year"].apply(lambda y: date(int(y), 12, 31))
    return agg[["date", "district_id", "district_name", "province_id", "province_name", "tn90p"]]

