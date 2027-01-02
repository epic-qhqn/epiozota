# Starts Epiozota locally (Python parser on :8001 + Next.js web on :3000)
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$parserPython = Join-Path $root "services\parser\.venv\Scripts\python.exe"

if (-not (Test-Path $parserPython)) {
    Write-Host "Missing Python venv at: $parserPython" -ForegroundColor Red
    exit 1
}

Write-Host "Starting Python parser service on http://127.0.0.1:8001 ..." -ForegroundColor Cyan
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\services\parser'; & '.\.venv\Scripts\python.exe' -m uvicorn app.main:app --host 127.0.0.1 --port 8001 --reload"

Write-Host "Starting Next.js web app on http://localhost:3000 ..." -ForegroundColor Green
Start-Process powershell -ArgumentList "-NoExit", "-Command", "Set-Location '$root\apps\web'; npm run dev"
