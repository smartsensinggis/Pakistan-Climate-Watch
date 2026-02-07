from __future__ import annotations

from pathlib import Path

import pandas as pd


def write_yearly_partitions(
    df: pd.DataFrame,
    out_dir: str | Path,
    date_col: str = "date",
) -> list[Path]:
    """Write a DataFrame into yearly parquet partitions.

    Expects a date-like column (ISO string or datetime/date). Creates files like `YYYY.parquet`.
    Returns list of written file paths.
    """
    out_path = Path(out_dir)
    out_path.mkdir(parents=True, exist_ok=True)

    if df.empty:
        return []

    dates = pd.to_datetime(df[date_col], errors="coerce")
    df = df.copy()
    df[date_col] = dates.dt.date
    df["_year"] = dates.dt.year

    written: list[Path] = []
    for year, part in df.groupby("_year", dropna=True):
        if pd.isna(year):
            continue
        year_i = int(year)
        target = out_path / f"{year_i}.parquet"
        part = part.drop(columns=["_year"])
        part.to_parquet(target, index=False)
        written.append(target)
    return written

