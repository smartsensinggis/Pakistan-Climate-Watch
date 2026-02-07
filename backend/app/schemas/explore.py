"""Schemas for Explore API."""

from __future__ import annotations

from datetime import date
from typing import List, Literal, Optional

from pydantic import BaseModel, Field


class ExploreOptionsResponse(BaseModel):
    variables: List[dict]
    indices: List[dict]
    provinces: List[dict]
    districts: List[dict]


class TimeSeriesRequest(BaseModel):
    district_id: str
    # Optional Phase 1 dual-ID: GAUL numeric code as string (used for legacy Parquet queries).
    data_id: Optional[str] = None
    variable_id: str
    start_date: Optional[date] = None
    end_date: Optional[date] = None
    # New options for enhanced time series
    include_climatology: bool = Field(
        default=False,
        description="Include historical average (climatology) for comparison"
    )
    include_moving_average: bool = Field(
        default=False,
        description="Include moving average in response"
    )
    moving_average_window: int = Field(
        default=7,
        ge=3,
        le=90,
        description="Window size for moving average (days)"
    )


class TimeSeriesPoint(BaseModel):
    date: date
    value: float


class ClimatologyPoint(BaseModel):
    """Historical average for a specific day-of-year or month."""
    period_key: str  # MM-DD for daily, MM for monthly
    mean: float
    std: Optional[float] = None
    min: Optional[float] = None
    max: Optional[float] = None


class MovingAveragePoint(BaseModel):
    date: date
    value: float


class TimeSeriesResponse(BaseModel):
    district_id: str
    variable_id: str
    points: List[TimeSeriesPoint]
    # Enhanced response fields
    climatology: Optional[List[ClimatologyPoint]] = Field(
        default=None,
        description="Historical averages by day-of-year or month (baseline: 1991-2020)"
    )
    moving_average: Optional[List[MovingAveragePoint]] = Field(
        default=None,
        description="Moving average of the time series"
    )
    moving_average_window: Optional[int] = Field(
        default=None,
        description="Window size used for moving average"
    )
    baseline_period: Optional[str] = Field(
        default=None,
        description="Baseline period used for climatology (e.g., '1991-2020')"
    )

