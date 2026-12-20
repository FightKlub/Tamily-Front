@echo off
rem Starts Tamily: builds the app if it changed, starts the server in WSL, opens the browser.
rem Keep the small "Tamily" window open. Closing it stops Tamily.
title Tamily
cd /d "%~dp0"
if not defined TAMILY_PORT set TAMILY_PORT=3000
where node >nul 2>nul || (set "WHY=Node.js is not installed. Get it from nodejs.org, then try again." & goto failed)

node scripts\wait.mjs
if errorlevel 2 (set "WHY=Another program is using port %TAMILY_PORT%. Close it or restart the laptop, then try again." & goto failed)
if not errorlevel 1 goto open

echo Starting Tamily...
node scripts\build.mjs
if errorlevel 1 (set "WHY=The app could not be built. The messages above say why." & goto failed)
wsl -d Ubuntu -- true
if errorlevel 1 (set "WHY=WSL Ubuntu did not start. Restart the laptop, then try again." & goto failed)
wsl -d Ubuntu --cd "%~dp0..\Tamily-back" -- bash scripts/app.sh --prepare
if errorlevel 1 (set "WHY=The server's parts could not be installed. The messages above say why. Is the internet on?" & goto failed)
start "Tamily - keep this window open" /min cmd /c scripts\server.cmd
node scripts\wait.mjs 60
if errorlevel 2 (set "WHY=Another program is using port %TAMILY_PORT%. Close it or restart the laptop, then try again." & goto failed)
if errorlevel 1 (set "WHY=The server did not answer. Open the small Tamily window to see why." & goto failed)

:open
if not defined TAMILY_NO_BROWSER start "" http://localhost:%TAMILY_PORT%
exit /b 0

:failed
echo.
echo Tamily could not start.
echo %WHY%
if not defined TAMILY_NO_BROWSER pause
exit /b 1
