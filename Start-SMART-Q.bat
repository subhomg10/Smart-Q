@echo off
setlocal
cd /d "%~dp0"

echo.
echo  ===============================================
echo        SMART-Q - Siliguri Municipal Corporation
echo  ===============================================
echo.

where python >nul 2>nul
if errorlevel 1 (
  where py >nul 2>nul
  if errorlevel 1 (
    echo [SMART-Q][ERROR] Python was not found. Install Python 3.11 or later.
    pause
    exit /b 1
  )
)
where node >nul 2>nul
if errorlevel 1 (
  echo [SMART-Q][ERROR] Node.js was not found. Install Node.js 20 or later.
  pause
  exit /b 1
)

echo [SMART-Q][STARTUP] Opening backend and frontend terminals...
start "SMART-Q Backend" cmd /k "cd /d ""%~dp0Backend"" && call start-backend.bat"
timeout /t 2 /nobreak >nul
start "SMART-Q Frontend" cmd /k "cd /d ""%~dp0Frontend\Codes"" && call Start-Smart-Q.bat"
echo [SMART-Q][STARTUP] Both terminals have been opened.
echo [SMART-Q][STARTUP] Wait for Vite to print its local URL, then open it in a browser.
echo.
pause
