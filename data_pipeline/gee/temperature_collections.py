"""ERA5 temperature collection helpers.

CRITICAL: Use DAILY_AGGR (daily min/max/mean) so pipeline output matches the live API
(backend/app/services/gee_client.py). DAILY_RAW is instantaneous readings and would
cause discontinuities and invalid temporal analyses at the historical/live boundary.
"""

from __future__ import annotations

import ee

# Must match backend gee_client.py VARIABLE_CONFIG for temperature (DAILY_AGGR).
ERA5_DAILY = "ECMWF/ERA5_LAND/DAILY_AGGR"


def get_era5_daily():
    """Return ERA5-Land daily aggregated collection (min/max/mean per day)."""
    return ee.ImageCollection(ERA5_DAILY)


def temperature_bands():
    """Band mapping for ERA5-Land daily aggregated temperatures (Kelvin)."""
    return {
        "temp_mean": "temperature_2m",
        "temp_max": "temperature_2m_max",
        "temp_min": "temperature_2m_min",
    }
