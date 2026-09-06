@echo off
REM Starts the Ranking Video Maker and opens it in your browser.
REM Leave the black window open while you work; close it to stop the app.
cd /d "%~dp0ranking-maker"
start "" cmd /k npm run dev
exit
