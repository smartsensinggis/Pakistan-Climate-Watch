from __future__ import annotations

from pathlib import Path
from typing import Optional

from ..config import settings


def build_parquet_path(relative_path: str) -> Path:
    """Return an absolute path to a parquet file relative to DATA_DIR."""
    return settings.data_dir / relative_path


def ensure_exists(path: Path) -> Path:
    """Ensure a parquet file exists, raising a clear error if it doesn't."""
    if not path.exists():
        raise FileNotFoundError(f"Parquet file not found: {path}")
    return path


def get_parquet_file(relative_path: str, optional: bool = False) -> Optional[Path]:
    """Return the parquet file path if present; optionally allow missing."""
    parquet_path = build_parquet_path(relative_path)
    if not parquet_path.exists() and optional:
        return None
    return ensure_exists(parquet_path)

