@echo off
rem keeps the api reachable: cloudflare only lends a quick tunnel address for a while,
rem and every new one means the site has to be repointed, so this just runs it again.
cd /d %~dp0
:again
node scripts\tunnel.mjs --push
echo.
echo the tunnel ended. starting another one in 10 seconds, ctrl-c to stop.
timeout /t 10 /nobreak >nul
goto again
