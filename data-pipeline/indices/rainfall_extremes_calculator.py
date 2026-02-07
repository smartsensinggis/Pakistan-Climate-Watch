from __future__ import annotations

from dataclasses import dataclass
from pathlib import Path

import duckdb
import pandas as pd


@dataclass(frozen=True)
class RainExtremesConfig:
    # Dry day threshold (mm)
    dry_threshold_mm: float = 1.0
    # Heavy rain threshold (mm)
    r20_threshold_mm: float = 20.0


def _connect() -> duckdb.DuckDBPyConnection:
    return duckdb.connect()


def compute_cdd_yearly(
    rainfall_parquet_glob: str,
    config: RainExtremesConfig = RainExtremesConfig(),
) -> pd.DataFrame:
    """CDD: maximum consecutive dry days per district per year.

    A day is "dry" if rainfall_mm < dry_threshold_mm.
    Output date is YYYY-12-31.
    """
    conn = _connect()
    # Window-function approach: create a group id that increments when a dry run starts,
    # then count each run and take max per (district, year).
    sql = f"""
        WITH base AS (
            SELECT
                CAST(date AS DATE) AS date,
                CAST(district_id AS VARCHAR) AS district_id,
                MIN(district_name) AS district_name,
                MIN(province_id) AS province_id,
                MIN(province_name) AS province_name,
                CAST(EXTRACT(year FROM CAST(date AS DATE)) AS INTEGER) AS year,
                CASE WHEN rainfall_mm < {config.dry_threshold_mm} THEN 1 ELSE 0 END AS is_dry
            FROM read_parquet('{rainfall_parquet_glob}')
            GROUP BY 1, 2, 6, 7
        ),
        lagged AS (
            SELECT
                *,
                COALESCE(LAG(is_dry) OVER (PARTITION BY district_id, year ORDER BY date), 0) AS prev_is_dry
            FROM base
        ),
        grp AS (
            SELECT
                *,
                SUM(
                    CASE
                        WHEN is_dry = 1 AND prev_is_dry = 0 THEN 1 ELSE 0
                    END
                ) OVER (PARTITION BY district_id, year ORDER BY date) AS dry_group
            FROM lagged
        ),
        runs AS (
            SELECT
                district_id,
                year,
                dry_group,
                COUNT(*) AS run_len
            FROM grp
            WHERE is_dry = 1
            GROUP BY district_id, year, dry_group
        ),
        max_run AS (
            SELECT
                district_id,
                year,
                MAX(run_len) AS cdd
            FROM runs
            GROUP BY district_id, year
        )
        SELECT
            CAST(CAST(b.year AS VARCHAR) || '-12-31' AS DATE) AS date,
            b.district_id,
            MIN(b.district_name) AS district_name,
            MIN(b.province_id) AS province_id,
            MIN(b.province_name) AS province_name,
            COALESCE(m.cdd, 0) AS cdd
        FROM base b
        LEFT JOIN max_run m
          ON b.district_id = m.district_id AND b.year = m.year
        GROUP BY 1, 2, 6
        ORDER BY 2, 1
    """
    df = conn.execute(sql).fetchdf()
    if df.empty:
        return df
    df["date"] = pd.to_datetime(df["date"]).dt.date
    df["district_id"] = df["district_id"].astype(str)
    return df


def compute_r20mm_yearly(
    rainfall_parquet_glob: str,
    config: RainExtremesConfig = RainExtremesConfig(),
) -> pd.DataFrame:
    """R20mm: number of days per year with rainfall >= r20_threshold_mm."""
    conn = _connect()
    sql = f"""
        SELECT
            CAST(CAST(EXTRACT(year FROM CAST(date AS DATE)) AS INTEGER) AS VARCHAR) || '-12-31' AS date,
            CAST(district_id AS VARCHAR) AS district_id,
            MIN(district_name) AS district_name,
            MIN(province_id) AS province_id,
            MIN(province_name) AS province_name,
            SUM(CASE WHEN rainfall_mm >= {config.r20_threshold_mm} THEN 1 ELSE 0 END) AS r20mm
        FROM read_parquet('{rainfall_parquet_glob}')
        GROUP BY 1, 2
        ORDER BY 2, 1
    """
    df = conn.execute(sql).fetchdf()
    if df.empty:
        return df
    df["date"] = pd.to_datetime(df["date"]).dt.date
    df["district_id"] = df["district_id"].astype(str)
    return df

