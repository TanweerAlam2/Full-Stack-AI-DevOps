from datetime import date
from sqlalchemy import select
from sqlalchemy.orm import Session

from .models import Metric
from .schemas import MetricCreate


def list_metrics(
    db: Session,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    branch: str | None = None,
    vertical: str | None = None,
    limit: int = 100,
) -> list[Metric]:
    stmt = select(Metric).order_by(Metric.metric_date.desc(), Metric.id.desc()).limit(limit)
    if start_date:
        stmt = stmt.where(Metric.metric_date >= start_date)
    if end_date:
        stmt = stmt.where(Metric.metric_date <= end_date)
    if branch:
        stmt = stmt.where(Metric.branch == branch)
    if vertical:
        stmt = stmt.where(Metric.vertical == vertical)
    return list(db.scalars(stmt).all())


def create_metric(db: Session, payload: MetricCreate) -> Metric:
    metric = Metric(**payload.model_dump())
    db.add(metric)
    db.commit()
    db.refresh(metric)
    return metric
