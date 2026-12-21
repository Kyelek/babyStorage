@echo off
rem Arranca la API y su PostgreSQL embebido: .\startbbdd
setlocal
rem Lee JAVA_HOME del usuario, por si la terminal se abrio antes de crearla
for /f "tokens=2,*" %%a in ('reg query HKCU\Environment /v JAVA_HOME 2^>nul') do set "JAVA_HOME=%%b"
cd /d "%~dp0backend"
call .\gradlew.bat runLocal %*
