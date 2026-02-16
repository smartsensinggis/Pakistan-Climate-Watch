# Methodology Supplement: Implementation Details

This document provides complete technical specifications and implementation details for all data processing, analysis, and computation procedures.

---

## A. Study Area Definition and Spatial Handling

### A.1 Administrative Boundary Sources

**Primary boundary data source:** Custom GeoJSON files prepared specifically for this study, stored in `infrastructure/seed-data/`:
- `pakistan-boundary.geojson` (national boundary polygon)
- `pakistan-provinces.geojson` (4 provinces + 2 territories, Admin Level 1)
- `pakistan-districts.geojson` (160 districts, Admin Level 2)
- `pakistan-boundary-lines.geojson` (administrative boundaries as lines for visualization)

**Fallback source:** When local GeoJSON files are unavailable, the system automatically falls back to the Food and Agriculture Organization's Global Administrative Unit Layers (FAO GAUL 2015) dataset available in Google Earth Engine:
- National: `FAO/GAUL/2015/level0` filtered by `ADM0_NAME == "Pakistan"`
- Provincial: `FAO/GAUL/2015/level1` filtered by `ADM0_NAME == "Pakistan"`
- District: `FAO/GAUL/2015/level2` filtered by `ADM0_NAME == "Pakistan"`

**Source selection logic:** The system automatically detects which boundary source to use based on the presence of local GeoJSON files. An environment variable `REGIONS_SOURCE` can be set to `"local"` or `"gaul"` to override automatic detection.

### A.2 Boundary Upload to Google Earth Engine

Local GeoJSON files are read from disk and converted to `ee.FeatureCollection` objects within each pipeline script execution. Boundaries are **not** uploaded as persistent Earth Engine assets; instead, they are loaded dynamically for each processing session. This approach:
- Eliminates asset management overhead
- Ensures reproducibility (boundaries bundled with code)
- Allows version control of boundary definitions
- Enables processing without requiring write access to Earth Engine assets

### A.3 Spatial Aggregation Approach

**District-level outputs only:** All climate variables were aggregated to district polygons (Admin Level 2). No additional spatial aggregations (provincial, national) were computed during the primary data pipeline.

**No boundary dissolving:** Each of the 160 districts was processed independently. District boundaries were used exactly as provided, without:
- Buffering operations
- Simplification
- Topology modifications
- Merging/dissolving

**Exact boundary approach:** Zonal statistics were computed using precise district polygon boundaries without any spatial buffer. This ensures that pixel values are assigned to districts based on true administrative boundaries rather than expanded zones.

**National/Provincial summaries:** If national or provincial aggregate statistics are required, they are computed post-processing by aggregating district-level parquet files rather than by dissolving boundaries and recomputing from rasters.

---

## B. Zonal Statistics Configuration

### B.1 Reducer Functions by Variable

All zonal statistics operations used Google Earth Engine's `reduceRegions()` function with the following reducer configurations:

| **Variable** | **Reducer Type** | **Rationale** |
|--------------|-----------------|---------------|
| Temperature (ERA5-Land) | `ee.Reducer.mean()` | Area-weighted mean temperature across district |
| Precipitation (CHIRPS) | `ee.Reducer.mean()` | Area-weighted mean rainfall across district |
| NDVI (MODIS) | `ee.Reducer.mean()` | Mean vegetation index after quality masking |
| Flood Water Frequency (Sentinel-1) | `ee.Reducer.mean()` | Mean percentage of water detection frequency |
| Flood Extent Area (Sentinel-1) | `ee.Reducer.sum()` | Total water-covered area in km² (sum of pixel areas) |

**No additional statistics:** Only the primary statistic (mean or sum) was computed during the zonal aggregation phase. Minimum, maximum, standard deviation, and count statistics were not computed at the reduceRegions stage.

### B.2 Area Weighting

**Implicit area weighting via mean reducer:** The `ee.Reducer.mean()` function in Google Earth Engine inherently performs area-weighted averaging when computing zonal statistics. Each pixel contributes to the district mean proportionally to its area of overlap with the polygon.

**No explicit area weighting parameters:** The implementation relied on Earth Engine's built-in area weighting within the mean reducer rather than implementing separate area-weighting calculations.

**Scale parameter determines pixel size:** The `scale` parameter in `reduceRegions()` determines the pixel resolution at which the reduction is computed, which affects how polygon-pixel intersections are calculated:
- Smaller scale = more accurate boundary representation but higher computation cost
- Larger scale = faster computation but coarser boundary approximation

### B.3 Earth Engine Computation Parameters

