"""Metadata endpoints."""

from __future__ import annotations

from fastapi import APIRouter

from app.schemas.metadata import FreshnessResponse  # pylint: disable=import-error
from app.services.data_status_service import (  # pylint: disable=import-error
    get_freshness_payload,
)

router = APIRouter()


@router.get("/freshness", response_model=FreshnessResponse)
async def get_data_freshness():
    """Return latest dataset update information."""
    payload = get_freshness_payload()
    return FreshnessResponse(**payload)

