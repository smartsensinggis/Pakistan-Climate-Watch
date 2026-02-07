"""Check latest available rows for each pipeline output."""

from __future__ import annotations

from pathlib import Path

import pandas as pd

DATASETS = {
    "temperature": Path("data/timeseries/temperature/daily_placeholder.parquet"),
    "rainfall": Path("data/timeseries/rainfall/chirps_daily_placeholder.parquet"),
}


def summarize_latest(path: Path):
    if not path.exists():
        return {"exists": False}
    df = pd.read_parquet(path)
    if df.empty:
        return {"exists": True, "rows": 0}
    latest = df.sort_values("date").iloc[-1]
    return {
        "exists": True,
        "rows": len(df),
        "latest_date": latest["date"],
    }


def main():
    for name, path in DATASETS.items():
        info = summarize_latest(path)
        if not info["exists"]:
            print(f"{name}: ❌ file missing at {path}")
        elif info.get("rows", 0) == 0:
            print(f"{name}: ⚠️ file exists but has 0 rows")
        else:
            print(f"{name}: ✅ {info['rows']} rows, latest date {info['latest_date']}")


if __name__ == "__main__":
    main()

