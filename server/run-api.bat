@echo off
chcp 65001 >nul
cd /d %~dp0

where javac >nul 2>nul
if errorlevel 1 (
  echo you need a JDK with javac on the PATH
  exit /b 1
)

if not exist .env (
  echo no .env found - copying .env.example to .env, then put your mysql password in DB_PASS
  copy .env.example .env >nul
)

if not exist out mkdir out
dir /s /b src\*.java > sources.txt

javac -encoding UTF-8 -cp "lib\*" -d out @sources.txt
if errorlevel 1 (
  del sources.txt
  echo compile failed, fix it and run again
  exit /b 1
)
del sources.txt

echo starting the json floor on http://127.0.0.1:8080 - the vite dev server proxies /api here
java -cp "out;lib\*" lgp.api.ApiMain
