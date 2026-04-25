@echo off
setlocal

where node >nul 2>nul
if %ERRORLEVEL%==0 (
  node server.js
  goto :eof
)

set BUNDLED_NODE=C:\Users\snowv\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe

if exist "%BUNDLED_NODE%" (
  "%BUNDLED_NODE%" server.js
  goto :eof
)

echo Node.js was not found.
echo Install Node or run the bundled runtime path manually.
exit /b 1
