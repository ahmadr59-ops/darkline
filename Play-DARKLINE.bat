@echo off
setlocal
cd /d "%~dp0"
set "PATH=C:\Program Files\nodejs;%PATH%"
if not exist "dist\index.html" (
  echo Building DARKLINE...
  call npm.cmd run build
)
echo Starting DARKLINE at http://localhost:4173/ ...
start "" cmd /c "timeout /t 1 /nobreak >nul && start http://localhost:4173/"
call npm.cmd run preview -- --port 4173 --strictPort
