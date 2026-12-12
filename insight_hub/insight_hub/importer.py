from pathlib import Path
import csv
from datetime import date
from decimal import Decimal
from sqlalchemy.orm import Session

from .models import Metric


REQUIRED_COLUMNS = {
    "metric_date", "branch", "vertical", "revenue", "expenses", "headcount"
}


def import_csv(db: Session, path: str | Path) -> tuple[int, list[str]]:
    path = Path(path)
    errors: list[str] = []
    imported = 0

    with path.open("r", encoding="utf-8-sig", newline="") as handle:
        reader = csv.DictReader(handle)
        columns = set(reader.fieldnames or [])
        missing = REQUIRED_COLUMNS - columns
        if missing:
            raise ValueError(f"Missing columns: {', '.join(sorted(missing))}")

        for line_number, row in enumerate(reader, start=2):
            try:
                metric = Metric(
                    metric_date=date.fromisoformat(row["metric_date"]),
                    branch=row["branch"].strip(),
                    vertical=row["vertical"].strip(),
                    revenue=Decimal(row["revenue"]),
                    expenses=Decimal(row["expenses"]),
                    headcount=int(row["headcount"]),
                    notes=(row.get("notes") or "").strip() or None,
                )
                if not metric.branch or not metric.vertical:
                    raise ValueError("branch and vertical cannot be empty")
                db.add(metric)
                imported += 1
            except Exception as exc:  # row-level validation should not abort all rows
                errors.append(f"line {line_number}: {exc}")

    db.commit()
    return imported, errors