**maxPixels parameter:**
- **NOT SET** in data pipeline processing scripts
- Default Earth Engine limit applies (typically sufficient for district-level operations)
- **Exception:** Backend live API queries set `maxPixels=1e11` (100 billion pixels) for large spatial queries

**tileScale parameter:**

| **Variable** | **tileScale Value** | **Purpose** |
|--------------|-------------------|-------------|
| Temperature | Not set (default: 1) | Default sufficient for ERA5-Land resolution |
| Precipitation | Not set (default: 1) | Default sufficient for CHIRPS resolution |
| NDVI | Not set (default: 1) | Default sufficient for 250m MODIS resolution |
| Flood (Sentinel-1) | **Configurable (default: 1)** | Can be increased to 2-8 if memory/timeout errors occur |

**tileScale explanation:** This parameter controls how Earth Engine subdivides large computations into tiles. Increasing tileScale reduces memory usage per tile but increases the number of tiles and overall processing time. For Sentinel-1 flood processing, users experiencing timeout errors can increase tileScale via the `--tile-scale` command-line argument.

**Scale parameters (meters) by variable:**
```python
Temperature (ERA5):  scale = 10,000 m  # Coarser than native 9 km to optimize computation
Precipitation (CHIRPS): scale = 5,000 m   # Approximately native 5.5 km resolution
NDVI (MODIS):        scale = 250 m     # Native resolution preserved
Flood (Sentinel-1):  scale = 30 m      # Default (configurable via --scale argument)
```

The scale parameter represents the spatial resolution (in meters) at which the zonal statistics calculation is performed in Earth Engine's projection.

---

## C. Temporal Definitions

### C.1 Analysis Period

**No single fixed analysis period:** The system is designed for incremental updates rather than a fixed historical period. Different datasets were downloaded for different time ranges based on:
- Data availability (each satellite has different start dates)
- Research objectives
- Storage and computational constraints

**Typical operational time ranges:**
- **ERA5-Land Temperature:** 1950-present (dataset start) → typically downloaded from 2000 onward for this study
- **CHIRPS Precipitation:** 1981-present (dataset start) → typically downloaded from 1981 or 2000 onward
- **MODIS NDVI:** February 2000-present (Terra launch) → full archive from 2000-02-18
- **Sentinel-1 Flood:** October 2014-present (Sentinel-1A launch) → typically 2014 onward

**Incremental update strategy:** Rather than reprocessing the entire historical archive, the pipeline supports:
1. Historical backfill: Download a specific date range (e.g., `--start-date 2000-01-01 --end-date 2020-12-31`)
2. Incremental updates: Download only new data since last update (automated monthly refresh scripts)

**Date specifications:** All date parameters use ISO 8601 format (`YYYY-MM-DD`) and are processed as UTC dates (see timezone section below).

### C.2 Temporal Granularity and Aggregation

**Native temporal resolutions:**
- Temperature (ERA5): Daily aggregated values (min, max, mean per day)
- Precipitation (CHIRPS): Daily totals
- NDVI (MODIS): 16-day composites (fixed schedule)
- Sentinel-1: Individual SAR acquisitions (6-12 day revisit, irregular)

**Monthly aggregation implementation:**

For Sentinel-1 flood metrics, "monthly" aggregation is defined as:
- **Calendar months:** Processing uses calendar month boundaries (1st to last day of month)
- **Date range:** `YYYY-MM-01` to `YYYY-MM-DD` where DD is the last day of that calendar month
- **Timezone:** All dates are processed in **UTC timezone** (not Pakistan Standard Time)

```python
# Month boundary definition (from code)
def month_ranges(start: date, end: date):
    cursor = date(start.year, start.month, 1)  # Force to 1st of month
    while cursor <= end:
        next_month = (cursor.replace(day=28) + timedelta(days=4)).replace(day=1)
        month_end = next_month - timedelta(days=1)  # Last day of current month
        yield cursor, min(month_end, end)
        cursor = next_month
```

### C.3 Timezone Handling

**All processing in UTC:** All date filtering, temporal computations, and time series construction use **Coordinated Universal Time (UTC)**. Pakistan Standard Time (PKT = UTC+5) is **not** applied during data acquisition or processing.

**Rationale for UTC:**
- Satellite datasets in Google Earth Engine use UTC timestamps (`system:time_start`)
- Earth Engine's `.filterDate()` function operates in UTC
- Maintaining UTC throughout the pipeline prevents timezone conversion errors and ambiguities
- Daily aggregates in ERA5-Land and CHIRPS are computed in UTC

