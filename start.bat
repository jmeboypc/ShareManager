@echo off
setlocal
cd /d "%~dp0"

if not exist "node_modules" (
  echo Installing dependencies...
  call npm install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

echo Starting ShareManager...
call npm start
if errorlevel 1 (
  echo ShareManager exited with an error.
  pause
  exit /b 1
)
