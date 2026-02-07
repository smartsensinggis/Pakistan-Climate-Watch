"""Schemas for overview/alert endpoints."""

from __future__ import annotations

from datetime import date, datetime
from typing import List, Literal, Optional

from pydantic import BaseModel


class AlertBucket(BaseModel):
    severity: Literal["critical", "high", "watch"]
    count: int
    types: List[str]


class AlertsSummaryResponse(BaseModel):
    critical: AlertBucket
    high: AlertBucket
    watch: AlertBucket
    normal: int


class DistrictAlert(BaseModel):
    district_id: str
    name: str
    alert_level: Literal["critical", "high", "watch", "normal"]
    alert_type: Optional[str] = None
    key_metric: Optional[str] = None


class DistrictAlertsResponse(BaseModel):
    districts: List[DistrictAlert]


class ChangeMetric(BaseModel):
    change: float
    comparison: str
    unit: Optional[str] = None


class BiggestChange(BaseModel):
    district: str
    variable: str
    change: float
    from_value: float
    to_value: float


class ChangesResponse(BaseModel):
    temperature: ChangeMetric
    rainfall: ChangeMetric
    alerts: ChangeMetric
    biggest_change: BiggestChange
    latest_temperature_date: Optional[date] = None
    latest_rainfall_date: Optional[date] = None
    alerts_reference_date: Optional[date] = None
    temperature_month_mean: Optional[float] = None
    rainfall_month_total: Optional[float] = None


class AIBriefResponse(BaseModel):
    narrative: str
    generated_at: datetime
    severity: str
    primary_issue: str
    affected_population: int
    recommendations: List[str]

