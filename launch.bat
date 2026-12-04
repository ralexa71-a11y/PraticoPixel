@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo Configura prima l'ambiente Python come indicato nel README.
    pause
    exit /b 1
)
".venv\Scripts\python.exe" studio.py
if errorlevel 1 pause
