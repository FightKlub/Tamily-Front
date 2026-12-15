@echo off
rem Builds the Tamily website, starts the worker that makes the Shorts, and opens the site.
title Tamily website - keep this window open
cd /d "%~dp0"
if not exist node_modules call npm ci
call npm run build
if errorlevel 1 (
  echo The website could not be built. See the messages above.
  pause
  exit /b 1
)
start "Tamily worker - keep this window open" wsl -d Ubuntu --cd "%~dp0..\Tamily-back" -- bash scripts/worker.sh
start "" http://localhost:3000
node scripts\serve.mjs
pause
