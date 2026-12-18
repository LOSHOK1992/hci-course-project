@echo off
setlocal
powershell.exe -NoLogo -NoProfile -ExecutionPolicy Bypass -File "%~dp0OneClickBoost.ps1"
set "exitCode=%ERRORLEVEL%"
if not "%exitCode%"=="0" (
  echo.
  echo 启动未正常完成。按任意键关闭窗口。
  pause >nul
)
exit /b %exitCode%
