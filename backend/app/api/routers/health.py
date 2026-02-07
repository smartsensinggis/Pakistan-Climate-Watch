"""Health check router."""

from __future__ import annotations

from fastapi import APIRouter

from app.config import settings

router = APIRouter()


@router.get("/", summary="API health")
async def health_check():
    """Return API health metadata."""
    return {
        "status": "ok",
        "version": settings.api_version,
    }

