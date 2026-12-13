
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from insight_hub.db import Base, get_db
from insight_hub.main import app
from insight_hub import models  # Register Metric model before create_all

engine = create_engine(
    "sqlite://",
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)

TestingSession = sessionmaker(
    bind=engine,
    autoflush=False,
    autocommit=False,
    expire_on_commit=False,
)

Base.metadata.create_all(bind=engine)


def override_get_db():
    db = TestingSession()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db
client = TestClient(app)


def test_health():
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["status"] == "ok"


def test_create_and_list_metric():
    payload = {
        "metric_date": "2026-12-01",
        "branch": "Test",
        "vertical": "Digital",
        "revenue": 1000,
        "expenses": 400,
        "headcount": 5,
    }

    created = client.post("/api/v1/metrics", json=payload)
    assert created.status_code == 201

    listed = client.get("/api/v1/metrics")
    assert listed.status_code == 200
    assert any(row["branch"] == "Test" for row in listed.json())


def test_summary():
    response = client.get("/api/v1/summary?period=all")
    assert response.status_code == 200
    assert response.json()["profit"] == "600.00"
