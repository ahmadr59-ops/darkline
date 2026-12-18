# راهنمای عملیاتی، بیلد و استقرار (RUNBOOK) — دارک‌لاین

## ۱. پیش‌نیازهای محیط توسعه

* **Node.js LTS:** نسخه تاییدشده `v26.15.1` (یا LTS `>= 20.x`) و `npm >= 10.x`.
* **مرورگر E2E:** نصب Playwright Chromium با دستور:
  ```powershell
  npx.cmd playwright install chromium
  ```
* **نکته محیط Windows PowerShell:** اگر Execution Policy اجازه اجرای `npm.ps1` را نمی‌دهد، تمام دستورات را با `npm.cmd` و `npx.cmd` اجرا کنید.

---

## ۲. دستورات استاندارد بیلد و تضمین کیفیت

```powershell
# ۱. بررسی استاتیک تایپ‌ها (TypeScript strict)
npm.cmd run typecheck

# ۲. بررسی کیفیت کد و ایزوله‌سازی src/core از API مرورگر
npm.cmd run lint

# ۳. تست واحد + یکپارچه‌سازی + شبیه‌سازی مونت‌کارلو (۴۵ تست)
npm.cmd test

# ۴. بیلد تولیدی بهینه در dist/
npm.cmd run build

# ۵. تست سرتاسری و خصمانه مرورگر واقعی روی بیلد dist/ (۸ تست Playwright)
npm.cmd run test:e2e
```

---

## ۳. استقرار نسخه وب و PWA روی سرور تولیدی

خروجی دستور `npm.cmd run build` یک پکیج استاتیک کامل در پوشه `dist/` می‌سازد بدون نیاز به سرور Node در زمان اجرا:

* **الزام HTTPS:** قابلیت‌های `Service Worker` (`public/sw.js`)، نصب PWA، `Web Share API` و `Clipboard API` در مرورگرها فقط روی **HTTPS** (یا `localhost`) فعال می‌شوند.
* **تنظیمات پیشنهادی هدرهای `Cache-Control` در CDN / Nginx / Cloudflare:**
  * `/index.html`, `/sw.js`, `/manifest.webmanifest`:  
    `Cache-Control: no-cache, must-revalidate` (برای دریافت سریع نسخه‌های جدید بدون گیر کردن در کش قدیمی)
  * `/assets/*` (فایل‌های JS/CSS دارای Hash):  
    `Cache-Control: public, max-age=31536000, immutable`
* **پیکربندی CSP پیشنهادی (Content Security Policy):**
  `default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self';` (در صورت اتصال آنالیتیکس یا کرش‌ریپورتر خارجی، دامنه آن سرویس را به `connect-src` اضافه کنید).

---

## ۴. اتصال سرویس‌های بیرونی (Adapters) بدون دستکاری هسته

تمام ارتباطات بیرونی در پوشه `src/services/` پشت قراردادهای ایزوله (`src/services/interfaces.ts`) قرار دارند:

1. **آنالیتیکس (`src/services/analytics.adapter.ts`):**
   * برای اتصال به سرویس خارجی (مانند Firebase Analytics, PostHog یا Mixpanel)، یک تابع `transport: (event) => void` در `src/app.ts` هنگام ساخت `LocalAnalyticsAdapter` پاس دهید.
   * آداپتور به‌طور خودکار تا زمانی که `saveData.settings.analyticsConsent === true` نباشد، هیچ رویدادی به `transport` ارسال نمی‌کند.
2. **ثبت خطا و کرش (`src/services/crash.adapter.ts`):**
   * برای اتصال به Sentry یا Bugsnag، گزینه `transport: (entry) => void` را به `LocalCrashReporter` در `src/app.ts` تزریق کنید. توکن‌های URL و پیام‌های خطا پیش از ارسال سانسور می‌شوند.
3. **درآمدزایی و پرداخت (`src/services/monetization.adapter.ts`):**
   * پیاده‌سازی واقعی Store Billing یا تبلیغ جایزه‌ای در متدهای `requestRewardedFlash` و `listSkus` انجام می‌شود. قانون عدم نمایش تبلیغ در `DAILY`، `ENDLESS` و `CHALLENGE` در سطح قرارداد تضمین شده است.
4. **همگام‌سازی ابری Save (`syncMeta`):**
   * ساختار `SaveDataV1.syncMeta` (`revision`, `lastSyncedRevision`, `lastSyncedAtUtc`) آماده است. هنگام اضافه کردن آداپتور ابری، مطابق `docs/ARCHITECTURE.md` از قوانین Merge (`max` برای امتیاز/ستاره و `union` برای اسکین/دستاوردها) استفاده کنید.

---

## ۵. مسیر بسته‌بندی موبایل (Android / iOS با Capacitor)

بدون تغییر حتی یک خط از `src/core/` یا `src/engine/`:
1. نصب Capacitor در پروژه و اشاره `webDir` به `dist`.
2. اجرای `npm.cmd run build` و سپس `npx cap sync`.
3. افزودن پلاگین `@capacitor/haptics` داخل `src/engine/haptics.ts` برای پشتیبانی کامل ویبره روی iOS Safari/WKWebView (که `navigator.vibrate` ندارد).
4. غیرفعال کردن ثبت Service Worker درون پوسته Capacitor Native تا کش فقط توسط باندل بومی مدیریت شود.
