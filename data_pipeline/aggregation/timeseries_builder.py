from __future__ import annotations

from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Literal, Optional

import duckdb
import numpy as np
import pandas as pd
from shapely import wkb


@dataclass(frozen=True)
class Paths:
    data_dir: Path

    @property
    def rainfall_daily_glob(self) -> str:
        return str(self.data_dir / "timeseries" / "rainfall" / "chirps_district_daily" / "*.parquet")

    @property
    def temperature_daily_glob(self) -> str:
        return str(self.data_dir / "timeseries" / "temperature" / "district_daily" / "*.parquet")

    @property
    def districts_parquet(self) -> Path:
        # Prefer mapped if present
        mapped = self.data_dir / "vector" / "regions" / "pakistan-districts.mapped.parquet"
        return mapped if mapped.exists() else (self.data_dir / "vector" / "regions" / "pakistan-districts.parquet")


def _connect() -> duckdb.DuckDBPyConnection:
    conn = duckdb.connect()
    # For centroid calc if needed elsewhere; safe even if already installed.
    try:
        conn.execute("INSTALL spatial")
        conn.execute("LOAD spatial")
    except Exception:
        pass
    return conn


def load_monthly_precip(paths: Paths) -> pd.DataFrame:
    """Monthly precipitation totals per district (mm)."""
    conn = _connect()
    sql = f"""
        SELECT
            CAST(date_trunc('month', CAST(date AS DATE)) AS DATE) AS date,
            CAST(district_id AS VARCHAR) AS district_id,
            MIN(district_name) AS district_name,
            MIN(province_id) AS province_id,
            MIN(province_name) AS province_name,
            SUM(rainfall_mm) AS precipitation_mm
        FROM read_parquet('{paths.rainfall_daily_glob}')
        GROUP BY 1, 2
        ORDER BY 2, 1
    """
    df = conn.execute(sql).fetchdf()
    if df.empty:
        return df
    df["date"] = pd.to_datetime(df["date"]).dt.date
    return df


def load_monthly_temperature(paths: Paths) -> pd.DataFrame:
    """
    Monthly temperature aggregates per district (°C).
    
    Returns DataFrame with columns:
        - temp_mean: Average of daily mean temperatures (monthly mean)
        - temp_min: Average of daily minimum temperatures (mean diurnal minimum)
        - temp_max: Average of daily maximum temperatures (mean diurnal maximum)
    
    Important Notes:
        temp_min and temp_max represent MEAN diurnal extremes, NOT absolute 
        monthly extremes. This aggregation method is specifically designed for 
        Hargreaves PET calculation, which requires mean monthly temperature 
        range (Hargreaves & Samani, 1985).
        
        All climate extreme indices (HWDI, TN90p, GDD, frost days) are computed 
        directly from daily temperature data and do not use these monthly 
        aggregates.
    
    References:
        Hargreaves, G.H., & Samani, Z.A. (1985). Reference crop 
        evapotranspiration from temperature. Applied Engineering in 
        Agriculture, 1(2), 96-99. https://doi.org/10.13031/2013.26773
    """
    conn = _connect()
    sql = f"""
        SELECT
            CAST(date_trunc('month', CAST(date AS DATE)) AS DATE) AS date,
            CAST(district_id AS VARCHAR) AS district_id,
            MIN(district_name) AS district_name,
            MIN(province_id) AS province_id,
            MIN(province_name) AS province_name,
            AVG(temp_mean) AS temp_mean,
            AVG(temp_min) AS temp_min,
            AVG(temp_max) AS temp_max
        FROM read_parquet('{paths.temperature_daily_glob}')
        GROUP BY 1, 2
        ORDER BY 2, 1
    """
    df = conn.execute(sql).fetchdf()
    if df.empty:
        return df
    df["date"] = pd.to_datetime(df["date"]).dt.date
    return df


