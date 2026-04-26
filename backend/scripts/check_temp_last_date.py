"""Print the latest date in temperature district_daily parquet data."""
from pathlib import Path
import pandas as pd

# Allow running from repo root or backend
data_dir = Path("data/timeseries/temperature/district_daily")
if not data_dir.exists():
    data_dir = Path(__file__).resolve().parents[2] / "data" / "timeseries" / "temperature" / "district_daily"

files = sorted(data_dir.glob("*.parquet"))
if not files:
    print("No parquet files in", data_dir)
    raise SystemExit(1)

dates = []
for f in files:
    df = pd.read_parquet(f, columns=["date"])
    if not df.empty:
        dates.append(pd.to_datetime(df["date"]).max())

if not dates:
    print("No dates found in parquet files.")
    raise SystemExit(1)

last = max(dates)
print("Last temperature date:", last.strftime("%Y-%m-%d"))
print("Files:", len(files), "(", files[0].name, "...", files[-1].name, ")")
