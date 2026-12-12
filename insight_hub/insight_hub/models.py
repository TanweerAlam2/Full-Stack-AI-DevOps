from datetime import date, datetime
from decimal import Decimal

from sqlalchemy import Date, DateTime, Numeric, String, UniqueConstraint, func
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base


class Metric(Base):
    __tablename__ = "metrics"
    __table_args__ = (
        UniqueConstraint("metric_date", "branch", "vertical", name="uq_metric_dimension"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    metric_date: Mapped[date] = mapped_column(Date, index=True)
    branch: Mapped[str] = mapped_column(String(120), index=True)
    vertical: Mapped[str] = mapped_column(String(120), index=True)
    revenue: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    expenses: Mapped[Decimal] = mapped_column(Numeric(14, 2), default=0)
    headcount: Mapped[int] = mapped_column(default=0)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
