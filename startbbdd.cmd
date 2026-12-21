@echo off
rem Arranca solo la base de datos y la API: .\startbbdd. Todo, con la web: npm start
cd /d "%~dp0"
node tools\start.js --sin-web %*
