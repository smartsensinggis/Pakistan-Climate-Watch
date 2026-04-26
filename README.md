# Pakistan Climate Portal

An end-to-end climate data portal for Pakistan. It includes:
- **Backend API** for climate timeseries, snapshots, and metadata
- **Frontend (Vite + React)** for exploration, analytics, and maps
- **Data pipeline** for downloading and processing ERA5, CHIRPS, MODIS, and more

## Who this is for

- Researchers and analysts who need climate indicators by district
- Developers building dashboards or climate services for Pakistan
- Data teams that need a repeatable pipeline for climate datasets

## Key features

- District-level climate timeseries and latest snapshots
- Download and ETL jobs for common climate sources
- Simple API for charts, analytics, and web maps

## Tech stack

- Backend: FastAPI
- Frontend: React + Vite
- Data: GeoParquet / parquet outputs
- Pipeline: Python jobs in `data_pipeline/`

## Quickstart (Local Development)

### 1) Backend (FastAPI)
```bash
conda env create -f environment.yml
conda activate climate-data-portal

cd backend
cp .env.example .env
uvicorn app.main:app --reload
```

Health check: `http://localhost:8000/api/health/`

### 2) Frontend (Vite + React)
```bash
cd frontend
npm install
npm run dev
```

Open: `http://localhost:5173/`

If the backend is not on the default URL, set:
```
VITE_API_BASE_URL=http://localhost:8000/api
```
in `frontend/.env`

### 3) Data Setup
Follow the [data setup guide](docs/data-setup.md) to prepare the `data/` directory.

## API Quickstart

- **Explore timeseries** – POST `http://localhost:8000/api/explore/timeseries`
  ```bash
  curl -X POST http://localhost:8000/api/explore/timeseries \
    -H "Content-Type: application/json" \
    -d '{"district_id": "40308", "variable_id": "temp_mean"}'
  ```
  Returns daily values sourced from district-level Parquet files created by the temperature/rainfall pipelines.

- **District detail** – GET `http://localhost:8000/api/regions/districts/<district_id>`
  ```bash
  curl http://localhost:8000/api/regions/districts/40308
  ```
  Responds with district metadata plus the latest snapshots for `temp_mean`, `temp_min`, `temp_max`, and `precipitation`.

## Data pipeline

The pipeline lives in `data_pipeline/` and includes download + ETL jobs for:
- ERA5 temperature
- CHIRPS rainfall
- MODIS NDVI / VCI

### Historical backfill

The ERA5 and CHIRPS jobs accept `--start-date` / `--end-date`. For big ranges, use the batch helper:

```bash
conda activate climate-data-portal
cd data_pipeline

# Download both temperature + rainfall for 2010-2018 inclusive
python -m data_pipeline.jobs.backfill_timeseries --start-year 2010 --end-year 2018

# Temperature only for 2014
python -m data_pipeline.jobs.backfill_timeseries --datasets temperature --start-year 2014 --end-year 2014
```

The helper reuses `download_temperature.py` and `download_rainfall.py`, keeping 30-day chunking to avoid GEE limits. Re-running overlapping years overwrites existing Parquet rows with fresh data.

### MODIS NDVI / VCI

NDVI comes from MODIS MOD13Q1 (16-day composites). The job applies the QA mask, aggregates NDVI per district, and computes Vegetation Condition Index (VCI) using the full historical baseline.

```bash
conda activate climate-data-portal
cd data_pipeline

python -m data_pipeline.jobs.download_ndvi --start-date 2000-02-18 --end-date 2001-12-31
```

Run it year-by-year (or in batches) until you have 2000 to present. The job merges with existing Parquet and recomputes VCI baselines, so you can rerun it as new composites arrive.

## Project structure

```
backend/            # FastAPI backend
frontend/           # React frontend
data_pipeline/      # ETL + download jobs
data/               # Local data lake (GeoParquet, etc.)
docs/               # Technical documentation
infrastructure/     # Docker + scripts
```

## Docker (Optional)

Docker is **optional**. If you plan to use it, all Dockerfiles live in:
```
infrastructure/docker/
```

Current Docker assets:
- `backend.Dockerfile`
- `frontend.Dockerfile`
- `pipeline.Dockerfile`
- `titiler.Dockerfile`

The root `docker-compose.yml` is a placeholder and can be filled in later.

## Documentation

- [Data setup](docs/data-setup.md) – how to bootstrap the local data lake and verify region files
- [Historical backfill](#historical-backfill) – run the pipeline jobs across many years

## Contributing

Issues and pull requests are welcome. If you change data pipelines, please add notes in `docs/` so others can reproduce your work.

## License

Add a license file if you plan to publish this project publicly.
