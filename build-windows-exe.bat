@echo off
setlocal enabledelayedexpansion
title Build OPSIUM IIAP Windows EXE

echo ========================================================
echo   OPSIUM IIAP - Windows .EXE Builder (NSIS + Portable)
echo ========================================================
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo [ERROR] Node.js is not installed on this PC.
  echo Please install Node.js 20 LTS from https://nodejs.org/ and run this file again.
  pause
  exit /b 1
)

echo [1/4] Installing project dependencies...
call npm install
if errorlevel 1 goto :error

echo.
echo [2/4] Building web frontend and local backend server...
call npm run build
if errorlevel 1 goto :error
call node scripts/build-server.mjs
if errorlevel 1 goto :error

echo.
echo [3/4] Installing Electron packager (temporary, does not alter package.json)...
call npm install --no-save electron electron-builder
if errorlevel 1 goto :error

echo.
echo [4/4] Packaging Windows .EXE installer and portable executable...
call npx electron-builder --win --x64 --config electron-builder.yml
if errorlevel 1 goto :error

echo.
echo ========================================================
echo   SUCCESS! Your .EXE files are ready in the "release" folder:
echo     - release\OPSIUM-IIAP-Setup-*.exe (Installer)
echo     - release\OPSIUM-IIAP-Portable-*.exe (No-install EXE)
echo ========================================================
explorer release
pause
exit /b 0

:error
echo.
echo [FAILED] Build stopped due to an error above.
pause
exit /b 1