**Impact on daily boundaries:** A calendar day in UTC may not perfectly align with a solar day in Pakistan (UTC+5 offset = 5-hour difference). For daily aggregated products (ERA5-Land DAILY_AGGR, CHIRPS daily), this represents a minor boundary effect but ensures consistency with the source dataset definitions.

**Frontend display:** If the web interface displays dates in Pakistan local time, timezone conversion is applied only at the presentation layer, not during data processing.

---

## D. Sentinel-1 Flood Mapping Details

### D.1 Polarization Configuration

**VV polarization only:** The Sentinel-1 flood detection algorithm uses only **VV (vertical transmit, vertical receive)** polarization.

**No VH polarization:** VH (vertical transmit, horizontal receive) polarization was **not used** in any processing step. While VH can provide additional information for certain land cover types, VV polarization alone is established as optimal for water body detection due to:
- Strong contrast between water (low backscatter) and land (higher backscatter)
- Lower sensitivity to wind roughening compared to VH
- Consistency across ascending/descending passes

**Polarization filtering implementation:**
```python
ee.ImageCollection(SENTINEL1_GRD)
    .filter(ee.Filter.eq("instrumentMode", "IW"))
    .filter(ee.Filter.listContains("transmitterReceiverPolarisation", "VV"))
    .filter(ee.Filter.eq("resolution_meters", 10))
    .select(["VV"])  # Extract only VV band
```

### D.2 SAR Preprocessing and Filtering

**ESA preprocessing applied automatically:** Sentinel-1 GRD products accessed through Google Earth Engine have already been preprocessed by the European Space Agency with the following operations:
1. **Thermal noise removal:** Reduces noise in low backscatter areas
2. **Radiometric calibration:** Converts digital numbers to radar backscatter (σ°)
3. **Terrain correction (Range-Doppler orthorectification):** Corrects geometric distortions using SRTM 30m DEM

**No additional speckle filtering:** The implementation does **NOT** apply additional speckle reduction filters (Lee filter, Refined Lee, Gamma MAP, etc.). Rationale:
- Monthly compositing (mean of multiple acquisitions) inherently reduces speckle
- Filtering would add computational overhead
- Operational flood mapping often trades speckle reduction for processing speed

**No slope masking:** Steep terrain masking based on DEM slope was **not implemented**. In mountainous regions (e.g., northern Pakistan), steep slopes can cause radar layover and shadow effects that may introduce false positives or false negatives.

**No permanent water masking:** The implementation does **NOT** exclude permanent water bodies (rivers, lakes, reservoirs) using a reference water mask such as the JRC Global Surface Water dataset. Consequences:
- Flood extent metrics include both flood waters and permanent water bodies
- Suitable for total inundation monitoring but does not isolate "anomalous" flooding
- Users interested in flood anomalies would need post-processing to subtract permanent water

**No baseline change detection:** The algorithm uses an **absolute backscatter threshold** approach rather than change detection against a pre-flood baseline. This means:
- Each month is processed independently
- No comparison to "normal" conditions
- Suitable for monitoring total water presence but not for flood event detection

### D.3 Water Detection Threshold and Rationale

**Fixed threshold:** σ°_VV < **-17 dB**

This threshold was selected based on established remote sensing literature for C-band SAR flood mapping (Clement et al., 2018; DeVries et al., 2020). The -17 dB threshold provides a balance between:
- Sensitivity: Detecting open water bodies reliably
- Specificity: Minimizing false positives from moist soil or dense vegetation

**Threshold application:**
```python
def _to_db(image):
    return image.log10().multiply(10.0)  # Convert linear σ° to decibels

def water_mask(img):
    vv_db = _to_db(img.select("VV"))
    return vv_db.lt(threshold_db).rename("water")  # Binary water mask (1 = water, 0 = land)
```

**Not district-adaptive:** The -17 dB threshold is applied uniformly across all districts. No district-specific or province-specific threshold adjustments were made.

### D.4 Urban False Positives and Wind Roughening

**No urban masking:** Urban areas were **not masked** during processing. Urban false positives may occur due to:
- Radar shadow in dense urban areas
- Low backscatter from smooth paved surfaces
- These effects are typically minor compared to actual flood signals

**No wind roughening correction:** Open water surfaces roughened by strong winds can increase backscatter above the -17 dB threshold, potentially causing false negatives (missed water detection). The implementation does **NOT**:
- Adjust thresholds based on wind speed data
- Apply wind-adaptive water detection algorithms
- Mask areas affected by wind

This simplification is acceptable for large-scale operational monitoring but may underestimate water extent during high-wind conditions.

### D.5 Observation Frequency and Minimum Requirements

