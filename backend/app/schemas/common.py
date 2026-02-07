"""Shared Pydantic schemas."""

from __future__ import annotations

from typing import Optional

from pydantic import BaseModel


class APIResponse(BaseModel):
    """Standard API response envelope."""

    status: str = "success"
    message: Optional[str] = None


class RegionBase(BaseModel):
    """Base fields shared by region responses."""

    name: str
    code: str


class ProvinceBase(RegionBase):
    province_id: str


class DistrictBase(RegionBase):
    district_id: str
    province_name: str
    province_id: str

