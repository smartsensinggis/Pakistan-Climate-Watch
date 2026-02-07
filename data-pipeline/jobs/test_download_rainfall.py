from datetime import date
from types import SimpleNamespace

import pandas as pd
import pytest

# Target module
import data_pipeline.jobs.download_rainfall as mod


class FakeEEFeature:
    def __init__(self, properties):
        self._properties = properties

    def getInfo(self):
        return {"properties": self._properties}

class FakeEECollection:
    def __init__(self, features):
        # features is list of dicts -> properties
        self._features = [FakeEEFeature(p) for p in features]

    # Methods used in the code under test
    def map(self, fn):
        # Applying map returns collection-like with transformed features
        transformed = []
        for f in self._features:
            fn(SimpleNamespace(get=lambda k, _p=f: _p.getInfo()["properties"].get(k)))
            transformed.append(f)
        return FakeEECollection([feat.getInfo()["properties"] for feat in transformed])

    def flatten(self):
        return self

    def getInfo(self):
        return {"features": [f.getInfo() for f in self._features]}


class FakeImage:
    def __init__(self, ts_ms):
        self._ts_ms = ts_ms

    def get(self, key):
        if key == "system:time_start":
            return self._ts_ms
        return None

    def date(self):
        return SimpleNamespace(format=lambda fmt: SimpleNamespace(getInfo=lambda: date.fromtimestamp(self._ts_ms / 1000).isoformat()))

class FakeImageCollection:
    def __init__(self, images):
        self._images = images

    def sort(self, _key, _descending):
        # Already sorted for simplicity
        return self

    def first(self):
        return self._images[-1]

    def filterDate(self, _start, _end):  # noqa: N802
        # Return a new collection; we don't simulate internal filtering as we will control downstream
        return self
    def map(self, _fn):
        # For map(lambda img: img.set("date", ...)) chain, we just return self
        return self

class FakeEE:
    class Reducer:
        @staticmethod
        def mean():
            return "mean"

    class Date:
        def __init__(self, ms):
            self._ms = ms

        def format(self, _fmt):
            return SimpleNamespace(getInfo=lambda: date.fromtimestamp(self._ms / 1000).isoformat())

@pytest.fixture(autouse=True)
def patch_ee(monkeypatch):
    # Patch the ee module used inside mod
    monkeypatch.setattr(mod, "ee", FakeEE)


def test_chunk_start_fromisoformat_and_chunking(monkeypatch, tmp_path):
    # Arrange: dates and chunking range (covers > 30 days to force 2 chunks)
    start = date(2024, 1, 1)
    end = date(2024, 2, 5)  # 36 days window

    # Patch resolve_window to return our controlled ISO dates
    monkeypatch.setattr(mod, "resolve_window", lambda: (start.isoformat(), end.isoformat()))

    # Patch initialize_gee to True
    monkeypatch.setattr(mod, "initialize_gee", lambda: True)

    # Build fake CHIRPS image collection used by resolve_window chain inside module
    # But download_rainfall uses get_chirps_daily() separately for filtering; we'll stub methods via monkeypatch
    fake_img_coll = FakeImageCollection([
        FakeImage(int(date(2024, 2, 5).strftime("%s")) * 1000),
    ])

    # Patch get_chirps_daily to return object with needed chain: filterDate().map() and later in while loop filterDate()
    def _get_chirps_daily():
        # Provide an object that supports sort, first, filterDate, map
        return fake_img_coll

    monkeypatch.setattr(mod, "get_chirps_daily", _get_chirps_daily)

    # Patch get_pakistan_districts to be a placeholder object
    districts_obj = object()
    monkeypatch.setattr(mod, "get_pakistan_districts", lambda: districts_obj)

    # Now simulate that reduce_per_district(...).flatten().getInfo()["features"] returns per-day features
    # We'll monkeypatch the map call on the chunk_collection to return a FakeEECollection of daily rows
    daily_props = []
    cur = start
    while cur <= end:
        daily_props.append({
            "date": cur.isoformat(),
            "precipitation": 1.23,
            "ADM2_CODE": 101,
            "ADM2_NAME": "District X",
            "ADM1_CODE": 10,
            "ADM1_NAME": "Province Y",
        })
        cur = cur + pd.Timedelta(days=1).to_pytimedelta()

    fake_features_collection = FakeEECollection(daily_props)

    # Monkeypatch the filterDate on fake_img_coll to return an object that has map(reduce_per_district).flatten()
    def _filterDate(_s, _e):  # noqa: N802
        class _Chunk:
            def map(self, _fn):
                return fake_features_collection
        return _Chunk()

    monkeypatch.setattr(fake_img_coll, "filterDate", _filterDate)

    # Redirect output parquet path to tmp dir by patching Path in module
    out_dir = tmp_path / "data" / "timeseries" / "rainfall"
    out_path = out_dir / "chirps_district_daily.parquet"
    
    # Act: run the function under test
    mod.download_rainfall()

    # Assert: parquet exists and contains rows for the full window
    df = pd.read_parquet(out_path)
    assert df.shape[0] == (end - start).days + 1  # one row per day
    assert df["date"].min() == start.isoformat()
    assert df["date"].max() == end.isoformat()

def test_invalid_iso_date_raises(monkeypatch):
    # If resolve_window returns invalid ISO start_date, fromisoformat should raise ValueError
    monkeypatch.setattr(mod, "initialize_gee", lambda: True)
    monkeypatch.setattr(mod, "resolve_window", lambda: ("2024/01/01", "2024-01-10"))
    # get_chirps_daily and get_pakistan_districts won't be reached if it fails early
    with pytest.raises(ValueError):
        mod.download_rainfall()
