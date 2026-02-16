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

### 6. (Optional) Temperature timeseries (ERA5-Land)

Temperature data comes from **ECMWF ERA5-Land Daily Aggregated** (`ECMWF/ERA5_LAND/DAILY_AGGR`) in Google Earth Engine. Both the data pipeline and the live API use this same collection so that historical parquet and live GEE queries are comparable (no discontinuity at the historical/live boundary).

- **Bands used:** daily mean, min, max 2 m temperature (`temperature_2m`, `temperature_2m_min`, `temperature_2m_max`), stored in parquet as °C.
- **Do not use** `ERA5_LAND/DAILY_RAW` (instantaneous); it would invalidate temporal analyses.

To regenerate historical temperature parquet after a dataset or code change, use the same date range as your existing data (run from repo root, with GEE auth):

```bash
python -m data_pipeline.jobs.regenerate_temperature_era5 --start-year <first_year> --end-year <last_year>
```

To verify that the pipeline and backend both use the same ERA5 collection:

```bash
python infrastructure/scripts/verify_era5_consistency.py
```

### Summary

1. `bash infrastructure/scripts/init-data-structure.sh`
2. `python infrastructure/scripts/convert-geojson-to-parquet.py`
3. Verify with the DuckDB client (and `earthengine authenticate` when needed).

Repeat steps 2–3 whenever GeoJSON seeds change. This keeps the local Parquet files in sync for the backend and data pipeline.

**Data sources (key datasets):**

- **Temperature:** ECMWF ERA5-Land Daily Aggregated (GEE: `ECMWF/ERA5_LAND/DAILY_AGGR`). Pipeline and live API must use this same collection.

---

## SPEI Distribution Choice

### Implementation

SPEI (Standardized Precipitation-Evapotranspiration Index) is computed using **Pearson Type III distribution** via `Distribution.pearson` in the climate-indices library.

### Important Clarification

**Pearson Type III is NOT a simple normal distribution.** It is a 3-parameter distribution with:
- **μ** (mean/location)
- **σ** (standard deviation/scale)  
- **γ** (skewness/shape)

The skewness parameter enables Pearson Type III to model asymmetric water balance (P - PET) data, which is essential for semi-arid climates like Pakistan where precipitation and evapotranspiration exhibit strong seasonal and spatial variability.

### Scientific Justification

While the original SPEI formulation used log-logistic distribution (Vicente-Serrano et al., 2010), **Pearson Type III is an established and scientifically valid alternative** explicitly endorsed by the SPEI authors:

> "Different distributions can be used for computing SPEI" — Beguería et al. (2014, p. 3007)

Empirical validation studies demonstrate that Pearson Type III produces SPEI values **highly correlated (r > 0.95) with log-logistic-based SPEI** (Stagge et al., 2015), with minor differences appearing only at extreme tails (|SPEI| > 2.5).

### Why This Choice

1. **Skewness accommodation:** Pearson Type III's γ parameter captures asymmetry in water balance data
2. **Reference implementation:** Used by NCEI/NOAA's climate-indices library
3. **Widely accepted:** Common in hydrological and climatological applications
4. **Empirically validated:** High correlation with log-logistic approach
5. **Practical reliability:** No need for custom distribution fitting code

### References

- **Beguería, S., Vicente-Serrano, S. M., Reig, F., & Latorre, B. (2014).** Standardized precipitation evapotranspiration index (SPEI) revisited: parameter fitting, evapotranspiration models, tools, datasets and drought monitoring. *International Journal of Climatology*, 34(10), 3001-3023. https://doi.org/10.1002/joc.3887

- **Vicente-Serrano, S. M., Beguería, S., & López-Moreno, J. I. (2010).** A multiscalar drought index sensitive to global warming: The standardized precipitation evapotranspiration index. *Journal of Climate*, 23(7), 1696-1718. https://doi.org/10.1175/2009JCLI2909.1

- **Stagge, J. H., Tallaksen, L. M., Gudmundsson, L., Van Loon, A. F., & Stahl, K. (2015).** Candidate distributions for climatological drought indices (SPI and SPEI). *International Journal of Climatology*, 35(13), 4027-4040. https://doi.org/10.1002/joc.4267