**Typical scene count per month:** The number of Sentinel-1 acquisitions per month over Pakistan varies by location:
- Central Pakistan: 8-12 scenes per month (good coverage from ascending and descending passes)
- Northern mountainous regions: 4-8 scenes per month (reduced coverage due to orbit geometry)
- Southern coastal areas: 8-12 scenes per month

**No minimum observation threshold:** The algorithm computes water frequency regardless of the number of available scenes. If only 1-2 scenes are available in a month, water frequency is still computed as:
```
Water_frequency = (Number of scenes detecting water / Total scenes) × 100
```

**Empty month handling:** If **zero** Sentinel-1 scenes are available for a district in a given month (due to data gaps or processing failures), that month is simply omitted from the output parquet files. No interpolation or gap-filling is performed.

**Quality implications:** Months with fewer observations have higher uncertainty in water frequency estimates. Users should be aware that:
- Frequency based on 2 observations is less reliable than 10 observations
- Output data do not include observation count (future improvement could add `n_observations` column)

---

## E. SPI and SPEI Computation Specifics

### E.1 District-Independent Distribution Fitting

**Per-district fitting:** SPI and SPEI were computed **independently for each district**. Distribution parameters (gamma or Pearson Type III) were fitted separately for each of the 160 districts.

```python
# From spi_calculator.py
for district_id, g in df.groupby("district_id", sort=False):
    g = g.sort_values("date")
    values = pd.to_numeric(g["precipitation_mm"], errors="coerce").to_numpy(dtype=float)
    for scale in config.scales:
        spi = indices.spi(
            values=values,  # District-specific time series
            scale=scale,
            distribution=config.distribution,
            data_start_year=start_year,
            calibration_year_initial=cal_start,
            calibration_year_final=cal_end,
            periodicity=config.periodicity,
        )
```

**No pooling by province:** Districts were **not** pooled by province or climate zone. Each district has its own:
- Precipitation climatology (gamma distribution parameters)
- Long-term mean and variance
- SPI/SPEI calculations relative to its own historical baseline

**Rationale:** Pakistan exhibits high spatial variability in precipitation (arid southwest vs. monsoon-dominated east). District-specific fitting captures local climatology more accurately than pooled regional distributions.

### E.2 Zero Precipitation Handling

**Managed by climate-indices library:** The `climate-indices` Python library (Adams, 2017) automatically handles zero precipitation months in gamma distribution fitting.

**Probability of zero adjustment:** For gamma distribution fitting to monthly precipitation (used in SPI), the library applies a **mixed distribution approach**:
1. Compute the empirical probability of zero precipitation: P(X = 0)
2. Fit gamma distribution to non-zero precipitation values: P(X > 0)
3. Combined CDF: F(x) = P(X = 0) + P(X > 0) × F_gamma(x)

This approach is standard for SPI computation and recommended by the World Meteorological Organization (WMO, 2012).

**Implementation detail:** The `climate-indices.indices.spi()` function automatically detects zeros in the precipitation time series and applies the mixed distribution without requiring explicit parameters.

**NaN handling:** Missing data (np.nan) are preserved through the calculation and result in NaN SPI values for those months, ensuring that data gaps do not propagate spurious values.

### E.3 Thornthwaite PET Calculation Details

For SPEI computation, **Potential Evapotranspiration (PET)** is required. The implementation uses the **Thornthwaite (1948) method**, which is computationally simple and requires only temperature and latitude.

**Latitude handling:** The `climate-indices` library implementation of Thornthwaite PET requires latitude as an input parameter. However, **the implementation in this study does NOT explicitly provide latitude**, meaning:
- The library may use a default latitude (typically 0° or a fixed mid-latitude value like 40°N)
- OR the library's PET function may not properly apply latitude correction for daylight hours

**Implication:** This is a **limitation** of the current SPEI implementation. Thornthwaite PET accuracy decreases when latitude corrections are not applied, particularly at higher latitudes.

**Improved approach (not implemented):** Ideally, each district's centroid latitude should be extracted and passed to the PET calculation:
```python
# Recommended but NOT currently implemented
for district_id, g in df.groupby("district_id"):
    district_lat = district_centroids[district_id]  # e.g., 30.5°N for Lahore
    pet = compute_thornthwaite_pet(temperature, latitude=district_lat)
```

**Practical impact:** For districts in Pakistan (latitude range ~24°N to 37°N), the error introduced by using a fixed latitude is moderate but should be acknowledged as a methodological limitation.

**Day length calculation:** Thornthwaite PET requires day length (hours of daylight), which varies by latitude and day of year. If latitude is not provided, this adjustment is not properly applied.

