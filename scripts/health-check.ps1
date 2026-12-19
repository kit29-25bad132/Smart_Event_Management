$ErrorActionPreference = 'Stop'

if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { throw "Required tool 'docker' was not found on PATH." }
docker info *> $null
if ($LASTEXITCODE -ne 0) { throw 'Docker Desktop is not available.' }

docker compose ps
docker compose exec -T smart-event-postgres-dev pg_isready -U smart_event -d smart_event_management
try {
  $ollama = Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 10
  $names = @($ollama.models | ForEach-Object { $_.name })
  foreach ($model in @('nomic-embed-text:latest', 'qwen2.5:latest')) {
    if ($names -notcontains $model) { throw "Required Ollama model '$model' is missing." }
  }
  Write-Host 'Ollama: reachable; required models present'
}
catch { Write-Error 'Ollama is not reachable or required models are missing.' }
try { Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 10 | Format-Table }
catch { Write-Host 'Backend: not running at http://127.0.0.1:8001' }
try { Invoke-WebRequest 'http://127.0.0.1:3001' -UseBasicParsing -TimeoutSec 10 | Select-Object StatusCode }
catch { Write-Host 'Frontend: not running at http://127.0.0.1:3001' }
