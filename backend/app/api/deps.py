"""Shared FastAPI dependencies."""

from __future__ import annotations

from app.data.duckdb_client import db_client


def get_db_client():
    """Return the singleton DuckDB client."""
    return db_client

