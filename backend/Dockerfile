FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    UV_PROJECT_ENVIRONMENT=/opt/venv

WORKDIR /app
COPY pyproject.toml uv.lock ./
COPY vendor ./vendor
RUN pip install --no-cache-dir uv \
    && uv sync --locked --no-dev \
    && addgroup --system app \
    && adduser --system --ingroup app app

COPY app ./app
COPY migrations ./migrations
COPY alembic.ini ./
RUN chown -R app:app /app

USER app
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD ["sh", "-c", "/opt/venv/bin/python -c \"import urllib.request; urllib.request.urlopen('http://127.0.0.1:${PORT:-8000}/api/ready', timeout=3)\""]
CMD ["sh", "-c", "exec /opt/venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --no-server-header"]
