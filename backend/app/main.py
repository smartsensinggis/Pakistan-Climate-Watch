"""Main FastAPI application entry point."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routers import climate, explore, health, landing, metadata, regions, overview
from app.config import settings
from app.data.duckdb_client import db_client


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Handle startup/shutdown events."""
    logger.info("=" * 60)
    logger.info("Starting Pakistan Climate Analytics API")
    logger.info("Version: %s", settings.api_version)
    logger.info("GEE Enabled: %s", settings.gee_enabled)
    logger.info("GEE Project ID: %s", settings.gee_project_id)
    logger.info("Data Directory: %s", settings.data_dir)
    logger.info("CORS Origins: %s", settings.cors_origins)
    logger.info("=" * 60)

    try:
        db_client.connect()
        logger.info("Database connected")
    except Exception:
        logger.exception("Failed to connect database")
        raise
    try:
        yield
    finally:
        logger.info("Shutting down API...")
        db_client.close()
        logger.info("Database closed")

app = FastAPI(
    title=settings.api_title,
    version=settings.api_version,
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router, prefix="/api/health", tags=["Health"])
app.include_router(landing.router, prefix="/api/landing", tags=["Landing"])
app.include_router(regions.router, prefix="/api/regions", tags=["Regions"])
app.include_router(explore.router, prefix="/api/explore", tags=["Explore"])
app.include_router(climate.router, prefix="/api/climate", tags=["Climate Analysis"])
app.include_router(metadata.router, prefix="/api/metadata", tags=["Metadata"])
app.include_router(overview.router, prefix="/api/overview", tags=["Overview"])


@app.get("/")
async def root():
    """Root endpoint with API information."""
    return {
        "message": "Pakistan Climate Analytics API",
        "version": settings.api_version,
        "docs": "/docs",
        "health": "/api/health",
    }