"""Schemas for metadata endpoints."""

from __future__ import annotations

from datetime import datetime, date as date_type
from typing import List, Optional

from pydantic import BaseModel


class DatasetFreshness(BaseModel):
    id: str
    title: str
    source: str
    frequency: str
    latest_date: Optional[date_type] = None
    days_since_update: Optional[int] = None
    row_count: int


class FreshnessResponse(BaseModel):
    generated_at: datetime
    datasets: List[DatasetFreshness]

