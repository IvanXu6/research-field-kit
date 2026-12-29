@echo off
setlocal
cd /d "%~dp0"
set PYTHONDONTWRITEBYTECODE=1
where py >nul 2>nul
if errorlevel 1 goto tryPython
py -3 -B start.py %*
if errorlevel 1 goto fail
exit /b 0
:tryPython
python -B start.py %*
if not errorlevel 1 exit /b 0
:fail
echo Please use Python 3.11+ and run start.py from the same folder.
pause
exit /b 1
