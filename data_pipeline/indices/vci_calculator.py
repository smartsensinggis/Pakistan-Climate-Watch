from __future__ import annotations

import pandas as pd

def recompute_vci_baseline(
    ndvi_df: pd.DataFrame,
    baseline_start: int = 2001,
    baseline_end: int = 2020,
) -> pd.DataFrame:
    """Recompute baseline_min/baseline_max and VCI from an NDVI dataframe.

    A fixed baseline period (default 2001-2020) is recommended to ensure historical
    VCI values do not change as new extreme years are added to the dataset.
    """
    df = ndvi_df.copy()
    df["ndvi"] = pd.to_numeric(df["ndvi"], errors="coerce")
    if "period_key" not in df.columns:
        raise ValueError("Missing period_key column; cannot compute VCI baseline.")
    
    df["_year"] = pd.to_datetime(df["date"]).dt.year
    baseline_data = df[(df["_year"] >= baseline_start) & (df["_year"] <= baseline_end)]
    if baseline_data.empty:
        baseline_data = df
        
    baseline = (
        baseline_data.groupby(["district_id", "period_key"])["ndvi"]
        .agg(["min", "max"])
        .reset_index()
        .rename(columns={"min": "baseline_min", "max": "baseline_max"})
    )
    df = df.drop(columns=[c for c in ["baseline_min", "baseline_max", "vci", "_year"] if c in df.columns])
    df = df.merge(baseline, on=["district_id", "period_key"], how="left")
    rng = df["baseline_max"] - df["baseline_min"]
    df["vci"] = ((df["ndvi"] - df["baseline_min"]) / rng) * 100.0
    df.loc[rng == 0, "vci"] = None
    df["vci"] = df["vci"].clip(lower=0, upper=100)
    return df
