"""Ensure temperature live data uses ERA5-Land DAILY_AGGR (matches pipeline)."""

from __future__ import annotations

from app.services.gee_client import VARIABLE_CONFIG  # pylint: disable=import-error

REQUIRED_ERA5_COLLECTION = "ECMWF/ERA5_LAND/DAILY_AGGR"


def test_temperature_variables_use_daily_aggr():
    """Backend must use DAILY_AGGR for temp so historical parquet and live GEE are comparable."""
    for var_id in ("temp_mean", "temp_min", "temp_max"):
        assert var_id in VARIABLE_CONFIG, f"Missing config for {var_id}"
        collection = VARIABLE_CONFIG[var_id]["collection"]
        assert collection == REQUIRED_ERA5_COLLECTION, (
            f"{var_id} uses {collection}; must be {REQUIRED_ERA5_COLLECTION} to match pipeline."
        )
