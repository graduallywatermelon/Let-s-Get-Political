@echo off
rem push and redeploy the site on render.
rem auto-deploy is off because the repo is not wired to render's github app, so this does it by hand.
git push origin deploy
if errorlevel 1 exit /b 1
for /f %%i in ('git rev-parse origin/deploy') do set SHA=%%i
render deploys create srv-dcgg6hc9v7es739em13g --commit %SHA% --confirm --wait
