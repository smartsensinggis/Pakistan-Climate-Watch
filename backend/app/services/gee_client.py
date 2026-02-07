"""Google Earth Engine client used for live district-level observations."""

from __future__ import annotations

# pyright: reportAttributeAccessIssue=false
# pylint: disable=import-error,broad-exception-caught

import logging
from datetime import datetime
from datetime import date, timedelta
from functools import lru_cache
from typing import Any, Dict, List, Optional, Tuple

import pandas as pd

from app.config import settings  # type: ignore[import-not-found]
from app.services import region_service  # type: ignore[import-not-found]

try:
    import ee  # type: ignore
except ImportError:  # pragma: no cover - handled by feature flag
    ee = None

logger = logging.getLogger(__name__)


class GEEUnavailable(RuntimeError):
    """Raised when Google Earth Engine cannot be initialized."""


VARIABLE_CONFIG: Dict[str, Dict[str, Any]] = {
    # ERA5-Land daily aggregates (Kelvin -> Celsius)
    "temp_mean": {
        "collection": "ECMWF/ERA5_LAND/DAILY_AGGR",
        "band": "temperature_2m",
        "scale": 11000,
        "lag_days": 5,
        "factor": 1.0,
        "offset": -273.15,
    },
    "temp_min": {
        "collection": "ECMWF/ERA5_LAND/DAILY_AGGR",
        "band": "temperature_2m_min",
        "scale": 11000,
        "lag_days": 5,
        "factor": 1.0,
        "offset": -273.15,
    },
    "temp_max": {
        "collection": "ECMWF/ERA5_LAND/DAILY_AGGR",
        "band": "temperature_2m_max",
        "scale": 11000,
        "lag_days": 5,
        "factor": 1.0,
        "offset": -273.15,
    },
    "precipitation": {
        "collection": "UCSB-CHG/CHIRPS/DAILY",
        "band": "precipitation",
        "scale": 5500,
        "lag_days": 2,
        "factor": 1.0,
        "offset": 0.0,
    },
    "ndvi": {
        "collection": "MODIS/061/MOD13Q1",
        "band": "NDVI",
        "scale": 250,
        "lag_days": 8,
        "factor": 0.0001,
        "offset": 0.0,
    },
    "vci": {
        "collection": "MODIS/061/MOD13Q1",
        "band": "NDVI",
        "scale": 250,
        "lag_days": 8,
        "factor": 0.0001,
        "offset": 0.0,
        "postprocess": "vci",
    },
}
class GEEClient:
    """Lightweight adapter for fetching live observations from Google Earth Engine."""

    def __init__(self) -> None:
        if not settings.gee_enabled:
            raise GEEUnavailable("GEE disabled via configuration.")
        if ee is None:
            raise GEEUnavailable(
                "earthengine-api is not installed. Install it to enable live data."
            )

        try:
            logger.info("Initializing Google Earth Engine client")
            logger.info("GEE project id: %s", settings.gee_project_id)
            # Settings validation enforces a project id when enabled; keep a guard anyway.
            if not settings.gee_project_id:
                raise GEEUnavailable(
                    "GEE is enabled but GEE_PROJECT_ID is missing from configuration."
                )
            ee.Initialize(project=settings.gee_project_id)
            logger.info("Earth Engine initialized successfully")

            # Optional smoke test (runs only when DEBUG is enabled).
            if logger.isEnabledFor(logging.DEBUG):  # pragma: no cover
                test_point = ee.Geometry.Point([73.0, 33.0])  # type: ignore[attr-defined]
                test_image = (
                    ee.ImageCollection("ECMWF/ERA5_LAND/DAILY_AGGR")  # type: ignore[attr-defined]
                    .sort("system:time_start", False)
                    .first()
                )
                sample = test_image.sample(test_point, 11000).first()
                test_value = sample.getInfo() if sample else None
                logger.debug("GEE smoke test sample: %s", test_value)
        except Exception as exc:  # pragma: no cover - connectivity/auth issues  # noqa: BLE001
            logger.exception("Failed to initialize Earth Engine: %s", exc)
            raise GEEUnavailable(f"Failed to initialize Earth Engine: {exc}") from exc

        self.ee: Any = ee
        self._district_collection: Optional[Any] = None
        self._district_geometries: Dict[str, Dict[str, Any]] = {}
        self._snapshot_cache: Dict[Tuple[str, Optional[str]], Tuple[datetime, pd.DataFrame]] = {}
        logger.info("GEEClient ready")

    def supports(self, variable_id: str) -> bool:
        return variable_id in VARIABLE_CONFIG

    def get_snapshot_map(
        self, variable_id: str, target_date: Optional[date] = None
    ) -> pd.DataFrame:
        logger.debug("GEEClient.get_snapshot_map variable_id=%s target_date=%s", variable_id, target_date)
        cache_key = (variable_id, target_date.isoformat() if target_date else None)
        cached = self._snapshot_cache.get(cache_key)
        if cached:
            cached_at, cached_df = cached
            # Never serve cached empty results; empty can be transient (auth/quota) or
            # caused by earlier parsing/logic bugs.
            if cached_df.empty:
                self._snapshot_cache.pop(cache_key, None)
            else:
                ttl_seconds = max(0, int(getattr(settings, "cache_ttl", 0) or 0))
                if ttl_seconds and (datetime.utcnow() - cached_at).total_seconds() < ttl_seconds:
                    logger.debug("Serving snapshot map from cache for %s", cache_key)
                    return cached_df.copy()

        config = self._require_config(variable_id)
        try:
            image, resolved_date = self._resolve_image(config, target_date)
        except Exception as exc:  # pragma: no cover  # noqa: BLE001
            logger.exception("GEE image resolution failed for %s: %s", variable_id, exc)
            return pd.DataFrame(columns=["district_id", "date", "value"])
        try:
            feature_collection = self._district_feature_collection()
        except Exception as exc:  # pragma: no cover  # noqa: BLE001
            logger.exception("Failed to build district feature collection: %s", exc)
            return pd.DataFrame(columns=["district_id", "date", "value"])

        try:
            # Prefer a single server-side reduction over looping reduceRegion per feature.
            # reduceRegions returns a FeatureCollection with reducer outputs stored as properties.
            reducer_mean = getattr(self.ee.Reducer, "mean")()  # type: ignore[attr-defined]
            reduced = image.select(config["band"]).reduceRegions(
                collection=feature_collection,
                reducer=reducer_mean,
                scale=config["scale"],
            )
            result = reduced.getInfo()
        except Exception as exc:  # pragma: no cover  # noqa: BLE001
            logger.exception("FeatureCollection.reduceRegions() failed for %s: %s", variable_id, exc)
            return pd.DataFrame(columns=["district_id", "date", "value"])
        try:
            records = self._reduced_features_to_records(result, config, resolved_date)
        except Exception as exc:  # pragma: no cover  # noqa: BLE001
            logger.exception("Record conversion failed for %s: %s", variable_id, exc)
            return pd.DataFrame(columns=["district_id", "date", "value"])
        df = pd.DataFrame(records, columns=["district_id", "date", "value"])
        if df.empty:
            logger.warning("GEE snapshot map returned empty DataFrame for %s", variable_id)
            return df
        df["date"] = pd.to_datetime(df["date"]).dt.date
        df["district_id"] = df["district_id"].astype(str)
        logger.debug("GEE snapshot map rows=%s variable_id=%s resolved_date=%s", len(df), variable_id, resolved_date)
        if not df.empty and int(getattr(settings, "cache_ttl", 0) or 0) > 0:
            self._snapshot_cache[cache_key] = (datetime.utcnow(), df.copy())
        return df

    def get_timeseries(
        self,
        district_id: str,
        variable_id: str,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
    ) -> pd.DataFrame:
        config = self._require_config(variable_id)
        geometry = self._district_geometry(district_id)
        if geometry is None:
            return pd.DataFrame(columns=["date", "value"])

        start, end = self._normalize_range(config, start_date, end_date)
        collection = (
            self.ee.ImageCollection(config["collection"])
            .select(config["band"])
            .filterDate(start.isoformat(), (end + timedelta(days=1)).isoformat())
            .filterBounds(self.ee.Geometry(geometry))
        )

        def mapper(image):  # type: ignore
            reducer_mean = getattr(self.ee.Reducer, "mean")()  # type: ignore[attr-defined]
            stats = image.reduceRegion(
                reducer=reducer_mean,
                geometry=self.ee.Geometry(geometry),
                scale=config["scale"],
                maxPixels=1e11,
                bestEffort=True,
            )
            return self.ee.Feature(
                None,
                {
                    "value": stats.get(config["band"]),
                    "date": image.date().format("YYYY-MM-dd"),
                },
            )

        try:
            info = collection.map(mapper).getInfo() or {}
        except Exception as exc:  # pragma: no cover  # noqa: BLE001
            logger.warning(
                "Failed to build time-series for %s/%s: %s", district_id, variable_id, exc
            )
            return pd.DataFrame(columns=["date", "value"])
        rows = self._timeseries_to_rows(info, config)
        df = pd.DataFrame(rows, columns=["date", "value"])
        if df.empty:
            return df
        df["date"] = pd.to_datetime(df["date"])
        return df

    def get_latest_value(
        self, district_id: str, variable_id: str, target_date: Optional[date] = None
    ) -> Optional[Dict[str, Any]]:
        history = self.get_timeseries(
            district_id,
            variable_id,
            start_date=(target_date or date.today()) - timedelta(days=7),
            end_date=target_date,
        )
        if history.empty:
            return None
        latest = history.sort_values("date").iloc[-1]
        return {"date": latest["date"].date(), "value": float(latest["value"])}

    def _require_config(self, variable_id: str) -> Dict[str, Any]:
        config = VARIABLE_CONFIG.get(variable_id)
        if config is None:
            raise ValueError(f"Variable '{variable_id}' is not supported for live data.")
        return config

    def _district_feature_collection(self):
        if self._district_collection is not None:
            return self._district_collection

        features = region_service.list_district_features()
        if not features:
            logger.error("No district features available to build a GEE FeatureCollection")
            raise ValueError("No district features available")
        gee_features = []
        geometries: Dict[str, Dict[str, Any]] = {}
        for feature in features:
            geometry = feature.get("geometry")
            props = feature.get("properties", {})
            district_id = str(props.get("district_id"))
            if not geometry or not district_id:
                continue
            geometries[district_id] = geometry
            try:
                gee_geometry = self.ee.Geometry(geometry)
            except Exception as exc:  # pragma: no cover - bad geometry  # noqa: BLE001
                logger.warning("Invalid geometry for district %s: %s", district_id, exc)
                continue
            gee_features.append(self.ee.Feature(gee_geometry, props))

        self._district_geometries = geometries
        self._district_collection = self.ee.FeatureCollection(gee_features)
        logger.info("Built district FeatureCollection features=%s", len(gee_features))
        return self._district_collection

    def _district_geometry(self, district_id: str) -> Optional[Dict[str, Any]]:
        if not self._district_geometries:
            self._district_feature_collection()
        return self._district_geometries.get(str(district_id))

    def _resolve_image(
        self, config: Dict[str, Any], target_date: Optional[date]
    ) -> tuple[Any, date]:
        safe_date = target_date or (date.today() - timedelta(days=config.get("lag_days", 3)))
        safe_date = min(safe_date, date.today() - timedelta(days=config.get("lag_days", 0)))

        base_collection = self.ee.ImageCollection(config["collection"]).select(
            config["band"]
        )
        lookback = max(3, config.get("lag_days", 3))
        search_date = safe_date
        image = None

        for _ in range(6):
            subset = (
                base_collection.filterDate(
                    (search_date - timedelta(days=2 * lookback)).isoformat(),
                    (search_date + timedelta(days=1)).isoformat(),
                ).sort("system:time_start", False)
            )
            count = subset.size().getInfo()
            if count:
                image = subset.first()
                break
            search_date -= timedelta(days=lookback)

        if image is None:
            fallback = base_collection.sort("system:time_start", False).first()
            if fallback is None:
                raise RuntimeError(
                    f"No imagery found for {config['collection']}:{config['band']}"
                )
            image = fallback
        date_str = (
            self.ee.Date(image.get("system:time_start"))
            .format("YYYY-MM-dd")
            .getInfo()
        )
        return image, date.fromisoformat(date_str)

    def _normalize_range(
        self,
        config: Dict[str, Any],
        start_date: Optional[date],
        end_date: Optional[date],
    ) -> tuple[date, date]:
        end = end_date or (date.today() - timedelta(days=config.get("lag_days", 3)))
        start = start_date or (end - timedelta(days=30))
        if start > end:
            start = end - timedelta(days=7)
        return start, end

    def _features_to_records(
        self, info: Dict[str, Any], config: Dict[str, Any]
    ) -> List[List[Any]]:
        features = info.get("features", [])
        rows: List[List[Any]] = []
        for feature in features:
            props = feature.get("properties", {})
            raw_value = props.get("value")
            district_id = props.get("district_id")
            sample_date = props.get("sample_date")
            value = self._apply_transforms(raw_value, config)
            if district_id is None or value is None or sample_date is None:
                continue
            rows.append([str(district_id), sample_date, value])
        return rows

    def _reduced_features_to_records(
        self, info: Dict[str, Any], config: Dict[str, Any], resolved_date: date
    ) -> List[List[Any]]:
        """Convert reduceRegions FeatureCollection info into district/date/value records."""
        features = info.get("features", [])
        rows: List[List[Any]] = []
        band = config["band"]
        candidate_keys = (band, "mean", f"{band}_mean")
        date_str = resolved_date.isoformat()
        for feature in features:
            props = feature.get("properties", {})
            raw_value = None
            for key in candidate_keys:
                if key in props:
                    raw_value = props.get(key)
                    break
            district_id = props.get("district_id")
            value = self._apply_transforms(raw_value, config)
            if district_id is None or value is None:
                continue
            rows.append([str(district_id), date_str, value])
        return rows

    def _timeseries_to_rows(
        self, info: Dict[str, Any], config: Dict[str, Any]
    ) -> List[List[Any]]:
        features = info.get("features", [])
        rows: List[List[Any]] = []
        for feature in features:
            props = feature.get("properties", {})
            raw_value = props.get("value")
            value = self._apply_transforms(raw_value, config)
            if value is None or props.get("date") is None:
                continue
            rows.append([props["date"], value])
        return rows

    def _apply_transforms(
        self, raw_value: Any, config: Dict[str, Any]
    ) -> Optional[float]:
        if raw_value is None:
            return None
        try:
            value = float(raw_value)
        except (TypeError, ValueError):
            return None
        value *= config.get("factor", 1.0)
        value += config.get("offset", 0.0)
        if config.get("postprocess") == "vci":
            value = self._ndvi_to_vci(value)
        return value

    @staticmethod
    def _ndvi_to_vci(ndvi_value: float) -> float:
        # Rescale NDVI (-0.2 .. 0.9) to 0-100 range as a proxy VCI.
        normalized = (ndvi_value - (-0.2)) / 1.1
        clamped = max(0.0, min(1.0, normalized))
        return round(clamped * 100.0, 2)


@lru_cache(maxsize=1)
def _get_gee_client_cached() -> GEEClient:
    """Return a cached GEE client instance (successful init only)."""
    return GEEClient()


def get_gee_client() -> Optional[GEEClient]:
    """Return a GEE client when enabled; do not cache failures."""
    if not settings.gee_enabled:
        return None
    try:
        return _get_gee_client_cached()
    except GEEUnavailable as exc:
        logger.warning("GEE unavailable: %s", exc)
        _get_gee_client_cached.cache_clear()
        return None
