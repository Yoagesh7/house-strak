@echo off
echo ================================================
echo   AI MANAGER — Starting Application
echo ================================================
echo.

echo [1/2] Starting llama-server (AI Engine)...
start "AI Server" /min E:\llama_cpp\llama-server.exe -m E:\llama_cpp\Phi-3-mini-4k-instruct-q4.gguf -c 4096 --port 8080

echo Waiting for AI server to start...
timeout /t 5 /nobreak >nul

echo [2/2] Starting Flask App...
echo.
echo ================================================
echo   Open http://localhost:5000 in your browser
echo ================================================
echo.

cd /d E:\HR
python app.py

pause
