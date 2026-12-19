@echo off
rem The server window (opened by "Start Tamily.cmd"). It stays open if the server stops by itself.
cd /d "%~dp0..\..\Tamily-back"
wsl -d Ubuntu -- bash scripts/app.sh --port %TAMILY_PORT%
echo.
echo Tamily has stopped. The lines above say why. Double-click the Tamily shortcut to start it again.
pause
