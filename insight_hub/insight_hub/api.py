from datetime import date
from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import get_db
from .repositories import create_metric, list_metrics
from .schemas import MetricCreate, MetricRead, MetricSummary
from .services import get_summary

router = APIRouter()


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@router.get("/metrics", response_model=list[MetricRead])
def metrics(
    start_date: date | None = None,
    end_date: date | None = None,
    branch: str | None = None,
    vertical: str | None = None,
    limit: int = Query(default=100, ge=1, le=1000),
    db: Session = Depends(get_db),
) -> list[MetricRead]:
    return list_metrics(
        db,
        start_date=start_date,
        end_date=end_date,
        branch=branch,
        vertical=vertical,
        limit=limit,
    )


@router.post("/metrics", response_model=MetricRead, status_code=201)
def add_metric(payload: MetricCreate, db: Session = Depends(get_db)) -> MetricRead:
    try:
        return create_metric(db, payload)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=409, detail="Metric already exists for this dimension") from exc


@router.get("/summary", response_model=MetricSummary)
def summary(
    start_date: date | None = None,
    end_date: date | None = None,
    period: str = "all",
    db: Session = Depends(get_db),
) -> MetricSummary:
    return get_summary(db, start_date=start_date, end_date=end_date, period=period)
