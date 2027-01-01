@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  py -3 -m venv .venv || goto fail
)
if not exist ".venv\local404-ready" (
  ".venv\Scripts\python.exe" -m pip install -e . || goto fail
  echo Tiny Dancer> ".venv\local404-ready"
)
".venv\Scripts\python.exe" -m local404 %*
if errorlevel 1 goto fail
exit /b 0
:fail
echo Tiny Dancer could not start. Check Python 3.11 to 3.14 and see the error above.
pause
exit /b 1
