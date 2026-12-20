@echo off
chcp 65001 >nul
title Pharma Trade
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js n'est pas installe. Installez la version LTS depuis https://nodejs.org puis relancez ce fichier.
  start https://nodejs.org/fr/download
  pause
  exit /b 1
)
if not exist node_modules (
  echo Premiere installation des dependances, patientez 1 a 3 minutes...
  call npm install
)
echo Demarrage de Pharma Trade sur http://localhost:3000 ...
start "" cmd /c "timeout /t 8 >nul & start http://localhost:3000"
call npm run dev
pause
