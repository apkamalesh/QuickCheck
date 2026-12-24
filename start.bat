@echo off
start "PolicyPilot backend" /d "%~dp0backend" cmd /k "..\.venv\Scripts\python.exe -m uvicorn main:app"
start "PolicyPilot frontend" /d "%~dp0frontend" cmd /k "npm run dev"