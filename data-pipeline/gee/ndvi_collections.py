"""MODIS NDVI collection helpers."""

from __future__ import annotations

import ee  # type: ignore[attr-defined]  # pylint: disable=no-member

MODIS_NDVI_COLLECTION_ID = "MODIS/061/MOD13Q1"


def get_modis_ndvi_collection() -> ee.ImageCollection:
    """Return the MODIS 16-day NDVI collection."""
    return ee.ImageCollection(MODIS_NDVI_COLLECTION_ID).select(["NDVI", "SummaryQA"])


def mask_modis_ndvi(image: ee.Image) -> ee.Image:
    """Apply scale factor and mask clouds/low-quality pixels."""
    qa = image.select("SummaryQA")
    # SummaryQA meanings: 0 = highest quality, 1 = good, >1 = sub-par
    mask = qa.eq(0).Or(qa.eq(1))
    ndvi = image.select("NDVI").multiply(0.0001)
    return (
        ndvi.updateMask(mask)
        .rename("ndvi")
        .set("system:time_start", image.get("system:time_start"))
    )

