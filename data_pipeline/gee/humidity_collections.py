"""ERA5 humidity collection helpers.

Provides dewpoint temperature data and relative humidity calculation.
RH is derived from dewpoint and air temperature using Magnus-Tetens formula.
"""

from __future__ import annotations

import math
import ee

ERA5_DAILY = "ECMWF/ERA5_LAND/DAILY_AGGR"


def get_era5_daily():
    """Return ERA5-Land daily aggregated collection."""
    return ee.ImageCollection(ERA5_DAILY)


def humidity_bands():
    """Band mapping for ERA5-Land daily aggregated (Kelvin).
    
    Returns:
        Dictionary mapping variable names to ERA5 band names
    """
    return {
        "dewpoint_2m": "dewpoint_temperature_2m",  # Mean daily dewpoint (K)
        "temp_2m": "temperature_2m",  # Mean daily temperature (K) for RH calculation
    }


def calculate_relative_humidity(dewpoint_k: float, temp_k: float) -> float:
    """Calculate relative humidity from dewpoint and temperature.
    
    Uses Magnus-Tetens approximation for saturation vapor pressure.
    
    Args:
        dewpoint_k: Dewpoint temperature in Kelvin
        temp_k: Air temperature in Kelvin
    
    Returns:
        Relative humidity as percentage (0-100)
    
    Formula:
        RH = 100 * exp((17.625*Td)/(243.04+Td)) / exp((17.625*T)/(243.04+T))
        
    References:
        Alduchov & Eskridge (1996): Improved Magnus form approximation 
        of saturation vapor pressure. J. Applied Meteorology, 35(4), 601-609.
    """
    # Convert Kelvin to Celsius
    td = dewpoint_k - 273.15
    t = temp_k - 273.15
    
    # Magnus-Tetens formula for saturation vapor pressure
    # e_s(T) = e_0 * exp((a*T)/(b+T)) where a=17.625, b=243.04°C
    numerator = math.exp((17.625 * td) / (243.04 + td))
    denominator = math.exp((17.625 * t) / (243.04 + t))
    
    rh = 100.0 * (numerator / denominator)
    
    # Clamp to physically valid range [0, 100]
    return max(0.0, min(100.0, rh))
