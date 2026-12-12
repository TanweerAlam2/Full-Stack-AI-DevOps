
# Python base image
FROM python:3.12-slim

# Prevent Python from writing bytecode
ENV PYTHONDONTWRITEBYTECODE=1

# Show Python logs immediately
ENV PYTHONUNBUFFERED=1

# Application directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    gcc \
    && rm -rf /var/lib/apt/lists/*

# Copy project configuration
COPY pyproject.toml README.md ./

# Copy application source
COPY insight_hub ./insight_hub

# Copy application data
COPY data ./data

# Install Python dependencies and application
RUN pip install --no-cache-dir .

# Application port
EXPOSE 8000

# Health check
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD python -c "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/health').read()" || exit 1

# Start FastAPI application
CMD ["uvicorn", "insight_hub.main:app", "--host", "0.0.0.0", "--port", "8000"]