def load_district_latitudes(paths: Paths) -> pd.DataFrame:
    """Return district_id -> latitude (degrees), computed from polygon centroid."""
    df = pd.read_parquet(paths.districts_parquet, columns=["district_id", "geometry"])
    lats: list[float] = []
    for geom in df["geometry"].tolist():
        try:
            g = wkb.loads(geom)
            lats.append(float(g.centroid.y))
        except Exception:
            lats.append(float("nan"))
    out = pd.DataFrame({"district_id": df["district_id"].astype(str), "lat": lats})
    out = out.dropna(subset=["lat"])
    return out


def _ra_mj_m2_day(latitude_deg: float, month: int) -> float:
    """Approximate extraterrestrial radiation Ra for mid-month day, FAO56 (MJ/m^2/day)."""
    # Mid-month day of year approximation
    # (not perfect, but OK for PET approximation for SPEI)
    mid_doy_by_month = [15, 45, 74, 105, 135, 166, 196, 227, 258, 288, 319, 349]
    J = mid_doy_by_month[month - 1]
    phi = np.deg2rad(latitude_deg)
    dr = 1 + 0.033 * np.cos(2 * np.pi / 365 * J)
    delta = 0.409 * np.sin(2 * np.pi / 365 * J - 1.39)
    ws = np.arccos(np.clip(-np.tan(phi) * np.tan(delta), -1.0, 1.0))
    Gsc = 0.0820  # MJ m^-2 min^-1
    Ra = (24 * 60 / np.pi) * Gsc * dr * (
        ws * np.sin(phi) * np.sin(delta) + np.cos(phi) * np.cos(delta) * np.sin(ws)
    )
    return float(Ra)


def compute_monthly_pet_hargreaves(
    monthly_temp: pd.DataFrame,
    latitudes: pd.DataFrame,
) -> pd.DataFrame:
    """Compute monthly PET (mm) per district using Hargreaves (FAO56)."""
    df = monthly_temp.merge(latitudes, on="district_id", how="inner")
    if df.empty:
        return df
    dates = pd.to_datetime(df["date"])
    df["_month"] = dates.dt.month
    df["_year"] = dates.dt.year
    df["_days"] = dates.dt.days_in_month
    # Ra per row
    df["_ra"] = [ _ra_mj_m2_day(lat, int(m)) for lat, m in zip(df["lat"].astype(float), df["_month"].astype(int)) ]
    tmean = pd.to_numeric(df["temp_mean"], errors="coerce")
    tmin = pd.to_numeric(df["temp_min"], errors="coerce")
    tmax = pd.to_numeric(df["temp_max"], errors="coerce")
    td = (tmax - tmin).clip(lower=0)
    et0_mm_day = 0.0023 * (tmean + 17.8) * np.sqrt(td) * pd.to_numeric(df["_ra"], errors="coerce")
    df["pet_mm"] = (et0_mm_day * pd.to_numeric(df["_days"], errors="coerce")).astype(float)
    cols = ["date", "district_id", "district_name", "province_id", "province_name", "pet_mm"]
    out = df[cols].copy()
    out["date"] = pd.to_datetime(out["date"]).dt.date
    return out


def ensure_monthly_grid(
    df: pd.DataFrame,
    value_col: str,
    start_year: int,
    end_year: int,
) -> pd.DataFrame:
    """Ensure each district has a complete monthly grid between start/end years (inclusive)."""
    months = pd.date_range(date(start_year, 1, 1), date(end_year, 12, 1), freq="MS")
    base = pd.DataFrame({"date": months.date})
    districts = sorted(df["district_id"].astype(str).unique().tolist())
    grid = (
        pd.MultiIndex.from_product([districts, base["date"].tolist()], names=["district_id", "date"])
        .to_frame(index=False)
    )
    merged = grid.merge(df, on=["district_id", "date"], how="left")
    # Keep static metadata as first non-null within district
    for meta in ["district_name", "province_id", "province_name"]:
        if meta in merged.columns:
            merged[meta] = merged.groupby("district_id")[meta].transform(lambda s: s.ffill().bfill())
    return merged

