from __future__ import annotations

from dataclasses import dataclass

import pandas as pd


@dataclass(frozen=True)
class NdviAnomalyConfig:
    calibration_start_year: int = 2001
    calibration_end_year: int = 2020


def compute_ndvi_anomaly(
    ndvi_df: pd.DataFrame,
    config: NdviAnomalyConfig,
) -> pd.DataFrame:
    """Compute NDVI anomaly as z-score per district + period_key.

    Requires columns: date, period_key, district_id, district_name, province_id, province_name, ndvi
    Output column: ndvi_anomaly
    """
    df = ndvi_df.copy()
    df["date"] = pd.to_datetime(df["date"])
    df["_year"] = df["date"].dt.year

    baseline = df[
        (df["_year"] >= config.calibration_start_year)
        & (df["_year"] <= config.calibration_end_year)
    ].copy()
    if baseline.empty:
        raise ValueError(
            "NDVI baseline period has no rows. Download full-history NDVI before computing anomalies."
        )

    stats = (
        baseline.groupby(["district_id", "period_key"])["ndvi"]
        .agg(["mean", "std"])
        .reset_index()
        .rename(columns={"mean": "baseline_mean", "std": "baseline_std"})
    )

    df = df.merge(stats, on=["district_id", "period_key"], how="left")
    df["ndvi_anomaly"] = (df["ndvi"] - df["baseline_mean"]) / df["baseline_std"]
    df.loc[df["baseline_std"] == 0, "ndvi_anomaly"] = None
    out_cols = [
        "date",
        "district_id",
        "district_name",
        "province_id",
        "province_name",
        "period_key",
        "ndvi_anomaly",
    ]
    out = df[out_cols].copy()
    out["date"] = pd.to_datetime(out["date"]).dt.date
    return out

