@echo off
rem Arranca la API y su PostgreSQL embebido: .\startbbdd
setlocal
rem Lee JAVA_HOME del usuario, por si la terminal se abrio antes de crearla
for /f "tokens=2,*" %%a in ('reg query HKCU\Environment /v JAVA_HOME 2^>nul') do set "JAVA_HOME=%%b"
rem Lo mismo con Brevo: sin clave, los codigos salen en esta terminal
for %%v in (BREVO_API_KEY BREVO_SENDER_EMAIL) do for /f "tokens=2,*" %%a in ('reg query HKCU\Environment /v %%v 2^>nul') do set "%%v=%%b"
cd /d "%~dp0backend"
call .\gradlew.bat runLocal %*
