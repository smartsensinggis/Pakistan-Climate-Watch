#!/usr/bin/env python
"""
Phase 1 dual-ID migration: map local district boundaries to the *legacy* district IDs
used by the existing time-series Parquet files (e.g. 40308 for Nasirabad).

Important discovery:
- Your existing Parquet files (e.g. `data/timeseries/temperature/district_daily.parquet`)
  use district_id values like 40308/23640/etc.
- GAUL 2024 L2 (`gaul2_code` like 130096/...) does NOT match those legacy IDs.

So in Phase 1, `data_id` must match the Parquet district_id values to keep existing data
working, while `district_id` remains the local slug ID for UI/maps.

What this script does:
- Reads your local districts (GeoJSON) with local IDs (e.g. pk-balochistan-nasirabad)
- Reads the legacy ID lookup from an existing Parquet (temperature district_daily.parquet)
- Matches local -> legacy by normalized province + district names (with basic fuzzy fallback)
- Writes an enriched GeoJSON + Parquet that includes:
  - data_id (legacy numeric code as string; matches Parquet district_id)
  - data_name (legacy district_name from Parquet, if matched)
  - data_province_id / data_province_name (legacy province fields, if matched)
"""

from __future__ import annotations

import argparse
from pathlib import Path
from difflib import SequenceMatcher
from typing import Any, Dict, Optional

import geopandas as gpd
import pandas as pd


def _project_for_area(gdf: gpd.GeoDataFrame) -> gpd.GeoDataFrame:
    """Project to a metric CRS for overlap-area comparisons."""
    # EPSG:3857 is good enough for relative overlap ranking (not used for final geometry).
    if gdf.crs is None:
        gdf = gdf.set_crs("EPSG:4326")
    return gdf.to_crs("EPSG:3857")


