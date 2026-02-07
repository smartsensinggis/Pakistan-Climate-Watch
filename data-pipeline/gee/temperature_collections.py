"""ERA5 temperature collection helpers."""

from __future__ import annotations

import ee

ERA5_DAILY = "ECMWF/ERA5_LAND/DAILY_RAW"


def get_era5_daily():
    """Return ERA5 daily collection."""
    return ee.ImageCollection(ERA5_DAILY)


def temperature_bands():
    """Band mapping for ERA5-Land daily temperatures (Kelvin)."""
    return {
        "temp_mean": "temperature_2m",
        "temp_max": "temperature_2m_max",
        "temp_min": "temperature_2m_min",
    }
