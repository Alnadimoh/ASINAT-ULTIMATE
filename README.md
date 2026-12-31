# ASINAT ULTIMATE V10

تطبيق أسينات التعليمي + ساحة التدريب ثلاثية الأبعاد.

## تشغيل الخادم

يتطلب Node.js 18+:

```bash
node server.js
```

ثم افتح:
- `/` التطبيق التعليمي
- `/battle3d` الساحة ثلاثية الأبعاد
- `/parent` منطقة ولي الأمر
- `/api/health` فحص الخادم

## Android

المشروع موجود داخل `android/`، وGitHub Actions يبني APK تلقائيًا من:
`.github/workflows/android-apk.yml`

بعد رفع المشروع إلى GitHub:
1. افتح Actions.
2. اختر `Build ASINAT Android APK`.
3. اضغط `Run workflow`.
4. بعد النجاح نزّل Artifact باسم `ASINAT-ULTIMATE-debug-APK`.

## النشر

ملف `render.yaml` و`Dockerfile` جاهزان للنشر على Render Free.
