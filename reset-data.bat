@echo off
cd /d "%~dp0"
echo This empties ALL project data. A backup copy is saved first. Sign-in accounts are kept.
set /p OK=Type YES to continue: 
if /i "%OK%"=="YES" node tools\reset-data.js --yes
pause
