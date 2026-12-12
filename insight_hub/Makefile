install:
	pip install -e ".[dev]"

run:
	uvicorn insight_hub.main:app --reload

test:
	pytest -q

lint:
	ruff check .

init-db:
	python -m insight_hub.cli init-db

import-sample:
	python -m insight_hub.cli import-csv data/sample_metrics.csv
