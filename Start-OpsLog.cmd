@echo off
setlocal
cd /d "%~dp0"
where node.exe >nul 2>&1
if errorlevel 1 (
  echo Install Node.js 24 LTS from https://nodejs.org and try again.
  goto failed
)
if not exist "client\demo-dist\index.html" (
  echo This launcher needs the prebuilt Windows ZIP. For source checkouts use npm ci and npm run demo.
  goto failed
)
if not exist "node_modules\mongodb-memory-server-core\package.json" (
  echo Installing the local server dependencies...
  call npm.cmd ci --workspace server --include=dev --no-fund --loglevel=error
  if errorlevel 1 goto failed
)
echo Starting OpsLog. The first start downloads MongoDB and may take a few minutes.
node.exe server\demo.js
if errorlevel 1 goto failed
exit /b 0
:failed
echo OpsLog did not start. See the message above.
pause
exit /b 1
