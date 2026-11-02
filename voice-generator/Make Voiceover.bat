@echo off
REM Make a voiceover. Double-click: Notepad opens - paste the title and script, save, close.
REM Or drag a .txt script file onto this file.
setlocal
cd /d "%~dp0"
set "PY=%~dp0.venv\Scripts\python.exe"
if not exist "%PY%" (
  echo The voice generator is not installed in this folder ^(.venv is missing^). Ask Claude to set it up again.
  pause
  exit /b 1
)
if not "%~1"=="" (
  set "SCRIPT=%~1"
  goto make
)
if not exist "scripts" mkdir "scripts"
set "SCRIPT=%~dp0scripts\new script.txt"
(
  echo TITLE: Write the video title here
  echo.
  echo Paste your script here, replacing this line. Use ... for a dramatic pause.
) > "%SCRIPT%"
echo Notepad is opening. Paste your title and script, SAVE, then CLOSE Notepad.
start /wait notepad "%SCRIPT%"
:make
echo.
"%PY%" voice.py make "%SCRIPT%"
if errorlevel 1 (
  echo.
  echo Something went wrong - nothing was saved.
  pause
  exit /b 1
)
echo.
start "" "%~dp0voiceovers"
pause