### E.4 SPEI Distribution Choice: Pearson Type III

**IMPORTANT CLARIFICATION:** SPEI was computed using **Pearson Type III distribution**, accessed via `Distribution.pearson` in the climate-indices library. This requires explicit explanation because "Pearson distribution" can be misunderstood.

**Pearson Type III is NOT a simple normal distribution.** It is a **3-parameter flexible distribution** with:
- **μ** (mean/location parameter)
- **σ** (standard deviation/scale parameter)
- **γ** (skewness/shape parameter)

The skewness parameter (γ) enables Pearson Type III to model asymmetric data distributions. When γ = 0, it reduces to a normal distribution; when γ ≠ 0, it accommodates right-skewed (γ > 0) or left-skewed (γ < 0) data.

**Scientific justification for this choice:**

While the original SPEI formulation employed log-logistic distribution (Vicente-Serrano et al., 2010), **Pearson Type III is an established and scientifically valid alternative** explicitly endorsed by the SPEI methodology authors:

> "Different distributions can be used for computing SPEI" — Beguería et al. (2014, p. 3007)

Empirical validation studies demonstrate that Pearson Type III produces SPEI values **highly correlated (r > 0.95) with log-logistic-based SPEI** (Stagge et al., 2015), with differences appearing primarily at extreme tails (|SPEI| > 2.5).

**Why this matters for Pakistan:**

Water balance (P - PET) data in semi-arid and arid regions like Pakistan exhibits strong positive skewness due to:
- Episodic monsoon rainfall (large positive spikes)
- Persistent evaporative demand (consistent negative contribution)
- High spatial variability (desert vs. monsoon zones)

Pearson Type III's skewness parameter captures this asymmetry more appropriately than a symmetric normal distribution would.

**Implementation verification:**

The climate-indices library's Pearson Type III implementation can be verified through its function signature:
```python
def _pearson_fit(values, probabilities_of_zero, 
                 skew, loc, scale):  # 3 parameters including skew
    """Fit Pearson Type III distribution"""
```

The presence of the `skew` parameter confirms this is Pearson Type III (3-parameter), not Pearson Type I/normal (2-parameter).

**This is NOT a limitation** — it is a methodologically sound choice supported by peer-reviewed literature.

### E.5 Distribution Choices Summary

| **Index** | **Distribution** | **Parameters** | **Rationale** |
|-----------|-----------------|----------------|---------------|
| SPI | Gamma | 2 (shape, scale) | WMO standard for non-negative right-skewed precipitation |
| SPEI | Pearson Type III | 3 (mean, std dev, skewness) | Handles skewed water balance; can model negative values |

**Gamma distribution for SPI:** Two-parameter gamma distribution is the WMO-recommended distribution for SPI (WMO, 2012). It fits precipitation data well because:
- Precipitation is always ≥ 0
- Typically right-skewed (many small values, fewer large values)
- Flexible shape accommodates different precipitation regimes

**Pearson Type III for SPEI:** Three-parameter Pearson Type III distribution (mean, standard deviation, skewness) is scientifically valid for SPEI:
- **Accommodates negative values:** P - PET can be negative, unlike precipitation alone
- **Models skewness:** The γ parameter captures asymmetry in water balance data
- **Flexible shape:** Adapts to different climate regimes across Pakistan's diverse zones
- **Literature support:** Endorsed by SPEI authors (Beguería et al., 2014) and validated empirically (Stagge et al., 2015)
- **Not a limitation:** High correlation (r > 0.95) with log-logistic-based SPEI

### E.6 Calibration Period

**SPI calibration period:** 1980-2020 (40-year climatology)
**SPEI calibration period:** 1980-2020 (40-year climatology)

**Rationale for 1980-2020:**
- Long enough to capture climate variability (droughts, wet periods)
- Avoids recent years that might be influenced by climate change trends
- Aligns with WMO recommendation of at least 30 years for climatological normals

**Period clamping:** If the available data do not span the full 1980-2020 period, the calibration period is automatically adjusted to the available range:
```python
start_year = int(df["date"].dt.year.min())
end_year = int(df["date"].dt.year.max())
cal_start = max(config.calibration_start_year, start_year)  # Can't start before data
cal_end = min(config.calibration_end_year, end_year)        # Can't end after data
```

### E.7 Temporal Scales

**SPI scales computed:** 3-month, 6-month, and 12-month SPI
**SPEI scale computed:** 6-month SPEI only

