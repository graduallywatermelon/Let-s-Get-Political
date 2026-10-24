@echo off
setlocal enabledelayedexpansion
cd /d %~dp0
chcp 65001 >nul

rem backup.bat            dump the floor into server\backup with today's date in the name
rem backup.bat list       what is sitting in there
rem backup.bat restore    put the newest dump back (asks first, it overwrites everything)
rem backup.bat restore "backup\lgp_web-20261212-1830.sql"
rem backup.bat verify     the real test: load the newest dump into a scratch database,
rem                       count every table in both, then drop the scratch one.
rem                       needs rights to create a database, so it uses ADMIN_USER from .env

set DB_HOST=localhost
set DB_PORT=3306
set DB_NAME=lgp_web
set DB_USER=lgp
set DB_PASS=
set MYSQL_BIN=mysql
set ADMIN_USER=root
set ADMIN_PASS=

call :grab DB_HOST
call :grab DB_PORT
call :grab DB_NAME
call :grab DB_USER
call :grab DB_PASS
call :grab MYSQL_BIN
call :grab ADMIN_USER
call :grab ADMIN_PASS

for %%d in ("%MYSQL_BIN%") do set TOOLSDIR=%%~dpd
set DUMPDIR=%~dp0backup
if not exist "%DUMPDIR%" mkdir "%DUMPDIR%"
set MYSQL_PWD=%DB_PASS%

if /i "%~1"=="list" goto listing
if /i "%~1"=="restore" goto restoring
if /i "%~1"=="verify" goto verifying

rem %DATE% is shaped by the windows locale, so the stamp comes from somewhere with one format
set STAMP=
for /f %%t in ('powershell -NoProfile -Command "Get-Date -Format yyyyMMdd-HHmmss"') do set STAMP=%%t
if "%STAMP%"=="" set STAMP=manual-%RANDOM%
set OUT=%DUMPDIR%\%DB_NAME%-%STAMP%.sql
echo writing %OUT% ...
"%TOOLSDIR%mysqldump.exe" -h %DB_HOST% -P %DB_PORT% -u %DB_USER% --no-tablespaces --single-transaction --routines --default-character-set=utf8mb4 %DB_NAME% > "%OUT%"
if errorlevel 1 (
  echo mysqldump failed. nothing was written.
  del "%OUT%" >nul 2>nul
  exit /b 1
)
call :size "%OUT%"
echo keeping the 14 newest, dropping the rest
powershell -NoProfile -Command "Get-ChildItem '%DUMPDIR%\%DB_NAME%-*.sql' | Sort-Object LastWriteTime -Descending | Select-Object -Skip 14 | Remove-Item -Force" >nul 2>nul
echo done. store a copy somewhere that is not this disk.
exit /b 0

:listing
if not exist "%DUMPDIR%\%DB_NAME%-*.sql" (
  echo nothing in %DUMPDIR% yet
  exit /b 0
)
powershell -NoProfile -Command "Get-ChildItem '%DUMPDIR%\%DB_NAME%-*.sql' | Sort-Object LastWriteTime -Descending | Select-Object Name, @{n='megabytes';e={[math]::Round($_.Length/1MB,2)}}, LastWriteTime | Format-Table -AutoSize"
exit /b 0

:restoring
set FILE=%~2
if "%FILE%"=="" (
  for /f "delims=" %%f in ('powershell -NoProfile -Command "(Get-ChildItem '%DUMPDIR%\%DB_NAME%-*.sql' | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName"') do set FILE=%%f
)
if not exist "%FILE%" (
  echo no dump to restore. run backup.bat first.
  exit /b 1
)
echo Restoring %FILE% into %DB_NAME% on %DB_HOST%:%DB_PORT%.
echo Everything now in %DB_NAME% is replaced by what is in that file.
set /p SURE=type yes to go on:
if /i not "!SURE!"=="yes" (
  echo left alone.
  exit /b 0
)
set MYSQL_PWD=%DB_PASS%
"%TOOLSDIR%mysql.exe" -h %DB_HOST% -P %DB_PORT% -u %DB_USER% -D %DB_NAME% --default-character-set=utf8mb4 < "%FILE%"
if errorlevel 1 (
  echo the restore failed.
  exit /b 1
)
echo restored from %FILE%
exit /b 0

:verifying
set PY=
py -3.12 -c "import sys" >nul 2>nul && set PY=py -3.12
if not defined PY python -c "import sys" >nul 2>nul && set PY=python
if not defined PY (
  echo no python on the PATH, and this part needs it.
  exit /b 1
)
cd ..
%PY% scripts\drill_backup.py %~2
exit /b %ERRORLEVEL%

:grab
for /f "tokens=1,* delims==" %%x in ('findstr /b %1^= .env 2^>nul') do set %1=%%y
exit /b 0

:size
for %%f in (%1) do echo   %%~nxf  %%~zf bytes
exit /b 0
