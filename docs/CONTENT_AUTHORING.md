# راهنمای افزودن محتوا و تنظیم بالانس (Content Authoring Guide)

تمام مراحل، موانع، اسکین‌ها، دستاوردها، زبان‌ها و اعداد بالانس بازی در پوشه‌های `src/config/` و `src/i18n/` قرار دارند. برای افزودن محتوای جدید **هیچ نیازی به تغییر کدهای `src/core/` یا `src/engine/` ندارید**.

---

## ۱. تنظیم بالانس و حس بازی (`src/config/balance.config.ts`)

تمام ضرایب حساس بازی در شیء `BALANCE` نگهداری می‌شوند:
* **حس لمس موبایل:** `input.touchCursorOffsetY` (پیش‌فرض `-42` واحد منطقی برای دید کامل بالای شست).
* **سختی و بخشش برخورد:** `entities.thiefVisualRadius` (`9`) در برابر `entities.thiefHitRadius` (`4`).
* **بازه‌های Graze:** آستانه‌های `PHANTOM` (`<= 6`), `RAZOR` (`<= 12`), `CLOSE` (`<= 20`) و مقادیر `hitstopMs` و `shake`.
* **ضرایب امتیاز و فتیله:** `defaultFuseMs`، `noPeekMultiplier` (`1.5`) و `flashChargesPerRun` (`2`).

پس از هر تغییر در `balance.config.ts`، دستور `npm.cmd test` را اجرا کنید تا اطمینان یابید تمام تست‌های مکانیکی و شبیه‌سازی پاس می‌شوند.

---

## ۲. افزودن اتاق دست‌ساز جدید یا تغییر کمپین

فضای مختصات منطقی تمام اتاق‌ها ثابت و برابر **`400 × 700`** است:
* `spawn`: معمولاً پایین صفحه (`y ~ 600..620`)
* `exit`: معمولاً بالای صفحه (`y ~ 95..115`, `exitRadius: 26..32`)
* حاشیه امن دیوارها: `x` بین `28` تا `372` و `y` بین `155` تا `545`.

### نمونه تعریف تمام ۶ نوع مانع و الماس

```typescript
const sampleLevel: LevelDefinition = {
  id: 'ch1-11',
  schemaVersion: 1,
  chapter: 1,
  indexInChapter: 11,
  spawn: { x: 200, y: 615 },
  exit: { x: 200, y: 100 },
  exitRadius: 28,
  fuseDurationMs: 5200,
  hazards: [
    // ۱. لیزر ثابت
    { id: 'l1', type: 'STATIC_LASER', a: { x: 30, y: 460 }, b: { x: 240, y: 460 }, thickness: 6 },
    // ۲. ستون بتنی
    { id: 'p1', type: 'WALL_PILLAR', a: { x: 200, y: 350 }, radius: 28 },
    // ۳. لیزر متحرک روی ریل (ادامه حرکت در تاریکی)
    {
      id: 'pat1',
      type: 'PATROL_LASER',
      a: { x: 40, y: 300 },
      b: { x: 180, y: 300 },
      patrolDelta: { x: 180, y: 0 },
      speed: 0.45,
      phaseOffset: 0.2,
      thickness: 6,
    },
    // ۴. لیزر پالسی (inactiveMs باید >= 750ms باشد)
    {
      id: 'bl1',
      type: 'BLINK_LASER',
      a: { x: 30, y: 240 },
      b: { x: 370, y: 240 },
      activeMs: 1100,
      inactiveMs: 950,
      phaseOffset: 0,
      thickness: 6,
    },
    // ۵. کلید بازکننده + لیزر قفل‌شده هم‌گروه
    { id: 'sw1', type: 'LOCK_SWITCH', a: { x: 95, y: 390 }, radius: 22, linkGroupId: 'gate-1' },
    { id: 'gate', type: 'STATIC_LASER', a: { x: 24, y: 195 }, b: { x: 376, y: 195 }, linkGroupId: 'gate-1' },
    // ۶. پورتال یک‌طرفه (a = ورودی، b = خروجی)
    { id: 'por1', type: 'ONE_WAY_PORTAL', a: { x: 300, y: 480 }, b: { x: 110, y: 210 }, radius: 24 },
  ],
  diamonds: [
    { id: 'd1', pos: { x: 266, y: 460 }, pickupRadius: 20 },
  ],
};
```

> **تضمین بدون بن‌بست:** بلافاصله پس از افزودن هر مرحله در `src/config/campaigns.data.ts`، با اجرای `npm.cmd test`، تست `solvability-balance.test.ts` تمام مراحل کمپین را با الگوریتم **A* Clearance Corridor** اعتبارسنجی می‌کند و در صورت مسدود بودن مسیر یا تداخل الماس‌ها، خطای دقیق گزارش می‌دهد.

---

## ۳. افزودن فصل جدید (مثلاً فصل ۷)
1. یک آبجکت جدید به `CHAPTER_META` در `src/config/campaigns.data.ts` اضافه کنید.
2. در `src/core/save/save-schema.ts` سقف `Math.min(85, highestUnlocked)` را به مجموع جدید اتاق‌ها افزایش دهید.
3. در `src/core/share/ghost-codec.ts` سقف `room` (`84`) را با تعداد کل جدید هماهنگ کنید.
4. با اجرای `npm.cmd test` حل‌پذیری ۱۰۰٪ مراحل فصل جدید را تأیید کنید.

---

## ۴. افزودن اسکین، رد نئونی یا تم رنگی جدید
1. آیتم جدید را به آرایه `COSMETICS` در `src/config/cosmetics.data.ts` با یک `id` یکتا اضافه کنید.
2. کلید ترجمه `cosmetic.<id>` را هم‌زمان به `src/i18n/en.json` و `src/i18n/fa.json` اضافه کنید (تست `i18n.test.ts` تطابق دقیق کلیدها را بررسی می‌کند).

---

## ۵. افزودن زبان جدید (مثلاً عربی یا اسپانیایی)
1. فایل `src/i18n/<code >.json` را با کپی از `en.json` و ترجمه تمام کلیدها بسازید.
2. کد زبان را به `LocaleCode` و `DICTS` در `src/i18n/i18n.ts` و `SUPPORTED_LOCALES` اضافه کنید، و در `getDirection()` مشخص کنید زبان راست‌به‌چپ (`rtl`) است یا چپ‌به‌راست (`ltr`).
3. دکمه انتخاب زبان جدید را در `src/ui/settings-modal.ts` اضافه کرده و تست‌های `npm.cmd test` را اجرا کنید.
