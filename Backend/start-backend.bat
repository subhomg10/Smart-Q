@echo off
setlocal
cd /d "%~dp0"

echo.
echo  SMART-Q Backend - FastAPI
 echo ==========================
 echo.

where py >nul 2>nul
if errorlevel 1 (
  where python >nul 2>nul
  if errorlevel 1 (
    echo Python was not found. Install Python 3.11 or later first.
    pause
    exit /b 1
  )
  set PYTHON=python
) else (
  set PYTHON=py
)

if not exist ".venv\Scripts\python.exe" (
  echo Creating the backend virtual environment...
  %PYTHON% -m venv .venv
  if errorlevel 1 goto :failed
)

call ".venv\Scripts\activate.bat"
if not exist ".env" (
  copy ".env.example" ".env" >nul
  echo Created .env from .env.example. Review the operator credentials before presenting.
)

echo Installing or checking backend requirements...
python -m pip install -r requirements.txt
if errorlevel 1 goto :failed

if not exist "vapid_private.pem" (
  echo.
  echo [SMART-Q][PUSH] Creating this installation's private Web Push key...
  python scripts\generate_vapid_keys.py
  if errorlevel 1 goto :failed
)

echo.
echo Starting SMART-Q API at http://127.0.0.1:8000
python -m uvicorn main:app --reload --host 127.0.0.1 --port 8000
pause
exit /b 0

:failed
echo Backend startup failed. Read the error above and check Python/pip.
pause
exit /b 1
