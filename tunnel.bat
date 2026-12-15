@echo off
rem public https tunnel to the java api on this machine (start the api first with run.bat)
rem   tunnel.bat          update public/config.js with the tunnel address
rem   tunnel.bat --push   also commit and push it so the deployed site picks it up
node scripts\tunnel.mjs %*
