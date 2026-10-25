@echo off
cd /d "%~dp0"
if not exist ".venv\Scripts\streamlit.exe" (
    echo First run: setting things up, this takes a minute...
    python -m venv .venv
    ".venv\Scripts\python.exe" -m pip install --quiet yfinance pandas matplotlib streamlit plotly alpaca-py python-dotenv
)
echo Starting the dashboard - it opens in your browser at http://localhost:5195
echo To STOP it: close this window (or press Ctrl+C in it).
echo.
".venv\Scripts\streamlit.exe" run dashboard.py
