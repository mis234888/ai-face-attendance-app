@echo off
chcp 65001 >nul
title Quick Restart - AI Face Attendance App

echo ============================================================
echo QUICK RESTART - AI Face Attendance App
echo ============================================================
echo.

echo [1/6] Killing all Node.js processes...
taskkill /f /im node.exe >nul 2>&1

echo [2/6] Killing ngrok...
taskkill /f /im ngrok.exe >nul 2>&1

echo [3/6] Stopping Docker container...
docker stop biometric-service >nul 2>&1
docker rm biometric-service >nul 2>&1

echo [4/6] Freeing ports 3000,3001,3002,8000,4040...
for %%p in (3000 3001 3002 8000 4040) do (
    for /f "tokens=5" %%i in ('netstat -ano ^| findstr :%%p') do (
        taskkill /f /pid %%i >nul 2>&1
    )
)

echo [5/6] Starting Biometric Service (Docker)...
cd /d "%~dp0biometric-service"
docker run -d -p 8000:8000 -e BIOMETRIC_API_KEY=change-me-to-a-long-random-secret --name biometric-service biometric-service >nul 2>&1
timeout /t 10 /nobreak >nul

echo [6/6] Starting ngrok + Next.js...
cd /d "%~dp0"
start /b ngrok http 8000 >nul 2>&1
timeout /t 5 /nobreak >nul

echo.
echo ============================================================
echo RESTART COMPLETE!
echo ============================================================
echo.
echo Next.js:     http://localhost:3000 (run 'npm run dev' in new terminal)
echo Biometric:   http://localhost:8000
echo ngrok UI:    http://127.0.0.1:4040
echo.
echo ⚠️  Run 'npm run dev' in a separate terminal for Next.js
echo ⚠️  Update BIOMETRIC_SERVICE_URL in Supabase to your ngrok URL
echo.
pause