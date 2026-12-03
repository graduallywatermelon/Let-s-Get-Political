@echo off
setlocal
cd /d %~dp0
title LGP tests
chcp 65001 >nul

rem compiles the floor and the tests, then runs the java test suite.
rem the http and mysql sets skip themselves (not fail) when the floor or the database is not up.

set JUNIT=lib\junit-platform-console-standalone-1.11.3.jar

if not exist "%JUNIT%" (
  echo the junit runner is not in lib. download it from
  echo https://repo1.maven.org/maven2/org/junit/platform/junit-platform-console-standalone/1.11.3/junit-platform-console-standalone-1.11.3.jar
  echo save it inside lib and run this again.
  pause
  exit /b 1
)

if not exist out mkdir out
dir /s /b src\*.java > sources.txt
javac -encoding UTF-8 -cp "lib\*" -d out @sources.txt
if errorlevel 1 (
  del sources.txt
  echo the floor itself does not compile
  pause
  exit /b 1
)
del sources.txt

if not exist test-out mkdir test-out
dir /s /b test\*.java > tsources.txt
javac -encoding UTF-8 -cp "out;lib\*" -d test-out @tsources.txt
if errorlevel 1 (
  del tsources.txt
  echo the tests do not compile
  pause
  exit /b 1
)
del tsources.txt

java -cp "out;test-out;lib\*" org.junit.platform.console.ConsoleLauncher execute --scan-class-path --details=tree --disable-banner
set RC=%ERRORLEVEL%
echo.
if "%RC%"=="0" (echo all java tests passed) else (echo java tests failed, exit code %RC%)
if /i "%~1"=="stay" pause
exit /b %RC%
