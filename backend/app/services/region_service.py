"""Region data services."""

from __future__ import annotations

import json
import logging
from threading import Lock
from typing import Any, Dict, List, Optional

from app.config import settings   # pylint: disable=import-error
from app.data.duckdb_client import db_client  # pylint: disable=import-error

logger = logging.getLogger(__name__)

# Cache for demographics data
_demographics_cache: Optional[Dict[str, Any]] = None
_district_feature_collection_cache: Optional[Dict[str, Any]] = None
_district_feature_collection_lock = Lock()

def list_provinces():
    """Return all provinces as a DataFrame."""
    return db_client.get_provinces()


def list_districts(province_id: Optional[str] = None):
    """Return districts, optionally filtered by province_id."""
    df = db_client.get_districts()
    if province_id:
        df = df[df["province_id"] == province_id]
    return df


def get_district_by_id(district_id: str):
    """Return a single district row or None."""
    df = db_client.get_districts()
    result = df[df["district_id"].astype(str) == str(district_id)]
    if result.empty:
        return None
    return result.iloc[0]


def list_district_features() -> List[Dict[str, Any]]:
    """Return district geometries formatted as GeoJSON features."""
    logger.info("Loading district features...")
    df = db_client.get_district_geometries()
    logger.info("Loaded %s districts from database", len(df))
    if len(df) == 0:
        logger.warning("No districts found in database!")
        return []
    features: List[Dict[str, Any]] = []
    for _, row in df.iterrows():
        geometry_raw = row.get("geometry_geojson")
        if not geometry_raw:
            continue
        geometry = json.loads(geometry_raw)
        features.append(
            {
                "type": "Feature",
                "geometry": geometry,
                "properties": {
                    "district_id": str(row["district_id"]),
                    "district_name": row["district_name"],
                    "province_id": str(row["province_id"]),
                    "province_name": row["province_name"],
                    # Phase 1 dual-ID: include GAUL data_id if present for client-side queries.
                    "data_id": str(row["data_id"]) if row.get("data_id") else None,
                },
            }
        )
    logger.info("Converted to %s GeoJSON features", len(features))
    return features


def get_district_feature_collection() -> Dict[str, Any]:
    """Return a GeoJSON FeatureCollection for all districts."""
    global _district_feature_collection_cache

    cached = _district_feature_collection_cache
    if cached is not None:
        return cached

    with _district_feature_collection_lock:
        cached = _district_feature_collection_cache
        if cached is None:
            cached = {"type": "FeatureCollection", "features": list_district_features()}
            _district_feature_collection_cache = cached
    return cached


def load_demographics_data() -> Dict[str, Any]:
    """Load demographics data from static JSON file.

    Returns:
        Dictionary with metadata and district demographics (population, area).
    """
    global _demographics_cache
    if _demographics_cache is not None:
        return _demographics_cache

    demographics_path = settings.data_dir / "static" / "pakistan-districts-demographics.json"
    if not demographics_path.exists():
        logger.warning("Demographics file not found: %s", demographics_path)
        return {"metadata": {}, "districts": {}}

    try:
        with open(demographics_path, "r", encoding="utf-8") as f:
            _demographics_cache = json.load(f)
        logger.info("Loaded demographics for %s districts", len(_demographics_cache.get("districts", {})))
        return _demographics_cache
    except Exception as exc:
        logger.error("Failed to load demographics: %s", exc)
        return {"metadata": {}, "districts": {}}


def get_district_demographics(district_id: str) -> Optional[Dict[str, Any]]:
    """Get demographics data for a specific district.

    Args:
        district_id: District identifier (e.g., 'pk-punjab-lahore')

    Returns:
        Dictionary with population, area_sqkm, households, or None if not found.
    """
    data = load_demographics_data()
    districts = data.get("districts", {})
    return districts.get(district_id)


def get_all_demographics() -> Dict[str, Any]:
    """Get all demographics data including metadata.

    Returns:
        Full demographics dictionary with metadata and all districts.
    """
    return load_demographics_data()

