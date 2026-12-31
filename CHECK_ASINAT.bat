@echo off
chcp 65001 >nul
title ASINAT V10 - Test
where node >nul 2>nul
if errorlevel 1 (echo يلزم تثبيت Node.js 18 أو أحدث. & pause & exit /b 1)
node --check server.js
if errorlevel 1 goto failed
node tests/smoke-v8.js
if errorlevel 1 goto failed
echo.
echo جميع الاختبارات نجحت.
pause
exit /b 0
:failed
echo فشل الاختبار. راجع الرسائل أعلاه.
pause
exit /b 1
