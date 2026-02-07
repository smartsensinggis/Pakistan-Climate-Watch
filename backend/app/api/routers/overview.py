"""Overview/Control Center endpoints."""

from __future__ import annotations

from datetime import date
from typing import Optional

from fastapi import APIRouter

from app.schemas.overview import (  # pylint: disable=import-error
    AIBriefResponse,
    AlertsSummaryResponse,
    ChangesResponse,
    DistrictAlertsResponse,
)
from app.services import overview_service  # pylint: disable=import-error

router = APIRouter()


@router.get("/alerts-summary", response_model=AlertsSummaryResponse)
async def get_alerts_summary(target_date: Optional[date] = None):
    """Return aggregated alert buckets."""
    return overview_service.get_alerts_summary(target_date)


@router.get("/district-alerts", response_model=DistrictAlertsResponse)
async def get_district_alerts(target_date: Optional[date] = None):
    """Return list of districts with alert levels."""
    return overview_service.get_district_alerts(target_date)


@router.get("/changes-24h", response_model=ChangesResponse)
async def get_changes_24h(target_date: Optional[date] = None):
    """Return 24-hour change metrics."""
    return overview_service.get_changes_payload(target_date)


@router.get("/ai-brief", response_model=AIBriefResponse)
async def get_ai_brief(target_date: Optional[date] = None):
    """Return AI-generated summary."""
    return overview_service.get_ai_brief_payload(target_date)

