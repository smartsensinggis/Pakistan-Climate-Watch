"""CHIRPS rainfall collection helpers."""

from __future__ import annotations

import ee

CHIRPS_DAILY = "UCSB-CHG/CHIRPS/DAILY"


def get_chirps_daily():
    """Return CHIRPS daily image collection."""
    return ee.ImageCollection(CHIRPS_DAILY)
