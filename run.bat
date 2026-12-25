@echo off
setlocal
cd /d "%~dp0"
if "%PORT%"=="" set PORT=8000
if not "%NO_BROWSER%"=="1" start "" cmd /c "timeout /t 2 >nul & start http://localhost:%PORT%/"
node server.js
pause
