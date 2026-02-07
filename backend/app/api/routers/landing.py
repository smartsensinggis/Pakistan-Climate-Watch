"""Landing page data router."""

from __future__ import annotations

from fastapi import APIRouter

from app.constants.variables import CLIMATE_VARIABLES  # pylint: disable=import-error
from app.constants.indices import CLIMATE_INDICES  # pylint: disable=import-error

router = APIRouter()


@router.get("/summary", summary="Landing page summary")
async def landing_summary():
    """Return quick summary stats for the landing page."""
    return {
        "variables_available": len(CLIMATE_VARIABLES),
        "indices_available": len(CLIMATE_INDICES),
        "highlight": "Pakistan Climate Data Portal API is online.",
    }

