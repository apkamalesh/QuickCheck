@echo off
start "QuickCheck backend" /d "%~dp0backend" cmd /k "..\.venv\Scripts\python.exe -m uvicorn main:app"
start "QuickCheck frontend" /d "%~dp0frontend" cmd /k "npm run dev"