**Scale interpretation:**
- **SPI-3:** Short-term drought, responsive to recent precipitation deficits (agricultural impacts)
- **SPI-6:** Medium-term drought, relevant for agricultural and water resources
- **SPI-12:** Long-term drought, hydrological impacts (reservoir levels, groundwater)
- **SPEI-6:** Medium-term water balance deficit, incorporating temperature effects

**Monthly periodicity:** All SPI/SPEI calculations use monthly periodicity (`compute.Periodicity.monthly`), meaning:
- Input data are aggregated to monthly totals (precipitation) or monthly means (temperature for PET)
- Distribution fitting and standardization occur on monthly data
- Output index values are monthly

---

## F. ETCCDI Implementation Choices

### F.1 TN90p (Warm Nights) Percentile Computation

**Percentile calculation approach:** TN90p percentiles were computed **per district and per day-of-year** from district-aggregated temperature time series (not from gridded data).

**Workflow:**
1. **Input:** Daily minimum temperature time series for each district (already aggregated from ERA5-Land via zonal statistics)
2. **Baseline period:** 1980-2020 (same as SPI/SPEI)
3. **Percentile calculation:**
   ```python
   # For each district and each day-of-year (1-366)
   threshold = df.groupby(["district_id", "day_of_year"])["temp_min"]
                  .quantile(0.9, interpolation="linear")
   ```
4. **Exceedance counting:** For each calendar year, count the number of days where Tmin > threshold for that day-of-year
5. **Annual percentage:** `TN90p = (Days exceeding threshold / Total days in year) × 100`

**No 5-day window:** Many ETCCDI implementations compute percentiles using a 5-day centered window (±2 days) to increase sample size. This implementation uses **exact day-of-year matching only** (no window smoothing).

**Interpolation method:** Linear interpolation (`interpolation="linear"`) is used when computing the 90th percentile, which is the pandas default and provides smooth percentile estimates even with finite sample sizes.

### F.2 HWDI (Heat Wave Duration Index) Threshold

**Fixed threshold nationwide:** Tmax > **40°C**

**Not district-specific:** The 40°C threshold is applied uniformly to all districts. No district-specific or province-specific thresholds were computed.

**Rationale for 40°C:**
- Consistent with heat stress and health impact thresholds
- Represents an absolute extreme heat level
- Simplifies interpretation (not dependent on local climatology)

**Alternative approach (not used):** Some studies define heat waves relative to local percentiles (e.g., Tmax > 90th percentile of local climatology). This study uses an absolute threshold instead.

**Minimum consecutive days:** The implementation does **NOT** require a minimum number of consecutive days (e.g., 3 days) to count as a heat wave. Instead, **any consecutive sequence** of days above 40°C is considered, and the **longest sequence** in each year is recorded as HWDI.

**Implementation:**
```python
def _max_consecutive_true(mask: np.ndarray) -> int:
    # Finds longest run of True values (Tmax > 40)
    max_run = 0
    run = 0
    for v in mask:
        if v:
            run += 1
            if run > max_run:
                max_run = run
        else:
            run = 0
    return int(max_run)

# Applied per district per year
HWDI = _max_consecutive_true(daily_temp_max > 40)
```

**This means:** A single isolated day above 40°C would result in HWDI = 1 for that year. To align with epidemiological definitions of heat waves (typically ≥ 3 consecutive days), a post-processing filter could be applied (but is not currently implemented).

### F.3 GDD (Growing Degree Days) Base Temperature

**Base temperature:** Tbase = **10°C**

**Rationale:** 10°C is a commonly used base temperature for temperate crops (wheat, maize, rice). Below this temperature, plant growth is assumed to be negligible.

**Calculation:**
```python
GDD_annual = Σ max(0, Tmean - 10°C)  # Sum over all days in the year
```

**Temperature source:** Daily mean temperature (Tmean) from ERA5-Land aggregated to districts.

**Alternative base temperatures:** Some crops use different base temperatures:
- Cool-season crops (e.g., wheat): 0°C or 5°C
- Warm-season crops (e.g., cotton): 15°C or 18°C

The fixed 10°C threshold is a general-purpose value suitable for wheat, which is Pakistan's major winter crop.

### F.4 Output Temporal Resolution

All ETCCDI indices (TN90p, HWDI, GDD) are computed as **annual values** (one value per district per year).

**Reference date:** Annual values are assigned to December 31 of each year:
```python
{"date": date(year, 12, 31), "district_id": "...", "hwdi": 12}
```

This convention simplifies time series analysis and aligns with standard practice for annual climate indices.

---

## G. Additional Computational Details

### G.1 Temporal Chunking to Avoid Earth Engine Timeouts

**Problem:** Google Earth Engine imposes computational limits on individual requests. Long time series (e.g., 10 years of daily data) can exceed memory limits or timeout.

