@echo off
REM Video Analyser.
REM   Drag one or more videos onto this file: each is copied into video-analyser\input,
REM   analysed, and its results folder opens.
REM   Double-click it: every video in video-analyser\input that has no results yet is analysed.
setlocal
set "VA=%~dp0video-analyser"
set "DONE=0"
REM Every start is written down, so a window that closes by itself leaves a trace.
>>"%VA%\launcher.log" echo(%date% %time% started with: [%*]

if "%~1"=="" goto everything

:dropped
if "%~1"=="" goto finished
call :one "%~1"
shift
goto dropped

:everything
echo Looking for new videos in video-analyser\input ...
for %%F in ("%VA%\input\*.mp4" "%VA%\input\*.mov" "%VA%\input\*.webm" "%VA%\input\*.mkv" "%VA%\input\*.m4v") do (
  if not exist "%VA%\output\%%~nF\report.md" call :one "%%~fF"
)
if "%DONE%"=="0" (
  echo.
  echo No new videos. Put a video in the input folder, or drag one onto "Analyse Video.bat".
  if not defined VA_NO_OPEN start "" "%VA%\input"
)
goto finished

:one
if not exist "%VA%\input\%~nx1" copy "%~1" "%VA%\input\%~nx1" >nul
pushd "%VA%"
node analyse.mjs "input\%~nx1"
popd
set "DONE=1"
if not defined VA_NO_OPEN if exist "%VA%\output\%~n1" start "" "%VA%\output\%~n1"
goto :eof

:finished
echo.
pause
