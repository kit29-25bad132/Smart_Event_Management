$ErrorActionPreference = 'Stop'

docker compose ps
docker compose exec -T smart-event-postgres-dev pg_isready -U smart_event -d smart_event_management
try { Invoke-RestMethod 'http://127.0.0.1:11434/api/tags' -TimeoutSec 10 | Out-Null; Write-Host 'Ollama: reachable' }
catch { Write-Error 'Ollama is not reachable at http://127.0.0.1:11434' }
try { Invoke-RestMethod 'http://127.0.0.1:8001/api/health' -TimeoutSec 10 | Format-Table }
catch { Write-Host 'Backend: not running at http://127.0.0.1:8001' }
try { Invoke-WebRequest 'http://127.0.0.1:3001' -UseBasicParsing -TimeoutSec 10 | Select-Object StatusCode }
catch { Write-Host 'Frontend: not running at http://127.0.0.1:3001' }
