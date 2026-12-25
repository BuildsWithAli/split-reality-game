@echo off
setlocal
cd /d "%~dp0"
title SplitReality - The Signal Vault
where node >nul 2>&1
if errorlevel 1 (
  echo ERROR: Node.js was not found.
  echo Install Node.js 22 or newer from https://nodejs.org/
  echo Restart this window after installation.
  pause
  exit /b 1
)
echo Launching SplitReality local multiplayer server...
echo Open the address shown below in your browser.
echo.
node server\index.js
echo.
echo The server has stopped.
pause
