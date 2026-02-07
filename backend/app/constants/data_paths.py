"""
Data file path constants for the Climate Information Portal.
Defines the location of all Parquet files and data directories.
"""
from pathlib import Path

from ..config import settings  # pylint: disable=relative-beyond-top-level

# Base directories
BASE_DIR = Path(__file__).resolve().parent.parent.parent  # Points to 'backend/'
DATA_DIR = settings.data_dir

# Vector data directories
VECTOR_DIR = DATA_DIR / "vector"
REGIONS_DIR = VECTOR_DIR / "regions"

# Region boundary files
PROVINCES_PARQUET = REGIONS_DIR / "pakistan-provinces.parquet"
DISTRICTS_PARQUET = REGIONS_DIR / "pakistan-districts.parquet"

# Time-series data directories/files
TIMESERIES_DIR = DATA_DIR / "timeseries"
TEMPERATURE_TIMESERIES_DIR = TIMESERIES_DIR / "temperature"
RAINFALL_TIMESERIES_DIR = TIMESERIES_DIR / "rainfall"
VEGETATION_TIMESERIES_DIR = TIMESERIES_DIR / "vegetation"

TEMPERATURE_DISTRICT_DAILY = TEMPERATURE_TIMESERIES_DIR / "district_daily.parquet"
TEMPERATURE_DISTRICT_DAILY_DIR = TEMPERATURE_TIMESERIES_DIR / "district_daily"
RAINFALL_DISTRICT_DAILY = (
    RAINFALL_TIMESERIES_DIR / "chirps_district_daily.parquet"
)
RAINFALL_DISTRICT_DAILY_DIR = RAINFALL_TIMESERIES_DIR / "chirps_district_daily"
NDVI_DISTRICT_16DAY = VEGETATION_TIMESERIES_DIR / "ndvi_district_16day.parquet"

# Validation helper
def validate_data_paths():
    """Check if critical data files exist."""
    critical_files = [
        PROVINCES_PARQUET,
        DISTRICTS_PARQUET,
        TEMPERATURE_DISTRICT_DAILY,
        RAINFALL_DISTRICT_DAILY,
    ]
    
    missing = [f for f in critical_files if not f.exists()]
    
    if missing:
        message = "Missing critical data files:\n" + "\n".join(f"  - {f}" for f in missing)
        raise FileNotFoundError(message)
    
    return True
