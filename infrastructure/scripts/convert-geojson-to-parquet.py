#!/usr/bin/env python
"""
Convert GeoJSON region seeds under data/vector/regions into Parquet files.

Run from repo root after geojson seeds have been copied into data/ via
init-data-structure.sh:

    python infrastructure/scripts/convert-geojson-to-parquet.py
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import geopandas as gpd


def convert_geojson(base_dir: Path, names: list[str]) -> None:
    for name in names:
        geojson_path = base_dir / f"{name}.geojson"
        parquet_path = base_dir / f"{name}.parquet"
        if not geojson_path.exists():
            print(f"[skip] {geojson_path} missing", file=sys.stderr)
            continue

        print(f"[convert] {geojson_path} -> {parquet_path}")
        gdf = gpd.read_file(geojson_path)
        gdf.to_parquet(parquet_path)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Convert GeoJSON region files to Parquet."
    )
    parser.add_argument(
        "--base-dir",
        default="data/vector/regions",
        help="Directory containing *.geojson files (default: %(default)s)",
    )
    parser.add_argument(
        "--names",
        nargs="*",
        default=[
            "pakistan-boundary",
            "pakistan-boundary-lines",
            "pakistan-provinces",
            "pakistan-districts",
        ],
        help="Specific base filenames (without extension) to convert.",
    )
    args = parser.parse_args()

    base_dir = Path(args.base_dir).resolve()
    if not base_dir.exists():
        parser.error(f"Base directory not found: {base_dir}")

    convert_geojson(base_dir, args.names)
    print("[done]")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

