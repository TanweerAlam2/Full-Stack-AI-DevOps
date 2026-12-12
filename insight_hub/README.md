# Insight Hub

A production-ready Python starter project for importing operational data, storing it in SQLite/PostgreSQL, exposing a FastAPI service, and generating summary reports.

## Features

- FastAPI REST API
- SQLAlchemy 2.x data layer
- SQLite by default; PostgreSQL-ready configuration
- CSV import pipeline with validation
- KPI summary endpoint
- CLI for database initialization and CSV imports
- Pytest test suite
- Docker and Docker Compose support
- Environment-based configuration
- Structured project layout suitable for extension

## Quick start

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate
# Linux/macOS: source .venv/bin/activate

pip install -e ".[dev]"
cp .env.example .env
python -m insight_hub.cli init-db
python -m insight_hub.cli import-csv data/sample_metrics.csv
uvicorn insight_hub.main:app --reload
```

Open `http://127.0.0.1:8000/docs`.

## API endpoints

- `GET /health`
- `GET /api/v1/metrics`
- `POST /api/v1/metrics`
- `GET /api/v1/summary`
- `POST /api/v1/imports/csv`

## Example

```bash
curl "http://127.0.0.1:8000/api/v1/summary?period=2026-12"
```

## Production notes

- Set `DATABASE_URL` to PostgreSQL in production.
- Put the API behind a reverse proxy and authentication layer.
- Add an application secret and audit logging before exposing externally.
- Run migrations with Alembic when the schema stabilises.
