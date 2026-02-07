## Data Setup Guide

This project tracks only lightweight seed assets (GeoJSON boundaries) and keeps the full data lake in `data/` locally. Follow these steps whenever you set up a new machine or refresh the region data.

### 1. Prerequisites

```bash
conda activate climate-data-portal
```

Make sure the cleaned GeoJSON seeds live under `infrastructure/seed-data/`:

- `pakistan-boundary.geojson`
- `pakistan-boundary-lines.geojson`
- `pakistan-provinces.geojson`
- `pakistan-districts.geojson`

### 2. Create the data directory structure

```bash
bash infrastructure/scripts/init-data-structure.sh
```

This script:

1. Creates the entire `data/` tree (rasters, timeseries, vector, cache, etc.).
2. Copies the GeoJSON seeds into `data/vector/regions/`.
3. Drops a placeholder DuckDB file under `data/cache/`.

You can rerun it safely—it is idempotent.

### 3. Convert GeoJSON → GeoParquet

```bash
python infrastructure/scripts/convert-geojson-to-parquet.py
```

This reads every GeoJSON in `data/vector/regions/` and writes a matching `.parquet` file using GeoPandas with Zstandard compression. The backend only reads the Parquet versions, so always run this step after updating any GeoJSON seeds.

### 4. Verify the region data

```bash
python - <<'PY'
from app.data.duckdb_client import db_client
print(db_client.get_provinces().head())
print(db_client.get_districts().head())
PY
```

You should see pandas tables with province/district metadata. If DuckDB raises “file not found,” confirm the Parquet files exist in `data/vector/regions/`.

### 5. (Optional) Google Earth Engine authentication

When you are ready to run any GEE-powered scripts, authenticate once per machine:

```bash
earthengine authenticate --force
```

Use the same Google account that has access to the `climate-portal-475215` project. After authenticating, you can run `python test_gee.py` to confirm:

```bash
python test_gee.py
```

This prints Pakistan’s area and confirms GEE credentials are valid.

### Summary

1. `bash infrastructure/scripts/init-data-structure.sh`
2. `python infrastructure/scripts/convert-geojson-to-parquet.py`
3. Verify with the DuckDB client (and `earthengine authenticate` when needed).

Repeat steps 2–3 whenever GeoJSON seeds change. This keeps the local Parquet files in sync for the backend and data pipeline.

