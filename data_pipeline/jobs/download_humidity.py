"""Download ERA5 humidity data and save as Parquet.

Downloads daily dewpoint temperature from ERA5-Land and calculates
relative humidity using Magnus-Tetens formula.
"""

# pylint: disable=no-member

from __future__ import annotations

import argparse
from datetime import date, timedelta
from pathlib import Path
from typing import Optional

import ee  # type: ignore[attr-defined]  # pylint: disable=no-member
import pandas as pd

from data_pipeline.config.pipeline_settings import LOOKBACK_DAYS
from data_pipeline.gee.auth import get_pakistan_districts, initialize_gee
from data_pipeline.gee.humidity_collections import (
    calculate_relative_humidity,
    get_era5_daily,
    humidity_bands,
)

OUTPUT_DIR = Path("data/timeseries/humidity/district_daily")


def resolve_dates(start_date: Optional[str], end_date: Optional[str]) -> tuple[str, str]:
    """Determine the date window."""
    if end_date:
        end = date.fromisoformat(end_date)
    else:
        # ERA5-Land has 2-3 month lag
        end = date.today() - timedelta(days=90)

    if start_date:
        start = date.fromisoformat(start_date)
    else:
        start = end - timedelta(days=LOOKBACK_DAYS)

    return start.isoformat(), end.isoformat()


def _write_year_partition(df: pd.DataFrame, year: int) -> None:
    """Write dataframe to year-partitioned parquet file."""
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    target = OUTPUT_DIR / f"{year}.parquet"
    
    if target.exists():
        # Merge with existing data, keeping latest values
        existing = pd.read_parquet(target)
        df = pd.concat([existing, df], ignore_index=True)
        df.drop_duplicates(subset=["district_id", "date"], keep="last", inplace=True)
    
    df.to_parquet(target, compression="zstd", index=False)
    print(f"  Wrote {len(df)} records to {target.name}")


def download_humidity(
    start_date: Optional[str] = None,
    end_date: Optional[str] = None,
    chunk_days: int = 30,
) -> None:
    """Download daily humidity data for Pakistan districts.
    
    Args:
        start_date: Start date (YYYY-MM-DD), defaults to LOOKBACK_DAYS ago
        end_date: End date (YYYY-MM-DD), defaults to today - 90 days
        chunk_days: Days per chunk to avoid GEE timeout (default: 30)
    """
    
    initialize_gee()
    start_str, end_str = resolve_dates(start_date, end_date)
    print(f"Downloading humidity data: {start_str} to {end_str}")
    print(f"Processing in {chunk_days}-day chunks")

    districts = get_pakistan_districts()
    bands = humidity_bands()
    
    # Process in date chunks to avoid timeout
    start_dt = date.fromisoformat(start_str)
    end_dt = date.fromisoformat(end_str)
    
    current = start_dt
    all_records = []
    
    while current <= end_dt:
        chunk_end = min(current + timedelta(days=chunk_days - 1), end_dt)
        print(f"\nChunk: {current} to {chunk_end}")
        
        collection = get_era5_daily().filterDate(
            current.isoformat(),
            (chunk_end + timedelta(days=1)).isoformat()
        )
        
        for feat in districts.getInfo()["features"]:
            props = feat["properties"]
            # Handle both local regions (district_id) and GAUL (ADM2_CODE)
            district_id = props.get("district_id") or props.get("ADM2_CODE")
            district_name = props.get("district_name") or props.get("ADM2_NAME")
            geometry = feat["geometry"]
            
            if not district_id:
                continue
            
            print(f"  Processing {district_name} ({district_id})")
            
            # Extract time series for this district
            def extract_values(image):
                reduced = image.reduceRegion(
                    reducer=ee.Reducer.mean(),
                    geometry=geometry,
                    scale=11000,  # ERA5-Land native resolution ~11km
                    maxPixels=1e9,
                )
                
                dewpoint = reduced.get(bands["dewpoint_2m"])
                temp = reduced.get(bands["temp_2m"])
                
                return ee.Feature(None, {
                    "date": image.date().format("YYYY-MM-dd"),
                    "dewpoint_k": dewpoint,
                    "temp_k": temp,
                    "district_id": str(district_id),
                })
            
            time_series = collection.map(extract_values)
            
            try:
                features = time_series.getInfo()["features"]
            except ee.EEException as exc:
                print(f"    Warning: Failed to get data for {district_name}: {exc}")
                continue
            
            for feat_item in features:
                props = feat_item["properties"]
                dewpoint_k = props.get("dewpoint_k")
                temp_k = props.get("temp_k")
                
                if dewpoint_k is not None and temp_k is not None:
                    # Calculate relative humidity
                    rh = calculate_relative_humidity(dewpoint_k, temp_k)
                    
                    all_records.append({
                        "district_id": props["district_id"],
                        "date": props["date"],
                        "dewpoint_temp": round(dewpoint_k - 273.15, 2),  # Convert K to °C
                        "relative_humidity": round(rh, 2),  # Percentage
                    })
        
        current = chunk_end + timedelta(days=1)
    
    if not all_records:
        print("No data retrieved")
        return
    
    # Create DataFrame
    print(f"\nProcessing {len(all_records)} total records")
    df = pd.DataFrame(all_records)
    df["date"] = pd.to_datetime(df["date"])
    
    # Write partitioned by year
    for year, group in df.groupby(df["date"].dt.year):
        print(f"Year {year}:")
        _write_year_partition(group, int(year))
    
    print(f"\n✓ Complete: Downloaded {len(all_records)} records")
    print(f"  Date range: {df['date'].min().date()} to {df['date'].max().date()}")
    print(f"  RH range: {df['relative_humidity'].min():.1f}% to {df['relative_humidity'].max():.1f}%")
    print(f"  Dewpoint range: {df['dewpoint_temp'].min():.1f}°C to {df['dewpoint_temp'].max():.1f}°C")


def main():
    """CLI entry point."""
    parser = argparse.ArgumentParser(
        description="Download ERA5 humidity data for Pakistan districts"
    )
    parser.add_argument(
        "--start-date",
        help="Start date (YYYY-MM-DD), default: LOOKBACK_DAYS ago"
    )
    parser.add_argument(
        "--end-date",
        help="End date (YYYY-MM-DD), default: today - 90 days"
    )
    parser.add_argument(
        "--chunk-days",
        type=int,
        default=30,
        help="Days per chunk (default: 30)"
    )
    args = parser.parse_args()
    
    download_humidity(
        start_date=args.start_date,
        end_date=args.end_date,
        chunk_days=args.chunk_days,
    )


if __name__ == "__main__":
    main()
