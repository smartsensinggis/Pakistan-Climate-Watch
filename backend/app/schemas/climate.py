"""Request and response models for point-based climate analysis."""

from __future__ import annotations

from calendar import monthrange
from datetime import date, datetime
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, model_validator


ClimateVariable = Literal[
    "temperature_2m_mean",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
]
ClimateFrequency = Literal["daily", "monthly"]
PAKISTAN_TIMEZONE = ZoneInfo("Asia/Karachi")


class LocationResult(BaseModel):
    name: str
    latitude: float
    longitude: float
    country: str | None = None
    admin1: str | None = None
    timezone: str | None = None
    elevation: float | None = None


class LocationSearchResponse(BaseModel):
    results: list[LocationResult]


class ClimateAnalysisRequest(BaseModel):
    location_name: str = Field(min_length=1, max_length=200)
    latitude: float = Field(ge=23, le=38)
    longitude: float = Field(ge=60, le=78)
    variable: ClimateVariable
    frequency: ClimateFrequency = "monthly"
    start_date: date
    end_date: date
    normal_start_year: int = Field(ge=1950)
    normal_end_year: int = Field(ge=1950)

    @model_validator(mode="after")
    def validate_periods(self) -> "ClimateAnalysisRequest":
        today = datetime.now(PAKISTAN_TIMEZONE).date()
        if self.start_date < date(1950, 1, 1):
            raise ValueError("Analysis dates must be 1950 or later.")
        if self.start_date > self.end_date:
            raise ValueError("Analysis start date must be on or before end date.")
        if self.end_date > today:
            raise ValueError("Analysis end date cannot be in the future.")

        latest_complete_year = today.year - 1
        if self.normal_start_year > self.normal_end_year:
            raise ValueError("Normal start year must be on or before normal end year.")

        if self.frequency == "monthly":
            if self.normal_end_year > latest_complete_year:
                raise ValueError(
                    f"Normal periods must end no later than {latest_complete_year}."
                )
            if self.start_date.day != 1:
                raise ValueError(
                    "Monthly analysis must start on the first day of a month."
                )
            last_day = monthrange(self.end_date.year, self.end_date.month)[1]
            if self.end_date.day != last_day:
                raise ValueError(
                    "Monthly analysis must end on the last day of a month."
                )
        else:
            if self.start_date != self.end_date:
                raise ValueError(
                    "Daily analysis must use one reference calendar date."
                )
            if self.start_date.month == 2 and self.start_date.day == 29:
                raise ValueError(
                    "February 29 cannot be sampled across every calendar year."
                )
            if self.normal_start_year == self.normal_end_year:
                raise ValueError("Daily samples must include at least two years.")
            if self.normal_end_year != self.start_date.year:
                raise ValueError(
                    "Daily sample years must end in the reference date's year."
                )

        return self


class ClimateAnomalyPoint(BaseModel):
    date: date
    value: float
    normal: float
    anomaly: float
    percent_anomaly: float | None = None
    rank: int | None = None
    percentile: float | None = None
    is_provisional: bool = False


class ClimateMonthlyNormal(BaseModel):
    month: int = Field(ge=1, le=12)
    value: float
    sample_years: int = Field(ge=1)


class ClimateAnalysisResponse(BaseModel):
    location: LocationResult
    variable: ClimateVariable
    frequency: ClimateFrequency
    unit: str
    requested_start_date: date
    requested_end_date: date
    actual_start_date: date
    actual_end_date: date
    normal_start_year: int
    normal_end_year: int
    source: str
    model: str
    attribution: str
    points: list[ClimateAnomalyPoint]
    monthly_normals: list[ClimateMonthlyNormal] = Field(default_factory=list)


class CurrentConditionsResponse(BaseModel):
    location: LocationResult
    valid_at: str
    temperature_c: float | None = None
    precipitation_mm: float | None = None
    relative_humidity_percent: float | None = None
    wind_speed_kmh: float | None = None
    source: str
    model: str
    attribution: str
