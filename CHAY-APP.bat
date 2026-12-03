@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title SOUL MUSIC CENTER - Dang chay
if not exist .env.local goto noenv
if not exist node_modules call pnpm install
echo Dang khoi dong SOUL MUSIC CENTER...
echo Trinh duyet se tu mo sau it giay. Muon tat app: dong cua so nay hoac bam Ctrl + C.
start "" cmd /c "timeout /t 6 >nul & start http://localhost:5173"
call pnpm dev
pause
exit /b 0
:noenv
echo Chua co file .env.local. Hay chay CAI-DAT.bat truoc.
pause
exit /b 1
