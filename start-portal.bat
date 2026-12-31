@echo off
rem Starts the SANYOD portal: API on port 4000, website on port 5173, then opens the browser.
rem To stop: close the "SANYOD Backend" and "SANYOD Frontend" windows.
setlocal
title SANYOD Portal Launcher
set "ROOT=%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Install Node 20 or newer from https://nodejs.org and try again.
  goto :failed
)

if not exist "%ROOT%backend\.env" (
  echo backend\.env is missing. The backend cannot start without it.
  goto :failed
)

if not exist "%ROOT%backend\node_modules" (
  echo Installing backend dependencies, first run only...
  pushd "%ROOT%backend"
  call npm ci --no-fund
  if errorlevel 1 goto :failed
  popd
)

if not exist "%ROOT%frontend\node_modules" (
  echo Installing frontend dependencies, first run only...
  pushd "%ROOT%frontend"
  call npm ci --no-fund
  if errorlevel 1 goto :failed
  popd
)

netstat -ano | findstr /R /C:":4000 .*LISTENING" >nul
if errorlevel 1 (
  echo Starting backend...
  start "SANYOD Backend" /D "%ROOT%backend" cmd /k npm run dev
) else (
  echo Port 4000 is already in use, so the backend was not started again.
)

netstat -ano | findstr /R /C:":5173 .*LISTENING" >nul
if errorlevel 1 (
  echo Starting frontend...
  start "SANYOD Frontend" /D "%ROOT%frontend" cmd /k npm run dev
) else (
  echo Port 5173 is already in use, so the frontend was not started again.
)

echo Waiting for the backend...
call :wait http://localhost:4000/api/health
if errorlevel 1 (
  echo The backend did not respond within about a minute. Check the "SANYOD Backend" window for the error.
  goto :failed
)

echo Waiting for the frontend...
call :wait http://localhost:5173/
if errorlevel 1 (
  echo The frontend did not respond within about a minute. Check the "SANYOD Frontend" window for the error.
  goto :failed
)

echo.
echo Portal is running:
echo   Website  http://localhost:5173
echo   Admin    http://localhost:5173/admin
start "" http://localhost:5173
ping -n 6 127.0.0.1 >nul
exit /b 0

:wait
for /L %%i in (1,1,60) do (
  curl.exe -s -f -o nul --max-time 3 %1 && exit /b 0
  ping -n 2 127.0.0.1 >nul
)
exit /b 1

:failed
echo.
pause
exit /b 1
