#!/usr/bin/env bash
#
# Ensure the local data lake folders exist and seed small helper files.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
DATA_DIR="${ROOT_DIR}/data"
SEED_DIR="${ROOT_DIR}/infrastructure/seed-data"

log() {
  printf '[init-data-structure] %s\n' "$1"
}

log "Ensuring data root at ${DATA_DIR}"
mkdir -p "${DATA_DIR}"

DIRECTORIES=(
  "cache"
  "rasters/indices/spi"
  "rasters/indices/vci"
  "rasters/indices/ndvi_anomaly"
  "rasters/ndvi/modis"
  "rasters/rainfall/chirps"
  "rasters/temperature/lst"
  "timeseries/aggregated"
  "timeseries/indices/ndvi"
  "timeseries/indices/spei"
  "timeseries/indices/spi"
  "timeseries/indices/vci"
  "timeseries/rainfall/chirps_daily"
  "timeseries/rainfall/station_daily"
  "timeseries/temperature/daily_tmax"
  "timeseries/temperature/daily_tmin"
  "vector/regions"
  "vector/stations"
)

for rel_path in "${DIRECTORIES[@]}"; do
  mkdir -p "${DATA_DIR}/${rel_path}"
done
log "Created ${#DIRECTORIES[@]} directory stubs"

CACHE_DB="${DATA_DIR}/cache/climate_portal.duckdb"
if [ ! -f "${CACHE_DB}" ]; then
  log "Creating empty DuckDB placeholder at ${CACHE_DB}"
  : > "${CACHE_DB}"
fi

if [ -d "${SEED_DIR}" ] && compgen -G "${SEED_DIR}/*.geojson" >/dev/null; then
  for seed_file in "${SEED_DIR}"/*.geojson; do
    destination="${DATA_DIR}/vector/regions/$(basename "${seed_file}")"
    if [ ! -f "${destination}" ]; then
      log "Copying $(basename "${seed_file}") into vector/regions"
      cp "${seed_file}" "${destination}"
    else
      log "Seed $(basename "${seed_file}") already present, skipping"
    fi
  done
else
  log "No seed geojson files found in ${SEED_DIR}, skipping copy step"
fi

log "Data directory ready."

