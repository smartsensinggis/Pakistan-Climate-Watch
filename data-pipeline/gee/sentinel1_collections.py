"""Sentinel-1 GRD collection helpers."""

from __future__ import annotations

import ee

SENTINEL1_GRD = "COPERNICUS/S1_GRD"


def get_sentinel1_grd():
    """Return Sentinel-1 GRD ImageCollection filtered for IW + VV polarization."""
    return (
        ee.ImageCollection(SENTINEL1_GRD)
        .filter(ee.Filter.eq("instrumentMode", "IW"))
        .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
        .filter(ee.Filter.eq("resolution_meters", 10))
        .select(["VV"])
    )

