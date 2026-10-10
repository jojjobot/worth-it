@echo off
REM Makes today's video from scale-maker\today.txt (npm run today).
REM Starts the Scale Maker engine first if it is not running already.
cd /d "%~dp0scale-maker"
curl -s -m 2 http://127.0.0.1:5193/api/health >nul 2>&1
if errorlevel 1 (
  echo Starting the Scale Maker engine...
  start "Scale Maker engine - leave open" /min cmd /k node server/index.js
  for /l %%i in (1,1,30) do (
    timeout /t 1 /nobreak >nul
    curl -s -m 2 http://127.0.0.1:5193/api/health >nul 2>&1 && goto ready
  )
  echo The engine did not start. Double-click Start Scale Maker instead, then try again.
  pause
  exit /b 1
)
:ready
call npm run today
echo.
pause
