@echo off
echo Starting Gunvest dev stack...
start "Gunvest Backend" cmd /k "cd /d %~dp0backend && npm run dev"
start "Gunvest Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"
