"""Print the latest date and which years you have for flood extent and flood_water_frequency."""
from pathlib import Path
import pandas as pd

# Allow running from repo root or backend
base = Path("data/timeseries/flood")
if not base.exists():
    base = Path(__file__).resolve().parents[2] / "data" / "timeseries" / "flood"


def last_date_and_files(folder: Path):
    """Return (last_date, sorted list of .parquet filenames)."""
    if not folder.exists() or not folder.is_dir():
        return None, []
    files = sorted(folder.glob("*.parquet"))
    if not files:
        return None, []
    dates = []
    for f in files:
        try:
            df = pd.read_parquet(f, columns=["date"])
            if not df.empty:
                dates.append(pd.to_datetime(df["date"]).max())
        except Exception:
            pass
    last = max(dates).date() if dates else None
    names = [f.name for f in files]
    return last, names


extent_dir = base / "flood_extent"
freq_dir = base / "flood_water_frequency"

last_extent, extent_files = last_date_and_files(extent_dir)
last_freq, freq_files = last_date_and_files(freq_dir)

print("Flood extent:      last date =", last_extent or "no data", f"  ({len(extent_files)} files)")
if extent_files:
    print("  Years/files:", " ".join(extent_files))
print("Flood water freq:  last date =", last_freq or "no data", f"  ({len(freq_files)} files)")
if freq_files:
    print("  Years/files:", " ".join(freq_files))
if last_extent and last_freq:
    print("Overall last date:", max(last_extent, last_freq))
