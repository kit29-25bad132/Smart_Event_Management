param(
  [switch]$Migrate
)

$ErrorActionPreference = 'Stop'

docker compose up -d smart-event-postgres-dev smart-event-postgres-test
docker compose ps

if ($Migrate) {
  Push-Location (Join-Path $PSScriptRoot '..\backend')
  try { uv run python -m alembic upgrade head }
  finally { Pop-Location }
}

Write-Host 'Start the backend in backend with: uv run uvicorn app.main:app --reload --port 8001'
Write-Host 'Start the frontend in frontend with: npm run dev -- --port 3001'
