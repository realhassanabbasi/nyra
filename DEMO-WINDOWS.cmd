@echo off
cd /d "%~dp0"
where py >nul 2>nul && (py -3 preview.py) || python preview.py
pause
