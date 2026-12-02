@echo off
setlocal
cd /d "%~dp0"

echo.
echo  SMART-Q - SMC Citizen Portal
echo  ============================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [SMART-Q][STARTUP] Node.js was not found. Install Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)

if not exist ".env.local" (
  copy ".env.example" ".env.local" >nul
  echo [SMART-Q][CONFIG] Created .env.local with API mode enabled.
)

if not exist "node_modules" (
  echo [SMART-Q][DEPENDENCIES] Installing frontend packages for the first run...
  call npm install
  if errorlevel 1 (
    echo [SMART-Q][ERROR] npm install failed. Check internet access and package registry access.
    pause
    exit /b 1
  )
)

echo [SMART-Q][STARTUP] Frontend will use the FastAPI backend through the Vite proxy.
echo [SMART-Q][STARTUP] Vite request logs will appear in this terminal.
echo.
call npm run dev
pause