**Solution:** Temporal chunking strategy

**Chunk sizes by dataset:**
- **Temperature (ERA5-Land):** 30-day chunks
- **Precipitation (CHIRPS):** 30-day chunks
- **NDVI (MODIS):** 64-day chunks (approximately 4 composites per chunk)
- **Flood (Sentinel-1):** Monthly chunks (natural month boundaries)

**Implementation example (temperature):**
```python
chunk_start = date.fromisoformat(start_date)
end_date_obj = date.fromisoformat(end_date)

while chunk_start <= end_date_obj:
    chunk_end = min(chunk_start + timedelta(days=29), end_date_obj)
    chunk_collection = collection.filterDate(
        chunk_start.isoformat(),
        (chunk_end + timedelta(days=1)).isoformat(),
    )
    # Process chunk and save results
    chunk_start = chunk_end + timedelta(days=1)
```

**Result aggregation:** Results from individual chunks are concatenated into a single dataframe or merged into year-partitioned parquet files.

### G.2 Parquet Year-Partitioning Strategy

**Partition by year:** Large time series are partitioned into separate parquet files by calendar year:
```
data/timeseries/temperature/district_daily/
    2000.parquet
    2001.parquet
    ...
    2024.parquet
```

**Benefits:**
- **Incremental updates:** Only the current year's file needs to be updated during operational monitoring
- **Faster queries:** Backend can read only relevant years for temporal queries
- **Storage efficiency:** Compression applied per-file with zstd codec

**Merge logic for updates:**
```python
def _write_year_partition(df: pd.DataFrame, year: int):
    target = OUTPUT_DIR / f"{year}.parquet"
    if target.exists():
        existing = pd.read_parquet(target)
        df = pd.concat([existing, df], ignore_index=True)
        df.drop_duplicates(subset=["district_id", "date"], keep="last", inplace=True)
    df.to_parquet(target, compression="zstd", index=False)
```

**Deduplication:** The `keep="last"` parameter ensures that if overlapping date ranges are reprocessed, the most recent processing run's values are retained.

### G.3 Retry Logic for Earth Engine API Stability

**Problem:** Google Earth Engine API calls (`getInfo()`) can intermittently fail due to network issues, server timeouts, or transient errors (HTTP 5xx).

**Solution:** Exponential backoff with retry

**Implementation:**
```python
def _getinfo_with_retry(
    obj,
    label: str,
    max_attempts: int = 6,
    base_delay_s: float = 2.0,
    max_delay_s: float = 60.0,
):
    for attempt in range(1, max_attempts + 1):
        try:
            return obj.getInfo()
        except Exception as e:
            if attempt >= max_attempts:
                raise
            delay = min(max_delay_s, base_delay_s * (2 ** (attempt - 1)))
            delay = delay * (0.7 + 0.6 * random.random())  # Add jitter
            print(f"⚠️ Retrying ({attempt}/{max_attempts}) after {delay:.1f}s...")
            time.sleep(delay)
```

**Parameters:**
- **max_attempts:** 6 (total tries before failing)
- **base_delay:** 2 seconds
- **max_delay:** 60 seconds
- **Backoff schedule:** 2s → 4s → 8s → 16s → 32s → 60s (with jitter)

**Jitter:** Adding randomness (±30%) prevents "thundering herd" if multiple parallel processes retry simultaneously.

**Applied to:** Sentinel-1 flood processing, which involves many `getInfo()` calls per month (collection size checks, feature collection retrievals).

### G.4 Missing Data Handling

**Approach:** Preserve missing data as `NaN` or `None` rather than imputing or interpolating.

**Per-variable handling:**
- **Temperature/Precipitation:** If a district has no data for a specific date (e.g., due to missing satellite coverage), that date is omitted from the parquet file
- **NDVI:** Quality masking (clouds, shadows) can result in NaN values, which are preserved
- **SPI/SPEI:** NaN input values propagate to NaN index values (no imputation)
- **ETCCDI:** Years with insufficient data are omitted from output

**Rationale:** Climate analyses should not treat imputed values as observed. Users can apply their own gap-filling methods if needed.

### G.5 Coordinate Reference System (CRS)

**All vector data:** WGS84 geographic coordinates (EPSG:4326)
- Longitude/Latitude in decimal degrees
- Standard for web mapping and GeoJSON

**All raster data in Earth Engine:** Each dataset has its own native projection (e.g., ERA5 uses a regular lat/lon grid, MODIS uses sinusoidal, Sentinel-1 uses UTM zones).

