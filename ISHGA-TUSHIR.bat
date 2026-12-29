@echo off
rem solvara - bir bosishda ishga tushirish (Windows)
cd /d "%~dp0"
title solvara

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo [XATO] Node.js topilmadi.
  echo 1^) https://nodejs.org saytini oching
  echo 2^) "LTS" tugmasini bosib yuklab oling va o'rnating
  echo 3^) Kompyuterni qayta ishga tushirmasdan, bu faylni yana ikki marta bosing
  echo.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Paketlar birinchi marta o'rnatilmoqda, 1-3 daqiqa kuting...
  call npm install
  if errorlevel 1 (
    echo.
    echo [XATO] Paketlarni o'rnatib bo'lmadi. Internetni tekshiring va qayta urinib ko'ring.
    pause
    exit /b 1
  )
)

if not exist .env (
  echo.
  echo [DIQQAT] .env fayli topilmadi. Baza ulanishi bo'lmaydi, lekin sayt ochiladi.
  echo.
)

echo.
echo solvara ishga tushmoqda. Brauzer o'zi ochiladi.
echo To'xtatish uchun shu oynada Ctrl+C bosing yoki oynani yoping.
echo.
call npm run dev -- --open
pause
