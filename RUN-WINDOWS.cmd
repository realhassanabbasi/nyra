@echo off
cd /d "%~dp0"
where docker >nul 2>&1 || (echo Install and open Docker Desktop first. & pause & exit /b 1)
if not exist .env powershell -NoProfile -Command "$bytes=New-Object byte[] 48; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes); Set-Content -Encoding ASCII .env ('JWT_SECRET='+[Convert]::ToBase64String($bytes))"
if not exist .env exit /b 1
docker compose up --build -d
if errorlevel 1 (echo Check Docker Desktop and the build output. & pause & exit /b 1)
echo Open http://localhost:3000 when ready.
start "" http://localhost:3000
pause
