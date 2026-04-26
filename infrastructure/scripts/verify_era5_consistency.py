"""Verify pipeline and backend use the same ERA5-Land collection (DAILY_AGGR).

Run from repo root:
  python infrastructure/scripts/verify_era5_consistency.py

Exits 0 if both use ECMWF/ERA5_LAND/DAILY_AGGR; exits 1 and prints errors otherwise.
"""

from __future__ import annotations

import re
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[2]
PIPELINE_TEMP = REPO_ROOT / "data_pipeline" / "gee" / "temperature_collections.py"
BACKEND_GEE = REPO_ROOT / "backend" / "app" / "services" / "gee_client.py"

REQUIRED_COLLECTION = "ECMWF/ERA5_LAND/DAILY_AGGR"
FORBIDDEN_RAW = "ECMWF/ERA5_LAND/DAILY_RAW"


def check_pipeline() -> list[str]:
    errors = []
    if not PIPELINE_TEMP.exists():
        errors.append(f"Pipeline file not found: {PIPELINE_TEMP}")
        return errors
    text = PIPELINE_TEMP.read_text(encoding="utf-8")
    if FORBIDDEN_RAW in text:
        errors.append(f"Pipeline must not use DAILY_RAW. Found in {PIPELINE_TEMP}")
    if REQUIRED_COLLECTION not in text:
        errors.append(f"Pipeline must use {REQUIRED_COLLECTION}. Check {PIPELINE_TEMP}")
    return errors


def check_backend() -> list[str]:
    errors = []
    if not BACKEND_GEE.exists():
        errors.append(f"Backend file not found: {BACKEND_GEE}")
        return errors
    text = BACKEND_GEE.read_text(encoding="utf-8")
    # Backend uses VARIABLE_CONFIG with "collection": "ECMWF/ERA5_LAND/DAILY_AGGR" for temp_*
    if REQUIRED_COLLECTION not in text:
        errors.append(f"Backend must use {REQUIRED_COLLECTION} for temperature. Check {BACKEND_GEE}")
    # Count temp collection occurrences
    matches = re.findall(r"[\"']ECMWF/ERA5_LAND/[^\"']+[\"']", text)
    for m in matches:
        col = m.strip("'\"")
        if col != REQUIRED_COLLECTION and "ERA5" in col:
            errors.append(f"Backend temperature should use {REQUIRED_COLLECTION}, found {col}")
    return errors


def main() -> int:
    errors = []
    errors.extend(check_pipeline())
    errors.extend(check_backend())
    if errors:
        for e in errors:
            print(e, file=sys.stderr)
        return 1
    print("ERA5 consistency OK: pipeline and backend both use", REQUIRED_COLLECTION)
    return 0


if __name__ == "__main__":
    sys.exit(main())
