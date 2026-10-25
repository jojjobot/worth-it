@echo off
cd /d "%~dp0"
title Trading bot
if not exist ".venv\Scripts\python.exe" (
    echo First run: setting things up, this takes a minute...
    python -m venv .venv
    ".venv\Scripts\python.exe" -m pip install --quiet yfinance pandas matplotlib streamlit plotly alpaca-py python-dotenv
)
".venv\Scripts\python.exe" trader.py %*
echo.
pause
