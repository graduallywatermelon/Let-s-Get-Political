@echo off
setlocal enabledelayedexpansion
cd /d %~dp0
chcp 65001 >nul

rem run.bat          mysql, the json floor, vite, the browser
rem run.bat site     build the page and serve everything from the one java port (no vite, no npm)
rem run.bat api      the json floor only
rem run.bat web      vite only
rem run.bat reset    empty every table and seed again from the copy that ships with the site
rem run.bat stop     close the floor and vite

set APIPORT=8080
for /f "tokens=2 delims==" %%p in ('findstr /b API_PORT^= server\.env 2^>nul') do set APIPORT=%%p
set WEBPORT=5173
set ONLY=
set RESEED=0
set SITE=0

if /i "%~1"=="stop" goto stopping
if /i "%~1"=="site" set SITE=1
if /i "%~1"=="api" set ONLY=api
if /i "%~1"=="web" set ONLY=web
if /i "%~1"=="reset" set RESEED=1

if "%RESEED%"=="0" goto up
echo This empties every table in the database named in server\.env and loads the copy that
echo ships with the site. votes, comments, seats: all of it gone.
set /p SURE=type yes to go on: 
if /i not "!SURE!"=="yes" (
  echo left alone.
  exit /b 0
)
rem the floor has to be stopped first, or the running one answers and nothing gets reseeded
call :kill
ping -n 4 127.0.0.1 >nul
goto up

:up
echo letting get political up
echo.

if "%ONLY%"=="web" goto floor

powershell -NoProfile -Command "if ((Get-Service MySQL80 -ErrorAction SilentlyContinue).Status -ne 'Running') { Start-Service MySQL80 }" >nul 2>nul
powershell -NoProfile -Command "try { (New-Object Net.Sockets.TcpClient('127.0.0.1', 3306)).Close() } catch { exit 1 }" >nul 2>nul
if errorlevel 1 (
  echo mysql is not answering on 3306. open an administrator window and run:  net start MySQL80
  exit /b 1
)

where javac >nul 2>nul
if errorlevel 1 (
  echo javac is not on the PATH. install a jdk or point PATH at it.
  exit /b 1
)
if not exist server\.env (
  echo no server\.env - copying server\.env.example, then put your mysql password in DB_PASS
  copy server\.env.example server\.env >nul
)

set NEWER=1
if exist server\out\lgp\api\ApiMain.class (
  for /f %%n in ('powershell -NoProfile -Command "(Get-ChildItem server\src -Recurse -Filter *.java | Where-Object { $_.LastWriteTime -gt (Get-Item server\out\lgp\api\ApiMain.class).LastWriteTime }).Count"') do set NEWER=%%n
)
if "%NEWER%"=="0" (
  echo java is up to date
  goto maybebuild
)

echo compiling the floor...
if not exist server\out mkdir server\out
dir /s /b server\src\*.java > server\sources.txt
javac -encoding UTF-8 -cp "server\lib\*" -d server\out @server\sources.txt
del server\sources.txt
if errorlevel 1 (
  echo compile failed, nothing started.
  exit /b 1
)

:maybebuild
if "%SITE%"=="0" goto floor
call :build
if errorlevel 1 exit /b 1

:floor
curl -fs -o nul http://127.0.0.1:%APIPORT%/api/health && goto floorisup
if "%RESEED%"=="0" powershell -NoProfile -Command "Start-Process '%~dp0server\run-api.bat' -WorkingDirectory '%~dp0server'"
if "%RESEED%"=="1" powershell -NoProfile -Command "Start-Process '%~dp0server\run-api.bat' -ArgumentList 'reset' -WorkingDirectory '%~dp0server'"
echo waiting for the floor on http://127.0.0.1:%APIPORT%/api ...
set FLOORTRIES=0
:floorwait
curl -fs -o nul http://127.0.0.1:%APIPORT%/api/health && goto floorisup
set /a FLOORTRIES+=1
if %FLOORTRIES% gtr 45 (
  echo the floor never answered. read the LGP floor window for the reason.
  exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto floorwait

:floorisup
echo the floor answers on http://127.0.0.1:%APIPORT%/api
if "%ONLY%"=="api" goto finished
if "%SITE%"=="1" goto opensite

call :scanweb
if not "%WEBFOUND%"=="" goto pageisup
if not exist node_modules\vite (
  echo no node_modules. run:  npm install
  exit /b 1
)
powershell -NoProfile -Command "Start-Process '%~dp0run-web.bat' -WorkingDirectory '%~dp0'"
echo waiting for vite on http://localhost:%WEBPORT%/ ...
set WEBTRIES=0
:pagewait
call :scanweb
if not "%WEBFOUND%"=="" goto pageisup
set /a WEBTRIES+=1
if %WEBTRIES% gtr 45 (
  echo vite never answered on 5173 to 5179. read the LGP web window for the reason.
  exit /b 1
)
ping -n 2 127.0.0.1 >nul
goto pagewait

:pageisup
if not "%WEBFOUND%"=="%WEBPORT%" echo ^(vite could not have 5173, so it took %WEBFOUND%^)
echo vite serves on http://localhost:%WEBFOUND%/
start http://localhost:%WEBFOUND%/

:finished
echo.
if "%SITE%"=="1" goto oneport
echo   the page   http://localhost:%WEBFOUND%/
echo   the api    http://127.0.0.1:%APIPORT%/api
echo   the floor  mysql 127.0.0.1:3306
echo.
echo   closing the LGP windows stops that half, or run:  run.bat stop
exit /b 0

:opensite
start http://127.0.0.1:%APIPORT%/

:oneport
echo.
echo   everything is on one port now:  http://127.0.0.1:%APIPORT%/
echo   page, /api and all - no vite, no npm, this is what you would put on a server.
echo   run run.bat again without "site" when you want to edit the react code.
exit /b 0

:build
echo building the page first ^(npm run build^) ...
call npm run build
if errorlevel 1 (
  echo the build failed, so the java process has no page to serve.
  exit /b 1
)
exit /b 0

:scanweb
set WEBFOUND=
for /l %%n in (5173,1,5179) do call :probe %%n
exit /b 0

:probe
curl -fs -o nul http://localhost:%1/ && set WEBFOUND=%1
exit /b 0

:stopping
call :kill
echo the floor and vite are stopped. mysql keeps running.
exit /b 0

:kill
powershell -NoProfile -Command "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'java.exe' -and $_.CommandLine -match 'ApiMain') -or ($_.Name -eq 'node.exe' -and $_.CommandLine -match 'vite') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" >nul 2>nul
exit /b 0
