from datetime import date
from decimal import Decimal
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import Metric
from .schemas import MetricSummary


def get_summary(
    db: Session,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    period: str = "all",
) -> MetricSummary:
    filters = []
    if start_date:
        filters.append(Metric.metric_date >= start_date)
    if end_date:
        filters.append(Metric.metric_date <= end_date)

    stmt = select(
        func.count(Metric.id),
        func.coalesce(func.sum(Metric.revenue), 0),
        func.coalesce(func.sum(Metric.expenses), 0),
        func.coalesce(func.sum(Metric.headcount), 0),
    )
    if filters:
        stmt = stmt.where(*filters)

    rows, revenue, expenses, headcount = db.execute(stmt).one()
    revenue = Decimal(revenue or 0)
    expenses = Decimal(expenses or 0)

    return MetricSummary(
        period=period,
        rows=int(rows or 0),
        revenue=revenue,
        expenses=expenses,
        profit=revenue - expenses,
        headcount=int(headcount or 0),
    )
