"""Verify downloaded region Parquet files."""

from __future__ import annotations

from pathlib import Path

import geopandas as gpd

REGIONS_DIR = Path("data/vector/regions")
FILES = [
    "pakistan-boundary.parquet",
    "pakistan-provinces.parquet",
    "pakistan-districts.parquet",
]


def main():
    for filename in FILES:
        path = REGIONS_DIR / filename
        if not path.exists():
            raise FileNotFoundError(path)
        gdf = gpd.read_parquet(path)
        print(f"{filename}: {len(gdf)} features, CRS={gdf.crs}")
        print(gdf.head(2))
        print("-" * 60)


if __name__ == "__main__":
    main()

