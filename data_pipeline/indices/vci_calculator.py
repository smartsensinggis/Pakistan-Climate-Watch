from __future__ import annotations

import pandas as pd

def recompute_vci_baseline(
    ndvi_df: pd.DataFrame,
) -> pd.DataFrame:
    """Recompute baseline_min/baseline_max and VCI from an NDVI dataframe.

    Baseline is computed per district_id + period_key across all available years.
    This is the scientifically correct baseline for VCI when you have a long history.
    """
    df = ndvi_df.copy()
    df["ndvi"] = pd.to_numeric(df["ndvi"], errors="coerce")
    if "period_key" not in df.columns:
        raise ValueError("Missing period_key column; cannot compute VCI baseline.")
    baseline = (
        df.groupby(["district_id", "period_key"])["ndvi"]
        .agg(["min", "max"])
        .reset_index()
        .rename(columns={"min": "baseline_min", "max": "baseline_max"})
    )
    df = df.drop(columns=[c for c in ["baseline_min", "baseline_max", "vci"] if c in df.columns])
    df = df.merge(baseline, on=["district_id", "period_key"], how="left")
    rng = df["baseline_max"] - df["baseline_min"]
    df["vci"] = ((df["ndvi"] - df["baseline_min"]) / rng) * 100.0
    df.loc[rng == 0, "vci"] = None
    df["vci"] = df["vci"].clip(lower=0, upper=100)
    return df
