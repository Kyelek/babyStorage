@echo off
cd /d "%~dp0"
start "" http://localhost:4300
node tools\estado\server.js
