@echo off
rem the whole morning routine: database, api, tunnel, and the deployed site pointed at it.
rem run this once after switching the machine on. keep the two windows open while you demo.

cd /d %~dp0

netstat -ano | findstr ":3306" | findstr LISTENING >nul
if errorlevel 1 (
  echo mysql is not listening on 3306. start the mysql service, then run this again.
  exit /b 1
)

curl -s -m 2 http://127.0.0.1:8080/api/health >nul 2>nul
if errorlevel 1 (
  echo starting the api in its own window...
  start "lgp floor" cmd /k "cd server && run-api.bat"
  :wait
  for /l %%i in (1,1,40) do (
    curl -s -m 2 http://127.0.0.1:8080/api/health >nul 2>nul && goto up
    timeout /t 3 /nobreak >nul
  )
  echo the api did not come up. look at the "lgp floor" window for the reason.
  exit /b 1
)

:up
echo the api is up, opening the tunnel and updating the site...
node scripts\tunnel.mjs --push
