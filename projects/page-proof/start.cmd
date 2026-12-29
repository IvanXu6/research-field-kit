@echo off
setlocal
cd /d "%~dp0"
chcp 65001 >nul
if not exist ".venv\Scripts\python.exe" (
echo 请先运行 python install.py text，或直接双击 manual.html 手动摘录。
pause
exit /b 2
)
".venv\Scripts\python.exe" -I -B -X utf8 run.py serve
if errorlevel 1 pause
endlocal
