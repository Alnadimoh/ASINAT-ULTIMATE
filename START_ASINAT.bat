@echo off
chcp 65001 >nul
title ASINAT ULTIMATE V10
where node >nul 2>nul
if errorlevel 1 (echo يلزم تثبيت Node.js 18 أو أحدث. & pause & exit /b 1)
echo تشغيل خادم أسينات...
start "ASINAT Game" http://localhost:3000/
node server.js
pause
