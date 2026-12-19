$ErrorActionPreference = 'Stop'
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Required tool 'docker' was not found on PATH." }
docker compose stop smart-event-postgres-dev smart-event-postgres-test
if ($LASTEXITCODE -ne 0) { throw 'Project database shutdown failed.' }
Write-Host 'Project PostgreSQL containers stopped. Volumes and data were preserved.'
