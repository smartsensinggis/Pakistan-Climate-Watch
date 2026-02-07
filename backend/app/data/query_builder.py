"""Shared SQL builders for DuckDB queries."""

from __future__ import annotations

from typing import Literal

RegionLevel = Literal["province", "district"]


def select_regions(level: RegionLevel) -> str:
    """Return SQL snippet to select provinces or districts."""
    if level == "province":
        return """
        SELECT
            province_name AS name,
            province_id AS code,
            geometry
        FROM read_parquet('{path}')
        """

    return """
    SELECT
        district_name AS name,
        district_id AS code,
        province_name,
        province_id,
        geometry
    FROM read_parquet('{path}')
    """
