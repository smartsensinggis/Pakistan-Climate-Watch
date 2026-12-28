"""Location-based climate analysis endpoints."""

from __future__ import annotations

import logging

from fastapi import APIRouter, HTTPException, Query

from app.schemas.climate import (
    ClimateAnalysisRequest,
    ClimateAnalysisResponse,
    CurrentConditionsResponse,
    LocationResult,
    LocationSearchResponse,
)
from app.services import climate_analysis_service
from app.services.climate_analysis_service import ClimateDataUnavailable
from app.services.open_meteo_client import OpenMeteoError

logger = logging.getLogger(__name__)
router = APIRouter()


@router.get("/locations", response_model=LocationSearchResponse)
def search_locations(
    query: str = Query(min_length=2, max_length=100),
) -> LocationSearchResponse:
    """Search Pakistani locations by name."""
    try:
        results = climate_analysis_service.get_location_results(query.strip())
    except OpenMeteoError as exc:
        logger.warning("Open-Meteo location search failed: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Location search is temporarily unavailable.",
        ) from exc
    return LocationSearchResponse(results=results)


@router.post("/anomalies", response_model=ClimateAnalysisResponse)
def get_anomalies(payload: ClimateAnalysisRequest) -> ClimateAnalysisResponse:
    """Calculate anomalies against the user-selected reference period."""
    try:
        result = climate_analysis_service.calculate_anomalies(payload)
    except ClimateDataUnavailable as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except OpenMeteoError as exc:
        logger.warning("Open-Meteo climate request failed: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Climate data from Open-Meteo is temporarily unavailable.",
        ) from exc
    except Exception as exc:
        logger.exception("Climate anomaly calculation failed")
        raise HTTPException(
            status_code=503,
            detail="Climate analysis is temporarily unavailable.",
        ) from exc
    return ClimateAnalysisResponse(**result)


@router.get("/current", response_model=CurrentConditionsResponse)
def get_current(
    name: str = Query(min_length=1, max_length=200),
    latitude: float = Query(ge=23, le=38),
    longitude: float = Query(ge=60, le=78),
) -> CurrentConditionsResponse:
    """Return a current model snapshot, distinct from historical analysis."""
    location = LocationResult(name=name, latitude=latitude, longitude=longitude)
    try:
        result = climate_analysis_service.get_current_conditions(location)
    except OpenMeteoError as exc:
        logger.warning("Open-Meteo current conditions request failed: %s", exc)
        raise HTTPException(
            status_code=502,
            detail="Current conditions are temporarily unavailable.",
        ) from exc
    return CurrentConditionsResponse(**result)
