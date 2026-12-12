from datetime import date, datetime
from decimal import Decimal

from pydantic import BaseModel, ConfigDict, Field


class MetricBase(BaseModel):
    metric_date: date
    branch: str = Field(min_length=1, max_length=120)
    vertical: str = Field(min_length=1, max_length=120)
    revenue: Decimal = Field(default=0, ge=0)
    expenses: Decimal = Field(default=0, ge=0)
    headcount: int = Field(default=0, ge=0)
    notes: str | None = Field(default=None, max_length=500)


class MetricCreate(MetricBase):
    pass


class MetricRead(MetricBase):
    id: int
    created_at: datetime | None = None
    model_config = ConfigDict(from_attributes=True)


class MetricSummary(BaseModel):
    period: str
    rows: int
    revenue: Decimal
    expenses: Decimal
    profit: Decimal
    headcount: int
