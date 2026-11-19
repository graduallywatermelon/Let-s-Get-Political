@echo off
title LGP web
cd /d %~dp0
chcp 65001 >nul

rem the react dev server on http://localhost:5173, proxying /api to the java floor.
rem double-click it, or let run.bat do it.

if not exist node_modules\vite (
  echo no node_modules here. run:  npm install
  pause
  exit /b 1
)

npm run dev
echo.
echo the dev server stopped.
pause
