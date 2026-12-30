@echo off
cd /d "%~dp0"
echo Other computers on this network can open http://THIS-PC-IP:8080
echo Create the Owner account on this PC first with start.bat. Use only on a trusted office network.
set HOST=0.0.0.0
node server.js
pause
