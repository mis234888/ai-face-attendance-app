@echo off
chcp 65001 >nul
title AI Face Attendance App - Stop/Start Manager

echo ============================================================
echo AI Face Attendance App - Project Manager
echo ============================================================
echo.

:MENU
echo Select an option:
echo.
echo   [1] STOP all services
echo   [2] START all services (clean start)
echo   [3] RESTART all services (stop then start)
echo   [4] Show status
echo   [5] Exit
echo.

set /p CHOICE="Enter choice [1-5]: "

if "%CHOICE%"=="1" goto STOP_ALL
if "%CHOICE%"=="2" goto START_ALL
if "%CHOICE%"=="3" goto RESTART_ALL
if "%CHOICE%"=="4" goto SHOW_STATUS
if "%CHOICE%"=="5" goto EXIT

echo Invalid choice. Please try again.
echo.
goto MENU

:STOP_ALL
echo.
echo ============================================================
echo STOPPING ALL SERVICES...
echo ============================================================
echo.

echo [1/4] Stopping Next.js dev server...
taskkill /f /im node.exe /fi "WINDOWTITLE eq *next*" >nul 2>&1
taskkill /f /im node.exe /fi "WINDOWTITLE eq *npm*" >nul 2>&1
for /f "tokens=5" %%p in ('netstat -ano ^| findstr :300') do (
    taskkill /f /pid %%p >nul 2>&1
)
echo       Done.

echo [2/4] Stopping Biometric Service (Docker)...
docker stop biometric-service >nul 2>&1
docker rm biometric-service >nul 2>&1
echo       Done.

echo [3/4] Stopping ngrok tunnel...
taskkill /f /im ngrok.exe >nul 2>&1
echo       Done.

echo [4/4] Cleaning up ports...
for %%p in (3000 3001 3002 8000 4040) do (
    for /f "tokens=5" %%i in ('netstat -ano ^| findstr :%%p') do (
        taskkill /f /pid %%i >nul 2>&1
    )
)
echo       Done.

echo.
echo ============================================================
echo ALL SERVICES STOPPED SUCCESSFULLY!
echo ============================================================
echo.
pause
goto MENU

:START_ALL
echo.
echo ============================================================
echo STARTING ALL SERVICES (CLEAN START)...
echo ============================================================
echo.

echo [1/5] Starting Biometric Service (Docker)...
cd /d "%~dp0biometric-service"
docker build -t biometric-service . >nul 2>&1
if errorlevel 1 (
    echo       Building Docker image...
    docker build -t biometric-service .
) else (
    echo       Using cached image.
)
docker run -d -p 8000:8000 -e BIOMETRIC_API_KEY=change-me-to-a-long-random-secret --name biometric-service biometric-service
echo       Waiting for service to be ready...
timeout /t 15 /nobreak >nul
echo       Done.

echo [2/5] Starting ngrok tunnel...
cd /d "%~dp0"
start /b ngrok http 8000 --log=stdout >nul 2>&1
echo       Waiting for tunnel to establish...
timeout /t 10 /nobreak >nul
echo       Done.

echo [3/5] Getting ngrok public URL...
set NGROK_URL=
for /l %%i in (1,1,30) do (
    for /f "tokens=*" %%u in ('curl -s http://127.0.0.1:4040/api/tunnels 2^>nul ^| findstr /r /c:"public_url"') do (
        set NGROK_URL=%%u
    )
    if defined NGROK_URL goto :NGROK_FOUND
    timeout /t 2 /nobreak >nul
)
:NGROK_FOUND
if defined NGROK_URL (
    for /f "tokens=4 delims=/" %%u in ("%NGROK_URL%") do set NGROK_HOST=%%u
    for /f "tokens=2 delims=:" %%u in ("%NGROK_URL%") do set NGROK_PROTO=%%u
    echo       Found: %NGROK_PROTO%://%NGROK_HOST%
) else (
    echo       WARNING: Could not get ngrok URL. Using fallback.
    set NGROK_HOST=backtrack-shorten-improving.ngrok-free.dev
    set NGROK_PROTO=https
)
echo       Done.

echo [4/5] Updating Supabase secret...
REM Note: You need to run this manually in Supabase Dashboard or via CLI
echo       Please update BIOMETRIC_SERVICE_URL in Supabase Dashboard to: %NGROK_PROTO%://%NGROK_HOST%
echo       Current value will be: %NGROK_PROTO%://%NGROK_HOST%
echo       Done.

echo [5/5] Starting Next.js dev server...
cd /d "%~dp0"
start "Next.js Dev Server" cmd /k "npm run dev"
echo       Server starting on http://localhost:3000 (or 3001/3002 if busy)
echo       Done.

echo.
echo ============================================================
echo ALL SERVICES STARTED!
echo ============================================================
echo.
echo Next.js App:     http://localhost:3000
echo Biometric API:   http://localhost:8000
echo ngrok Tunnel:    %NGROK_PROTO%://%NGROK_HOST%
echo ngrok Web UI:    http://127.0.0.1:4040
echo.
echo IMPORTANT: Update BIOMETRIC_SERVICE_URL in Supabase Dashboard to:
echo   %NGROK_PROTO%://%NGROK_HOST%
echo.
pause
goto MENU

:RESTART_ALL
call :STOP_ALL
timeout /t 3 /nobreak >nul
call :START_ALL
goto MENU

:SHOW_STATUS
echo.
echo ============================================================
echo SERVICE STATUS
echo ============================================================
echo.

echo [Next.js Dev Server]
netstat -ano | findstr :300 >nul 2>&1
if errorlevel 1 (
    echo   Status: STOPPED
) else (
    echo   Status: RUNNING
    netstat -ano | findstr :300
)

echo.
echo [Biometric Service (Docker)]
docker ps --filter name=biometric-service --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>nul
if errorlevel 1 echo   Status: STOPPED (or Docker not running)

echo.
echo [ngrok Tunnel]
tasklist /fi "imagename eq ngrok.exe" >nul 2>&1
if errorlevel 1 (
    echo   Status: STOPPED
) else (
    echo   Status: RUNNING
    curl -s http://127.0.0.1:4040/api/tunnels 2>nul | findstr "public_url" || echo   Tunnel info unavailable
)

echo.
echo [Port Usage]
netstat -ano | findstr ":3000 :3001 :3002 :8000 :4040"
echo.

pause
goto MENU

:EXIT
echo.
echo Goodbye!
timeout /t 2 /nobreak >nul
exit /b