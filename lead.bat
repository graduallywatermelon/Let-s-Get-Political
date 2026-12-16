@echo off
setlocal
cd /d %~dp0
chcp 65001 >nul

rem lead.bat                                  what leads the wiretap right now
rem lead.bat --find g20 trade                 story keys whose headlines mention those words
rem lead.bat --set 1 <story key> why we picked it
rem lead.bat --clear 1   or   --clear all
rem anything you type is passed to scripts\lead.py

set PY=
py -3.12 -c "import sys" >nul 2>nul && set PY=py -3.12
if not defined PY python -c "import sys" >nul 2>nul && set PY=python
if not defined PY (
  echo there is no python on the PATH. the lead tool needs python 3 and nothing else.
  exit /b 1
)

%PY% scripts\lead.py %*
set RC=%ERRORLEVEL%
exit /b %RC%
