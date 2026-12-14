@echo off
title Rim Clash - Phong WiFi
chcp 65001 >nul
cd /d "%~dp0"
where node.exe >nul 2>nul
if errorlevel 1 (
  echo Hãy cài Node.js 18 trở lên hoặc mở index.html để chơi.
  pause
  exit /b 1
)
node tools\lan.cjs --wifi --show
pause
