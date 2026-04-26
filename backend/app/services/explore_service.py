"""Services supporting explore endpoints."""

from __future__ import annotations

from datetime import date, datetime
from typing import Optional, Tuple

from app.constants.indices import CLIMATE_INDICES  # type: ignore[import-not-found]  # pylint: disable=import-error
from app.constants.variables import CLIMATE_VARIABLES  # type: ignore[import-not-found]  # pylint: disable=import-error
from app.config import settings  # type: ignore[import-not-found]  # pylint: disable=import-error
from app.services.region_service import list_districts, list_provinces  # type: ignore[import-not-found]  # pylint: disable=import-error
from app.services.timeseries_service import get_timeseries as load_timeseries  # type: ignore[import-not-found]  # pylint: disable=import-error

_OPTIONS_CACHE: Optional[Tuple[datetime, dict]] = None


def _cache_ttl_seconds() -> int:
    return max(0, int(getattr(settings, "cache_ttl", 0) or 0))


def get_explore_options():
    """Return available variables, indices, and regions."""
    global _OPTIONS_CACHE  # pylint: disable=global-statement
    ttl = _cache_ttl_seconds()
    if ttl > 0 and _OPTIONS_CACHE is not None:
        cached_at, cached = _OPTIONS_CACHE
        if (datetime.utcnow() - cached_at).total_seconds() < ttl:
            return cached

    provinces_df = list_provinces()
    districts_df = list_districts()

    provinces = [
        {"province_id": row.province_id, "province_name": row.province_name}
        for _, row in provinces_df.iterrows()
    ]
    districts = [
        {
            "district_id": row.district_id,
            "district_name": row.district_name,
            "province_id": row.province_id,
            # Phase 1 dual-ID: local district_id for UI/maps, data_id for legacy GAUL-based data.
            "data_id": getattr(row, "data_id", None),
        }
        for _, row in districts_df.iterrows()
    ]

    payload = {
        "variables": CLIMATE_VARIABLES,
        "indices": CLIMATE_INDICES,
        "provinces": provinces,
        "districts": districts,
    }
    if _cache_ttl_seconds() > 0:
        _OPTIONS_CACHE = (datetime.utcnow(), payload)
    return payload


def get_timeseries(
    district_id: str,
    variable_id: str,
    start_date: Optional[date] = None,
    end_date: Optional[date] = None,
    data_id: Optional[str] = None,
):
    """Proxy to the shared timeseries loader with optional dual-ID support."""
    return load_timeseries(
        district_id=district_id,
        variable_id=variable_id,
        start_date=start_date,
        end_date=end_date,
        data_id=data_id,
    )

