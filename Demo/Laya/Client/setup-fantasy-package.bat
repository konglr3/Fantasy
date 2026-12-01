@echo off
setlocal
cd /d "%~dp0"

if exist "packages\fantasy-laya" (
  rmdir "packages\fantasy-laya" 2>nul
)
if exist "library\packages\fantasy-laya" (
  rmdir "library\packages\fantasy-laya" 2>nul
)

if not exist "packages" mkdir "packages"
if not exist "library\packages" mkdir "library\packages"

mklink /J "packages\fantasy-laya" "%~dp0..\..\..\Packages\Client\Laya"
if errorlevel 1 goto :fail

mklink /J "library\packages\fantasy-laya" "%~dp0..\..\..\Packages\Client\Laya"
if errorlevel 1 goto :fail

echo OK: packages\fantasy-laya -^> Packages\Client\Laya
exit /b 0

:fail
echo Failed to create junction. Run this script as Administrator if needed.
exit /b 1
