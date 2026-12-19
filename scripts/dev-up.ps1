param(
  [switch]$Migrate
)

$ErrorActionPreference = 'Stop'

foreach ($tool in @('docker', 'uv')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Required tool '$tool' was not found on PATH." }
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not available.' }

docker compose up -d smart-event-postgres-dev smart-event-postgres-test
docker compose ps

if ($Migrate) {
  Push-Location (Join-Path $PSScriptRoot '..\backend')
  try { uv run python -m alembic upgrade head }
  finally { Pop-Location }
}

if (Get-NetTCPConnection -LocalPort 8001 -State Listen -ErrorAction SilentlyContinue) {
  Write-Warning 'Port 8001 is already occupied; verify it is Smart Event Management before starting the backend.'
}
if (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue) {
  Write-Warning 'Port 3001 is already occupied; verify it is Smart Event Management before starting the frontend.'
}

Write-Host 'Start the backend in backend with: uv run uvicorn app.main:app --reload --port 8001'
Write-Host 'Start the frontend in frontend with: npm run dev -- --port 3001'
