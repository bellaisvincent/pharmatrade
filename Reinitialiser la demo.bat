@echo off
chcp 65001 >nul
cd /d "%~dp0"
echo Cette operation efface les donnees locales et recree la demo (avec le plan de la pharmacie).
echo Fermez d abord la fenetre noire de Pharma Trade si elle est ouverte.
pause
call npm run db:reset
pause
