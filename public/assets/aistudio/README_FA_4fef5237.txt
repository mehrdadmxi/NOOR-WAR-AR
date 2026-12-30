# بسته اتصال مدل M4 به پروژه NOOR WAR AR

این بسته برای پروژه وب React/Vite ساخته شده تا مدل FBX سلاح M4 را در مرورگر با Three.js نمایش دهد.
این فایل، Unity Prefab یا GLB نیست. مدل اصلی FBX و تکسچرهای منبع حفظ شده‌اند و کامپوننت نمونه برای بارگذاری آن‌ها اضافه شده است.

## محتویات
- `public/models/m4/M4.fbx` مدل اصلی
- `public/models/m4/textures/` تکسچرهای همراه فایل
- `src/components/M4WeaponViewer.jsx` نمایشگر سه‌بعدی مبتنی بر Three.js و FBXLoader
- `docs/GOOGLE_AI_STUDIO_PROMPT_FA.txt` دستور آماده برای Google AI Studio

## نصب در پروژه React/Vite
1. محتوای پوشه `public` را در پوشه `public` پروژه خود کپی کن.
2. فایل `M4WeaponViewer.jsx` را در مسیر `src/components/` قرار بده.
3. وابستگی را نصب کن:
   `npm install three`
4. در صفحه موردنظر استفاده کن:

   `import M4WeaponViewer from "./components/M4WeaponViewer";`

   ` <M4WeaponViewer mode="preview" /> `

5. برای نمای اول‌شخص:
   `<M4WeaponViewer mode="firstPerson" />`

## نکات مهم
- حالت `preview` برای نمایش چرخشی مدل است.
- حالت `firstPerson` یک جای‌گذاری اولیه دوربین‌محور است و ممکن است با توجه به محورهای مدل نیاز به تنظیم چرخش، مقیاس و موقعیت داشته باشد.
- نام‌گذاری مواد و اجزای داخل FBX ممکن است با قواعد تشخیص تکسچر در کامپوننت متفاوت باشد. اگر تکسچر اشتباه روی قطعه‌ای قرار گرفت، نام مش‌ها و متریال‌ها را در Three.js بررسی و نگاشت را اصلاح کن.
- این بسته مدل را به GLB تبدیل نمی‌کند. برای تبدیل قطعی به GLB یا ساخت Prefab واقعی Unity از Blender یا Unity Editor استفاده کن.
- مجوز فایل اصلی را از صفحه‌ای که دانلود کرده‌ای بررسی کن، به‌خصوص پیش از انتشار تجاری.
