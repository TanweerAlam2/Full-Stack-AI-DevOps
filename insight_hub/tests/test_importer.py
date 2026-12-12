from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from insight_hub.db import Base
from insight_hub.importer import import_csv

def test_import_sample_csv(tmp_path):
    engine = create_engine("sqlite://")
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine)

    path = tmp_path / "metrics.csv"
    path.write_text(
        "metric_date,branch,vertical,revenue,expenses,headcount\n"
        "2026-12-01,Mumbai,Digital,100,50,2\n",
        encoding="utf-8",
    )

    with Session() as db:
        imported, errors = import_csv(db, path)

    assert imported == 1
    assert errors == []
