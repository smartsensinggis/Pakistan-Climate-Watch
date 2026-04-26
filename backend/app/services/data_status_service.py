"""Data freshness utilities."""

from __future__ import annotations

from dataclasses import dataclass
from datetime import date, datetime
from pathlib import Path
from typing import List, Optional

import pandas as pd
import pyarrow.parquet as pq

from app.constants.data_paths import (  # type: ignore[import-not-found]  # pylint: disable=import-error
    RAINFALL_DISTRICT_DAILY,
    RAINFALL_DISTRICT_DAILY_DIR,
    TEMPERATURE_DISTRICT_DAILY,
    TEMPERATURE_DISTRICT_DAILY_DIR,
    NDVI_DISTRICT_16DAY,
)


@dataclass
class DatasetStatus:
    dataset_id: str
    title: str
    source: str
    frequency: str
    latest_date: Optional[date]
    row_count: int
    path: Path

    @property
    def days_since_update(self) -> Optional[int]:
        if self.latest_date is None:
            return None
        return (date.today() - self.latest_date).days


DATASETS = [
    {
        "dataset_id": "temperature",
        "title": "Temperature (ERA5)",
        "source": "ERA5-Land",
        "frequency": "daily",
        "path": TEMPERATURE_DISTRICT_DAILY_DIR if TEMPERATURE_DISTRICT_DAILY_DIR.exists() else TEMPERATURE_DISTRICT_DAILY,
    },
    {
        "dataset_id": "rainfall",
        "title": "Rainfall (CHIRPS)",
        "source": "CHIRPS",
        "frequency": "daily",
        "path": RAINFALL_DISTRICT_DAILY_DIR if RAINFALL_DISTRICT_DAILY_DIR.exists() else RAINFALL_DISTRICT_DAILY,
    },
    {
        "dataset_id": "ndvi",
        "title": "NDVI (MODIS)",
        "source": "MOD13Q1",
        "frequency": "16-day",
        "path": NDVI_DISTRICT_16DAY,
    },
]


def _load_latest_date(path: Path) -> tuple[Optional[date], int]:
    if not path.exists():
        return None, 0
    if path.is_dir():
        files = sorted(path.glob("*.parquet"))
        if not files:
            return None, 0
        # Row count from Parquet metadata (fast)
        row_count = 0
        for f in files:
            try:
                row_count += int(pq.ParquetFile(f).metadata.num_rows)
            except Exception:  # pylint: disable=broad-except  # pragma: no cover
                pass
        # Latest date from the last file (assumes year-based naming)
        df = pd.read_parquet(files[-1], columns=["date"])
        if df.empty:
            return None, row_count
        df["date"] = pd.to_datetime(df["date"], errors="coerce")
        latest = df["date"].max()
        if pd.isna(latest):
            return None, row_count
        return latest.date(), row_count

    df = pd.read_parquet(path, columns=["date"])
    if df.empty:
        return None, 0
    df["date"] = pd.to_datetime(df["date"])
    latest = df["date"].max()
    if pd.isna(latest):
        return None, len(df)
    return latest.date(), len(df)


def get_dataset_status() -> List[DatasetStatus]:
    statuses: List[DatasetStatus] = []
    for meta in DATASETS:
        latest, count = _load_latest_date(meta["path"])
        statuses.append(
            DatasetStatus(
                dataset_id=meta["dataset_id"],
                title=meta["title"],
                source=meta["source"],
                frequency=meta["frequency"],
                latest_date=latest,
                row_count=count,
                path=meta["path"],
            )
        )
    return statuses


def get_freshness_payload():
    datasets = get_dataset_status()
    return {
        "generated_at": datetime.utcnow().isoformat() + "Z",
        "datasets": [
            {
                "id": item.dataset_id,
                "title": item.title,
                "source": item.source,
                "frequency": item.frequency,
                "latest_date": item.latest_date.isoformat() if item.latest_date else None,
                "days_since_update": item.days_since_update,
                "row_count": item.row_count,
            }
            for item in datasets
        ],
    }