def map_districts_to_gaul(
    local_geojson: Path,
    legacy_parquet: Path,
    out_geojson: Path,
    out_parquet: Path,
) -> None:
    if not local_geojson.exists():
        raise SystemExit(f"Local districts GeoJSON not found: {local_geojson}")
    if not legacy_parquet.exists():
        raise SystemExit(f"Legacy district parquet not found: {legacy_parquet}")

    local = gpd.read_file(local_geojson)

    required_local = {"district_id", "district_name", "province_id", "province_name", "geometry"}
    missing_local = required_local.difference(set(local.columns))
    if missing_local:
        raise SystemExit(
            f"Local districts missing required columns: {sorted(missing_local)}"
        )

    legacy: pd.DataFrame = pd.read_parquet(
        legacy_parquet,
        columns=["district_id", "district_name", "province_id", "province_name"],
    ).drop_duplicates(subset=["district_id"])
    if legacy.empty:
        raise SystemExit(f"Legacy parquet contained 0 districts: {legacy_parquet}")

    def to_int_str(value: Any) -> Optional[str]:
        if value is None or pd.isna(value):
            return None
        try:
            return str(int(value))
        except (TypeError, ValueError):
            return str(value)

    def norm(text: object) -> str:
        if text is None:
            return ""
        s = str(text).lower().strip()
        s = s.replace("&", " and ")
        for token in [" district", " dist", " tehsil", " agency"]:
            s = s.replace(token, "")
        for ch in [".", ",", "-", "_", "’", "'", "(", ")", "/"]:
            s = s.replace(ch, " ")
        s = " ".join(s.split())
        return s

    # Province aliasing between local boundaries and legacy parquet.
    # (Legacy uses "North-West Frontier" for KP.)
    def norm_province(text: object) -> str:
        s = norm(text)
        if s in ("khyber pakhtunkhwa", "kp"):
            return "north west frontier"
        if s in ("islamabad capital territory", "islamabad"):
            return "islamabad"
        return s

    # Pyright can struggle with pandas typing here; keep things explicit.
    legacy["province_norm"] = legacy["province_name"].apply(norm_province)  # type: ignore[reportGeneralTypeIssues]
    legacy["district_norm"] = legacy["district_name"].apply(norm)  # type: ignore[reportGeneralTypeIssues]

    # Force a plain pandas DataFrame here; avoid strict annotation because
    # type-checkers sometimes infer a Series union when indexing GeoDataFrames.
    local_match = pd.DataFrame(local)[
        ["district_id", "district_name", "province_name"]
    ].copy()
    local_match["province_norm"] = local_match["province_name"].apply(norm_province)  # type: ignore[reportGeneralTypeIssues]
    local_match["district_norm"] = local_match["district_name"].apply(norm)  # type: ignore[reportGeneralTypeIssues]

    def best_match(row: pd.Series) -> Dict[str, Optional[Any]]:
        prov = str(row.get("province_norm", ""))
        name = str(row.get("district_norm", ""))
        candidates: pd.DataFrame = legacy.loc[legacy["province_norm"] == prov]
        if candidates.empty:
            return {"data_id": None, "data_name": None, "data_province_id": None, "data_province_name": None}
        # Prefer exact normalized match first
        exact: pd.DataFrame = candidates.loc[candidates["district_norm"] == name]
        if len(exact) == 1:
            c: pd.Series = exact.iloc[0]  # type: ignore[reportGeneralTypeIssues]
            return {
                "data_id": to_int_str(c.get("district_id")),
                "data_name": c["district_name"],
                "data_province_id": to_int_str(c.get("province_id")),
                "data_province_name": c["province_name"],
            }
        # Fuzzy fallback within province
        best_score = 0.0
        best_row: Optional[pd.Series] = None
        for _, cand in candidates.iterrows():
            cand_series: pd.Series = cand  # help pyright
            score = SequenceMatcher(None, name, str(cand_series.get("district_norm", ""))).ratio()
            if score > best_score:
                best_score = score
                best_row = cand_series
        if best_row is None or best_score < 0.86:
            return {"data_id": None, "data_name": None, "data_province_id": None, "data_province_name": None}
        return {
            "data_id": to_int_str(best_row.get("district_id")),
            "data_name": best_row["district_name"],
            "data_province_id": to_int_str(best_row.get("province_id")),
            "data_province_name": best_row["province_name"],
        }

    mapping_df: pd.DataFrame = local_match.apply(  # type: ignore[reportGeneralTypeIssues]
        best_match, axis=1, result_type="expand"
    )
    mapping_df["district_id"] = local_match["district_id"].astype(str)

    unmapped: pd.DataFrame = mapping_df[pd.isna(mapping_df["data_id"])]  # type: ignore[reportGeneralTypeIssues]
    if len(unmapped) > 0:
        print(f"[warn] Unmapped districts: {len(unmapped)}")
        preview: pd.DataFrame = unmapped[["district_id"]].head(25)  # type: ignore[reportGeneralTypeIssues]
        print(preview.to_string(index=False))

    enriched = local.merge(mapping_df, on="district_id", how="left")

    out_geojson.parent.mkdir(parents=True, exist_ok=True)
    out_parquet.parent.mkdir(parents=True, exist_ok=True)
    enriched.to_file(out_geojson, driver="GeoJSON")
    enriched.to_parquet(out_parquet)

    print(f"[ok] wrote {out_geojson}")
    print(f"[ok] wrote {out_parquet}")


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Map local districts to legacy Parquet district_id codes (Phase 1 dual-ID)."
    )
    parser.add_argument(
        "--local-geojson",
        default="data/vector/regions/pakistan-districts.geojson",
        help="Path to local districts GeoJSON (default: %(default)s)",
    )
    parser.add_argument(
        "--legacy-parquet",
        default="data/timeseries/temperature/district_daily.parquet",
        help="Parquet that contains legacy district_id + names (default: %(default)s)",
    )
    parser.add_argument(
        "--out-geojson",
        default="data/vector/regions/pakistan-districts.mapped.geojson",
        help="Output mapped GeoJSON (default: %(default)s)",
    )
    parser.add_argument(
        "--out-parquet",
        default="data/vector/regions/pakistan-districts.mapped.parquet",
        help="Output mapped Parquet (default: %(default)s)",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    map_districts_to_gaul(
        Path(args.local_geojson),
        Path(args.legacy_parquet),
        Path(args.out_geojson),
        Path(args.out_parquet),
    )


if __name__ == "__main__":
    main()
