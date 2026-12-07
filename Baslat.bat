@echo off
chcp 65001 >nul
title Tirmo - yerli server
cd /d "%~dp0"

echo ============================================
echo   TIRMO - sayti baslatmaq
echo ============================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [XETA] Node.js tapilmadi.
  echo Node.js-i https://nodejs.org saytindan yukleyin ^(LTS versiya^).
  echo.
  pause
  exit /b 1
)

if not exist "node_modules" (
  echo Ilk defe ise salinir - asililiqlar yuklenir...
  echo Bu 2-5 deqiqe ceke biler, gozleyin.
  echo.
  call npm install
  if errorlevel 1 (
    echo.
    echo [XETA] npm install ugursuz oldu.
    pause
    exit /b 1
  )
)

echo.
echo Server basladilir... Brauzer avtomatik acilacaq.
echo Sayti dayandirmaq ucun bu pencereni baglayin.
echo.
start "" http://localhost:3000
call npm run dev

pause
