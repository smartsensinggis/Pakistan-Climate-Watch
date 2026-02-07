"""Schemas for region endpoints."""

from __future__ import annotations

from datetime import date as date_type
from typing import Any, Dict, List, Optional, Literal

from pydantic import BaseModel

from .common import DistrictBase, ProvinceBase  # pylint: disable=relative-beyond-top-level


class Province(ProvinceBase):
    pass


class ProvinceListResponse(BaseModel):
    count: int
    provinces: List[Province]


class ClimateSnapshot(BaseModel):
    variable_id: str
    date: Optional[date_type] = None
    value: Optional[float] = None


class District(DistrictBase):
    pass


class DistrictListResponse(BaseModel):
    count: int
    districts: List[District]


class DistrictDetail(District):
    latest_values: List[ClimateSnapshot]


class GeoFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    geometry: Dict[str, Any]
    properties: Dict[str, Any]


class FeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: List[GeoFeature]


class DistrictSnapshot(BaseModel):
    district_id: str
    date: Optional[date_type] = None
    value: Optional[float] = None


class DistrictSnapshotResponse(BaseModel):
    variable_id: str
    count: int
    snapshots: List[DistrictSnapshot]
    latest_date: Optional[date_type] = None
    requested_date: Optional[date_type] = None
    resolved_date: Optional[date_type] = None

