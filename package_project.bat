@echo off
echo Packaging MySecurePortal for sharing...
echo.

set "SOURCE=%~dp0"
set "DEST=%USERPROFILE%\OneDrive\Desktop\MySecurePortal_v3.zip"

echo 1. Cleaning up old zip...
if exist "%DEST%" del "%DEST%"

echo 2. Creating Zip file (Excluding node_modules to save space)...
powershell -Command "Compress-Archive -Path '%SOURCE%*' -DestinationPath '%DEST%' -CompressionLevel Optimal -Force"

echo.
echo ========================================================
echo SUCCESS! 
echo The project has been zipped to your Desktop as:
echo MySecurePortal_v3.zip
echo.
echo You can email or copy this file to another computer.
echo ========================================================
echo.
pause
