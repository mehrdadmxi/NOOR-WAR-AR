# NOOR WAR AR — Unity 6 LTS Android ARCore Setup Guide

این راهنما مخصوص ساخت نسخه **Android واقعی** با **Unity 6 LTS + Universal Render Pipeline (URP) + AR Foundation 6 + Google ARCore XR Plugin** است.

## ۱. پکیج‌های مورد نیاز (Package Manager)
1. **Universal RP (URP)** — نسخه هم‌راستا با Unity 6
2. **AR Foundation** (`com.unity.xr.arfoundation`) — 6.x
3. **Google ARCore XR Plugin** (`com.unity.xr.arcore`) — 6.x
4. **XR Plug-in Management** (`com.unity.xr.management`)

## ۲. تنظیمات Project Settings برای Android
- **XR Plug-in Management → Android**: گزینه **Google ARCore** را فعال کنید.
- **Player Settings → Android → Other Settings**:
  - **Auto Graphics API**: خاموش، و فقط **OpenGLES3** (یا Vulkan + OpenGLES3) را نگه دارید.
  - **Minimum API Level**: Android 8.0 (API 26) یا بالاتر.
  - **Scripting Backend**: **IL2CPP** و معماری **ARM64**.
  - **Target Architectures**: **ARM64**.
  - **Multithreaded Rendering**: فعال.
- **Player Settings → Camera Usage Description**: توضیح دسترسی دوربین پشت برای بازی AR.

## ۳. ساختار صحنه (`Assets/Scenes/ARBattleScene.unity`)
1. `XR Origin (Mobile AR)` اضافه کنید.
2. روی `Main Camera` کامپوننت‌های زیر قرار داشته باشند:
   - `ARCameraManager` (Facing Direction = `World` / دوربین پشت)
   - `ARCameraBackground` (تصویر زنده دوربین پس‌زمینه تمام‌صفحه)
   - `AROcclusionManager` (در صورت پشتیبانی سخت‌افزار)
   - `Universal Additional Camera Data` → Background Type = **Uninitialized / Solid Color** با `ARCameraBackground` فعال.
3. روی `XR Origin` کامپوننت‌های زیر را اضافه کنید:
   - `ARPlaneManager` (`Horizontal | Vertical`)
   - `ARRaycastManager`
   - `ARAnchorManager`
4. یک GameObject به نام `NOOR_AR_System` بسازید و اسکریپت‌های زیر را متصل کنید:
   - `NoorARBootstrap.cs` (گیت اجباری مجوز دوربین ← بررسی ARCore ← اسکن محیط ← باز کردن دکمه شروع)
   - `NoorARPlaneSpawner.cs` (زمین‌نشینی زامبی‌ها و باس روی سطوح واقعی و تثبیت با `ARAnchor`)
   - `NoorSharedARManager.cs` (هم‌ترازی مختصات مشترک تا ۴ بازیکن بر اساس لنگر مشترک)
   - `NoorARQualityManager.cs` (کیفیت High با کاهش هوشمند برای گوشی‌های ضعیف‌تر و بهینه‌سازی باتری)

## ۴. هم‌ترازی فضای مشترک ۴ نفره (Shared AR)
- **هرگز** مختصات محلی `Camera.main.transform.position` را مستقیم بین دو گوشی نفرستید.
- بازیکن میزبان (Host) روی یک نقطه فیزیکی مشترک در فضا (یا **ARCore Cloud Anchor**) کالیبراسیون را اجرا می‌کند (`CalibrateOrigin`).
- بازیکنان بعدی با اسکن همان نقطه/جهت، موقعیت خود را از طریق `LocalToShared` / `SharedToLocal` هم‌تراز می‌کنند.

## ۵. خروجی APK / AAB
`File → Build Profiles → Android → Build` و روی گوشی اندرویدی دارای **Google Play Services for AR (ARCore)** نصب و تست کنید.
