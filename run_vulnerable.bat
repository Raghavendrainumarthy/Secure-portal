@echo off
cd /d "%~dp0"
echo Checking for Node.js...
node -v >nul 2>&1
if %errorlevel% neq 0 (
    echo Error: Node.js is not installed or not in your PATH.
    echo Please install it from https://nodejs.org/
    pause
    exit /b
)

echo Installing dependencies...
call npm install
if %errorlevel% neq 0 (
    echo Error installing dependencies.
    pause
    exit /b
)

echo Starting MySecurePortal v2.0 (Vulnerable)...
echo Go to http://localhost:3000
node server_vulnerable.js
pause
