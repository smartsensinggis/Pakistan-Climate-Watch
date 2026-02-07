"""Download Pakistan admin boundaries from GEE and save as GeoParquet."""

from __future__ import annotations

from pathlib import Path

import geopandas as gpd

from data_pipeline.gee.auth import (
    get_pakistan_boundary,
    get_pakistan_districts,
    get_pakistan_provinces,
    initialize_gee,
)

OUTPUT_DIR = Path("data/vector/regions")


def feature_collection_to_gdf(fc) -> gpd.GeoDataFrame:
    """Convert an EE FeatureCollection to a GeoDataFrame."""
    geojson = fc.getInfo()
    gdf = gpd.GeoDataFrame.from_features(geojson["features"])
    gdf.set_crs("EPSG:4326", inplace=True)
    return gdf


def save_parquet(gdf: gpd.GeoDataFrame, path: Path):
    """Write GeoDataFrame to Parquet with zstd compression."""
    path.parent.mkdir(parents=True, exist_ok=True)
    gdf.to_parquet(path, compression="zstd")
    print(f"✅ Saved {path} ({len(gdf)} features)")


def download_regions():
    """Fetch boundary/province/district layers and save them."""
    if not initialize_gee():
        raise SystemExit("Earth Engine auth failed.")

    print("📍 Downloading Pakistan boundary...")
    boundary = feature_collection_to_gdf(get_pakistan_boundary())
    save_parquet(boundary, OUTPUT_DIR / "pakistan-boundary.parquet")

    print("📍 Downloading provinces...")
    provinces = feature_collection_to_gdf(get_pakistan_provinces())
    provinces = provinces.rename(columns={"ADM1_NAME": "province_name", "ADM1_CODE": "province_id"})
    save_parquet(provinces[["province_name", "province_id", "geometry"]], OUTPUT_DIR / "pakistan-provinces.parquet")

    print("📍 Downloading districts...")
    districts = feature_collection_to_gdf(get_pakistan_districts())
    districts = districts.rename(
        columns={
            "ADM2_NAME": "district_name",
            "ADM2_CODE": "district_id",
            "ADM1_NAME": "province_name",
            "ADM1_CODE": "province_id",
        }
    )
    save_parquet(
        districts[["district_name", "district_id", "province_name", "province_id", "geometry"]],
        OUTPUT_DIR / "pakistan-districts.parquet",
    )


if __name__ == "__main__":
    download_regions()

