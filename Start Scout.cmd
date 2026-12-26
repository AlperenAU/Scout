@echo off
setlocal
cd /d "%~dp0"
title Scout - local job search
if exist "C:\msys64\ucrt64\bin\python.exe" (
  "C:\msys64\ucrt64\bin\python.exe" -B scout.py
) else if exist "%SystemRoot%\py.exe" (
  "%SystemRoot%\py.exe" -3 -B scout.py
) else (
  where.exe /Q "$PATH:py.exe"
  if errorlevel 1 (
    python -B scout.py
  ) else (
    py -3 -B scout.py
  )
)
if errorlevel 1 pause
