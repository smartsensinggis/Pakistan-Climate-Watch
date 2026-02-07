"""Explore endpoints for options and data previews."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.config import settings
from app.schemas.explore import (
    ClimatologyPoint,
    ExploreOptionsResponse,
    MovingAveragePoint,
    TimeSeriesRequest,
    TimeSeriesResponse,
    TimeSeriesPoint,
)
from app.services import explore_service
from app.services.climatology_service import (
    compute_climatology,
    compute_moving_average,
    get_baseline_period,
)

router = APIRouter()


@router.get("/options", response_model=ExploreOptionsResponse)
async def get_options():
    """Return available variables, indices, and regions."""
    data = explore_service.get_explore_options()
    return ExploreOptionsResponse(**data)


@router.post("/timeseries", response_model=TimeSeriesResponse)
async def get_timeseries(payload: TimeSeriesRequest):
    """Return timeseries data for the requested district/variable.

    Optional enhancements:
    - include_climatology: Add historical averages for comparison
    - include_moving_average: Add smoothed trend line
    - moving_average_window: Window size for moving average (default: 7)
    """
    try:
        df = explore_service.get_timeseries(
            district_id=payload.district_id,
            variable_id=payload.variable_id,
            start_date=payload.start_date,
            end_date=payload.end_date,
            data_id=payload.data_id,
        )
    except FileNotFoundError as exc:  # data file missing
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:  # unsupported variable, bad input, etc.
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    points: list[TimeSeriesPoint] = []
    points_raw: list[dict] = []  # For moving average computation

    for _, row in df.iterrows():
        # Safety: skip invalid/NaN values so JSON + pydantic don't choke.
        value = row.value
        if value is None:
            continue
        try:
            value_f = float(value)
        except (TypeError, ValueError):
            continue
        # NaN check: NaN != NaN
        if value_f != value_f:
            continue
        point_date = row.date.date() if hasattr(row.date, "date") else row.date
        points.append(TimeSeriesPoint(date=point_date, value=value_f))
        points_raw.append({"date": point_date, "value": value_f})

    if not points:
        raise HTTPException(
            status_code=404,
            detail="No data available for this district/variable and date range.",
        )

    # Build response with optional enhancements
    response_data = {
        "district_id": payload.district_id,
        "variable_id": payload.variable_id,
        "points": points,
    }

    # Add climatology if requested
    if payload.include_climatology:
        climatology_raw = compute_climatology(
            district_id=payload.data_id or payload.district_id,
            variable_id=payload.variable_id,
        )
        if climatology_raw:
            response_data["climatology"] = [
                ClimatologyPoint(
                    period_key=c["period_key"],
                    mean=c["mean"],
                    std=c.get("std"),
                    min=c.get("min"),
                    max=c.get("max"),
                )
                for c in climatology_raw
                if c["mean"] is not None
            ]
            baseline_start, baseline_end = get_baseline_period(payload.variable_id)
            response_data["baseline_period"] = f"{baseline_start}-{baseline_end}"

    # Add moving average if requested
    if payload.include_moving_average and len(points_raw) >= payload.moving_average_window:
        ma_raw = compute_moving_average(
            points=points_raw,
            window=payload.moving_average_window,
        )
        if ma_raw:
            response_data["moving_average"] = [
                MovingAveragePoint(date=m["date"], value=m["value"])
                for m in ma_raw
            ]
            response_data["moving_average_window"] = payload.moving_average_window

    return TimeSeriesResponse(**response_data)

