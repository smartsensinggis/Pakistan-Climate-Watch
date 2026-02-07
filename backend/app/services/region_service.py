"""Region data services."""

from __future__ import annotations

import json
import logging
from typing import Any, Dict, List, Optional

from app.data.duckdb_client import db_client  # pylint: disable=import-error

logger = logging.getLogger(__name__)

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
    return {"type": "FeatureCollection", "features": list_district_features()}

