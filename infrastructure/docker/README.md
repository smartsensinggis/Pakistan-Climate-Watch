# Docker assets

This folder centralizes all Docker files so they are easy to find and maintain.

## Files
- `backend.Dockerfile` — backend API image
- `frontend.Dockerfile` — frontend web app image
- `pipeline.Dockerfile` — data pipeline image
- `titiler.Dockerfile` — tiler service image

## Notes
- `docker-compose.yml` lives at the repo root (currently a placeholder).
- The legacy duplicate at `backend/Dockerfile` was removed to avoid confusion.
