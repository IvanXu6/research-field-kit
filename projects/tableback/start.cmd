@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Run py -3.12 install.py in this folder, or open example.html without setup.
  pause
  exit /b 2
)
".venv\Scripts\python.exe" -I -B -X utf8 run.py serve
if errorlevel 1 pause
