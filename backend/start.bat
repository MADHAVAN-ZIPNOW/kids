@echo off
cd /d "%~dp0"
echo Happy Pages -> http://localhost:5190
start "" http://localhost:5190
node server.js
