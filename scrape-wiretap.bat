@echo off
setlocal
cd /d %~dp0
chcp 65001 >nul

rem scrape-wiretap.bat              eight dispatches per desk, straight into the database
rem scrape-wiretap.bat --wipe       take all the scraped ones out again
rem scrape-wiretap.bat --only tribune,reuters --limit 3
rem scrape-wiretap.bat --print-sql  show the insert statements instead of only running them
rem scrape-wiretap.bat --load --prune   take out what fell off the feed since the last run
rem scrape-wiretap.bat --purge-noise    delete the stored rows that read as sport or film, and stop
rem anything you type is passed to scripts\scrape_wiretap.py

set PY=
py -3.12 -c "import sys" >nul 2>nul && set PY=py -3.12
if not defined PY python -c "import sys" >nul 2>nul && set PY=python
if not defined PY (
  echo there is no python on the PATH. the scraper needs python 3 and nothing else.
  exit /b 1
)

rem mysql.exe is named in server\.env; say so early if that path went missing
if not exist server\.env goto deskcheck
for /f "tokens=1,* delims==" %%a in ('findstr /b MYSQL_BIN^= server\.env 2^>nul') do set MYSQLGET=%%b
if "%MYSQLGET%"=="" goto deskcheck
set MYSQLTEST=%MYSQLGET:/=\%
if exist "%MYSQLTEST%" goto deskcheck
echo the MYSQL_BIN path in server\.env does not exist. the fetch will still work but
echo --load will not, so fix MYSQL_BIN.
echo.
:deskcheck

if "%~1"=="" goto plain
%PY% scripts\scrape_wiretap.py %*
set RC=%ERRORLEVEL%
goto end

:plain
%PY% scripts\scrape_wiretap.py --limit 8 --load
set RC=%ERRORLEVEL%

:end
echo.
echo the wiretap page reads these from http://127.0.0.1:8080/api/wiretap?origin=scraped
if "%~1"=="" pause
exit /b %RC%
