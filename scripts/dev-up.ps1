param(
  [switch]$Migrate,
  [switch]$StartApplications
)

$ErrorActionPreference = 'Stop'

foreach ($tool in @('docker', 'uv')) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) { throw "Required tool '$tool' was not found on PATH." }
}
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not available.' }

docker compose up -d smart-event-postgres-dev smart-event-postgres-test
docker compose ps

$deadline = (Get-Date).AddSeconds(60)
do {
  $state = docker inspect --format '{{.State.Health.Status}}' smart_event_management_integration-smart-event-postgres-dev-1 2>$null
  if ($state -eq 'healthy') { break }
  Start-Sleep -Seconds 2
} while ((Get-Date) -lt $deadline)
if ($state -ne 'healthy') { throw 'Project PostgreSQL did not become healthy within 60 seconds.' }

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

if ($StartApplications) {
  $apiContainer = docker ps -q --filter 'name=smart-event-phase6-api'
  if ($apiContainer) {
    $running = docker top smart-event-phase6-api -eo pid,args 2>$null | Select-String 'uvicorn app.main:app'
    if (-not $running) {
      docker exec -d -e BACKEND_CORS_ORIGINS='http://localhost:3001,http://127.0.0.1:3001' smart-event-phase6-api /tmp/phase6-venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8001 | Out-Null
    }
    Write-Host 'Backend: using smart-event-phase6-api on http://127.0.0.1:8001'
  } else {
    Write-Warning 'smart-event-phase6-api was not found; create the supported Linux API container before using -StartApplications.'
  }
  if (-not (Get-NetTCPConnection -LocalPort 3001 -State Listen -ErrorAction SilentlyContinue)) {
    Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm run dev -- --port 3001' -WorkingDirectory (Join-Path $PSScriptRoot '..\frontend') -WindowStyle Hidden
  }
} else {
  Write-Host "Backend command: docker exec -d -e BACKEND_CORS_ORIGINS='http://localhost:3001,http://127.0.0.1:3001' smart-event-phase6-api /tmp/phase6-venv/bin/python -m uvicorn app.main:app --host 0.0.0.0 --port 8001"
  Write-Host 'Frontend command: npm run dev -- --port 3001 (from frontend)'
  Write-Host 'Use -StartApplications to start the existing project API container and frontend idempotently.'
}
