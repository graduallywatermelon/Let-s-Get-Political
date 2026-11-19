@echo off
setlocal
cd /d %~dp0
title LGP floor
chcp 65001 >nul

rem starts the json floor on the port in .env. double-click it, or let run.bat do it.
rem "run-api.bat reset" empties every table and loads the copy that ships with the site.
if /i "%~1"=="reset" set RESET=1

where javac >nul 2>nul
if errorlevel 1 (
  echo you need a JDK with javac on the PATH
  pause
  exit /b 1
)

if not exist .env (
  echo no .env here. copy .env.example to .env and put your mysql password in DB_PASS.
  pause
  exit /b 1
)

if not exist out mkdir out
dir /s /b src\*.java > sources.txt
javac -encoding UTF-8 -cp "lib\*" -d out @sources.txt
if errorlevel 1 (
  del sources.txt
  echo compile failed, fix it and run again
  pause
  exit /b 1
)
del sources.txt

java -cp "out;lib\*" lgp.api.ApiMain
echo.
echo the floor stopped.
pause
