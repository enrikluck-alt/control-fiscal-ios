@echo off
setlocal
cd /d "%~dp0"
title Control Fiscal - Windows
echo.
echo ==========================================
echo    CONTROL FISCAL - ABRIR EN WINDOWS
echo ==========================================
echo.
where node >nul 2>&1 || (echo ERROR: instala Node.js 22 o superior desde https://nodejs.org y vuelve a abrir este archivo. & pause & exit /b 1)
where npm >nul 2>&1 || (echo ERROR: npm no encontrado. Reinstala Node.js. & pause & exit /b 1)
node tools\serve-windows.cjs --open %*
if errorlevel 1 (
  echo.
  echo ERROR: no se pudo abrir Control Fiscal. Revisa el mensaje anterior.
  pause
  exit /b 1
)
endlocal
