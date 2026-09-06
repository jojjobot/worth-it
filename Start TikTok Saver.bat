@echo off
REM Starts TikTok Saver and opens it in your browser.
REM Leave the black window open while you use it; close it to stop.
cd /d "%~dp0tiktok-saver"
start "" cmd /k node start.mjs
exit