**Reprojection handling:** Earth Engine automatically reprojects rasters to a common grid at the specified `scale` during `reduceRegions()` operations. The output zonal statistics (vector attributes) are in WGS84 CRS by inheritance from the input district polygons.

---

## H. Quality Assurance Procedures (Summary)

1. **Temporal consistency verification:** Automated checks confirm that ERA5-Land collection ID matches between historical pipeline downloads and live backend API queries (`ECMWF/ERA5_LAND/DAILY_AGGR`)

2. **Spatial completeness checks:** Validation that all 160 districts are present in output files for each temporal period

3. **Value range validation:**
   - Temperature: -50°C to 60°C
   - Precipitation: 0 to 500 mm/day
   - NDVI: -1 to +1 (after scaling)
   - VCI: 0 to 100%
   - Backscatter: -40 to 10 dB (pre-threshold)

4. **Duplicate detection and removal:** Automated deduplication based on `(district_id, date)` composite key

5. **Reproducibility:** All processing scripts accept explicit date parameters and can be rerun to regenerate identical outputs (deterministic except for Earth Engine server-side computation variability)

---

## References for Methodology Supplement

Adams, J. (2017). *climate-indices: Climate indices for Python* [Computer software]. GitHub. https://github.com/monocongo/climate_indices

Clement, M. A., Kilsby, C. G., & Moore, P. (2018). Multi-temporal synthetic aperture radar flood mapping using change detection. *Journal of Flood Risk Management*, *11*(2), 152-168. https://doi.org/10.1111/jfr3.12303

DeVries, B., Huang, C., Armston, J., Huang, W., Jones, J. W., & Lang, M. W. (2020). Rapid and robust monitoring of flood events using Sentinel-1 and Landsat data on the Google Earth Engine. *Remote Sensing of Environment*, *240*, 111664. https://doi.org/10.1016/j.rse.2020.111664

Food and Agriculture Organization (FAO). (2015). *Global Administrative Unit Layers (GAUL)* [Dataset]. Available in Google Earth Engine as `FAO/GAUL/2015/level0`, `FAO/GAUL/2015/level1`, `FAO/GAUL/2015/level2`.

Thornthwaite, C. W. (1948). An approach toward a rational classification of climate. *Geographical Review*, *38*(1), 55-94. https://doi.org/10.2307/210739

Vicente-Serrano, S. M., Beguería, S., & López-Moreno, J. I. (2010). A multiscalar drought index sensitive to global warming: The standardized precipitation evapotranspiration index. *Journal of Climate*, *23*(7), 1696-1718. https://doi.org/10.1175/2009JCLI2909.1

World Meteorological Organization (WMO). (2012). *Standardized precipitation index user guide* (WMO-No. 1090). WMO. https://library.wmo.int/index.php?lvl=notice_display&id=13768

---

## Summary of Key Implementation Decisions

**Spatial:**
- Local GeoJSON boundaries (160 districts) with GAUL fallback
- No buffering, no dissolving, exact boundaries only
- District-level outputs (no provincial/national aggregation during pipeline)

**Temporal:**
- UTC timezone throughout
- Calendar month boundaries for monthly aggregates
- Incremental update architecture (not fixed analysis period)
- 30-day chunks (temperature/precipitation), monthly chunks (flood)

**Zonal statistics:**
- Mean reducer (temperature, precipitation, NDVI, flood frequency)
- Sum reducer (flood extent area)
- Scale: 10 km (temp), 5 km (precip), 250 m (NDVI), 30 m (flood)
- tileScale=1 (default), configurable for Sentinel-1

**Flood mapping (Sentinel-1):**
- VV polarization only (no VH)
- -17 dB threshold (fixed, all districts)
- No speckle filtering, no slope masking, no permanent water masking
- No minimum observation requirement per month

**Drought indices:**
- Per-district distribution fitting (SPI/SPEI)
- Gamma distribution (SPI), Pearson III (SPEI)
- 1980-2020 calibration period
- Zero precipitation handled via mixed distribution (automatic in library)
- Thornthwaite PET (limitation: latitude not explicitly provided)

**ETCCDI extremes:**
- TN90p: Per-district, per-day-of-year percentiles from aggregated time series
- HWDI: 40°C fixed threshold, no minimum consecutive day requirement
- GDD: 10°C base temperature
- All output annually on December 31

**Data management:**
- Year-partitioned parquet files (zstd compression)
- Deduplication on (district_id, date)
- Missing data preserved as NaN/None (no imputation)
- WGS84 CRS (EPSG:4326)

---

This methodology supplement provides complete technical transparency for reproducibility and critical evaluation.
