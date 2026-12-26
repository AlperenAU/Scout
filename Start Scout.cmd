@echo off
setlocal
cd /d "%~dp0"
title Scout - local job search
set "MSYS_PY=C:\msys64\ucrt64\bin\python.exe"
if exist "%MSYS_PY%" (
  "%MSYS_PY%" -I -S -c "import sys; sys.exit(sys.version_info < (3,10))" 2>nul
  if not errorlevel 1 goto msys
)
py -3 -I -S -c "import sys; sys.exit(sys.version_info < (3,10))" 2>nul
if not errorlevel 1 goto launcher
python -I -S -c "import sys; sys.exit(sys.version_info < (3,10))" 2>nul
if errorlevel 1 (
  echo Install Python 3.10 or newer and add it to PATH.
  pause
  exit /b 1
)
python -B scout.py
goto done
:launcher
py -3 -B scout.py
goto done
:msys
"%MSYS_PY%" -B scout.py
:done
if errorlevel 1 pause
