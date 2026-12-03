@echo off
setlocal EnableExtensions
cd /d "%~dp0"
title SOUL MUSIC CENTER - Cai dat lan dau
echo ================================================
echo   SOUL MUSIC CENTER - CAI DAT LAN DAU
echo ================================================
echo.
echo Lam theo huong dan tren man hinh. Khi can dan chu, bam chuot phai trong cua so nay.
echo.

rem --- 1. Kiem tra Node.js (can 22.18 tro len)
where node >nul 2>nul
if errorlevel 1 goto nonode
node -e "const [a,b]=process.versions.node.split('.').map(Number);process.exit(a>22||(a===22&&b>=18)?0:1)"
if errorlevel 1 goto oldnode
echo [1/6] Node.js: OK
goto step2
:nonode
echo CHUA CAI Node.js. Vao https://nodejs.org tai ban LTS, cai xong DONG cua so nay roi chay lai CAI-DAT.bat.
pause
exit /b 1
:oldnode
echo Node.js qua cu. Vao https://nodejs.org tai ban LTS moi nhat, cai de len, DONG cua so nay roi chay lai.
pause
exit /b 1

:step2
rem --- 2. pnpm
where pnpm >nul 2>nul
if errorlevel 1 (
  echo [2/6] Dang cai pnpm...
  call npm install -g pnpm
  if errorlevel 1 goto fail
) else (
  echo [2/6] pnpm: OK
)

rem --- 3. Thu vien
echo [3/6] Dang cai thu vien, doi vai phut...
call pnpm install
if errorlevel 1 goto fail

rem --- 4. Khoa Supabase
echo.
echo [4/6] Dien khoa Supabase (xem huong dan PDF, buoc "Lay 3 thong tin tu Supabase").
echo.
set "SBURL="
set "SBPUB="
set "SBSEC="
set /p SBURL=Dan Project URL (dang https://abcdefgh.supabase.co) roi bam Enter: 
set /p SBPUB=Dan Publishable key roi bam Enter: 
set /p SBSEC=Dan Secret key roi bam Enter: 
if "%SBURL%"=="" goto nokeys
if "%SBPUB%"=="" goto nokeys
if "%SBSEC%"=="" goto nokeys
>.env.local echo VITE_SUPABASE_URL=%SBURL%
>>.env.local echo VITE_SUPABASE_PUBLISHABLE_KEY=%SBPUB%
>>.env.local echo SUPABASE_URL=%SBURL%
>>.env.local echo SUPABASE_SECRET_KEY=%SBSEC%
echo Da luu file .env.local
goto step5
:nokeys
echo Ban chua dien du 3 thong tin. Chay lai CAI-DAT.bat.
pause
exit /b 1

:step5
rem --- 5. Tao bang du lieu tren Supabase
for /f "tokens=2 delims=/" %%a in ("%SBURL%") do set "HOST=%%a"
for /f "delims=." %%a in ("%HOST%") do set "REF=%%a"
echo.
echo [5/6] Tao bang du lieu tren Supabase (ma du an: %REF%)
echo       Trinh duyet se mo ra de dang nhap Supabase, bam dong y.
call npx --yes supabase login
if errorlevel 1 goto fail
echo       Khi duoc hoi Database password, dan mat khau database ban da dat luc tao du an.
call npx --yes supabase link --project-ref %REF%
if errorlevel 1 goto fail
echo       Khi duoc hoi "Do you want to push these migrations", go Y roi Enter.
call npx --yes supabase db push
if errorlevel 1 goto fail
call npx --yes supabase functions deploy admin-users --use-api
if errorlevel 1 goto fail

rem --- 6. Tai khoan quan tri dau tien
echo.
echo [6/6] Tao tai khoan quan tri dau tien (mat khau tu 8 ky tu, chi dung chu va so).
set "AEMAIL="
set "ANAME="
set "APASS="
set /p AEMAIL=Email dang nhap: 
set /p ANAME=Ho ten (viet khong dau cung duoc): 
set /p APASS=Mat khau: 
node --env-file=.env.local scripts/create-user.ts "%AEMAIL%" "%APASS%" "%ANAME%" admin
if errorlevel 1 goto fail

echo.
echo ================================================
echo   XONG! Tu gio chi can bam doi CHAY-APP.bat
echo ================================================
pause
exit /b 0

:fail
echo.
echo CO LOI o buoc tren. Chup man hinh nay gui nguoi ho tro.
pause
exit /b 1
