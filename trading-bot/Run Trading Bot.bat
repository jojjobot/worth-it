@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
    echo First run: setting things up, this takes a minute...
    python -m venv .venv
    ".venv\Scripts\python.exe" -m pip install --quiet yfinance pandas matplotlib
)
".venv\Scripts\python.exe" bot.py
echo.
pause
