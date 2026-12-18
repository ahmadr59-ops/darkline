# سند معماری نرم‌افزار، مدل داده و نسخه‌بندی Save — دارک‌لاین (DARKLINE)

**نسخه سند:** `1.0.0-phase0`  
**اصل بنیادین:** جداسازی کامل هسته شبیه‌سازی و قوانین (`src/core`) از لایه گرافیک، صدا، ورودی و ذخیره‌سازی؛ و جداسازی کامل داده‌های بالانس و مراحل (`src/config`).

---

## ۱. انتخاب استک فنی و استدلال مهندسی

### جدول مقایسه گزینه‌های استک

| معیار | **TypeScript + Vite + Custom Canvas 2D (پیشنهادی)** | TypeScript + Phaser 3 | Unity / Godot WebGL |
| :--- | :--- | :--- | :--- |
| **حجم باندل اولیه (Gzipped)** | **~۶۰ تا ۱۲۰ کیلوبایت** (لود زیر ۱ ثانیه در موبایل ۳G/۴G) | ~۴۵۰ تا ۹۰۰ کیلوبایت | ۲ تا ۱۵ مگابایت (افت شدید نرخ تبدیل کاربر وب) |
| **جداسازی شبیه‌ساز خالص** | **۱۰۰٪ کامل** (`src/core` بدون هیچ وابستگی به مرورگر در Node تست می‌شود) | سخت؛ فیزیک و صحنه به چرخه Phaser گره می‌خورند | سنگین؛ تست واحد سریع در CI وب پیچیده است |
| **پشتیبانی RTL فارسی و فونت** | **بومی در HTML/CSS** (کیفیت رندر متون فارسی بی‌نقص و واکنش‌گرا) | نیاز به پلاگین/تنظیم دستی Bidi در WebGL | نیاز به کتابخانه‌های جانبی RTL و فونت سنگین |
| **کنترل باتری و فریم‌ریت موبایل** | **کامل** (فقط در لحظات نیاز رندر می‌کنیم، بدون GC سنگین) | خوب، اما حلقه دائمی WebGL مصرف بالاتری دارد | مصرف باتری و داغ شدن گوشی در وب بیشتر است |
| **مسیر تبدیل به اپ موبایل** | مستقیم با **Capacitor** (iOS/Android) بدون تغییر هسته | مستقیم با Capacitor | خروجی Native مستقیم |

### استک نهایی پیشنهادی
* **زبان و بیلد:** `TypeScript 5` (حالت `strict: true`, `noUncheckedIndexedAccess: true`) + `Vite 6` + `vite-plugin-pwa`
* **رندر و صدا:** HTML5 Canvas 2D بهینه‌سازی‌شده (با Offscreen Static Layer Caching و Particle Pooling) + Web Audio API Procedural Synthesizer (بدون نیاز به فایل‌های سنگین MP3 در MVP)
* **رابط کاربری:** ماژول‌های تایپ‌شده DOM/CSS خالص با CSS Logical Properties (`margin-inline-start`, `inset-inline`) برای سوییچ بی‌نقص RTL/LTR و حذف سربار فریم‌ورک‌های سنگین UI.
* **تضمین کیفیت:** `Vitest` (تست واحد، شبیه‌سازی مونت‌کارلو و اینتگریشن) + `Playwright` (تست E2E، ویوپورت‌های موبایل/تبلت/دسکتاپ، شبیه‌سازی لمس چندانگشتی و تست خصمانه) + `ESLint` + `tsc --noEmit`.

> [!IMPORTANT]
> **پیش‌نیاز محیط توسعه محلی (کشف‌شده در فاز ۰):**  
> در بررسی محیط فعلی سیستم شما مشخص شد که `git 2.55.0` و `Python 3.13.15` نصب هستند، اما **`node` و `npm` در حال حاضر روی سیستم نصب نیستند (یا در PATH قرار ندارند)**. پیش از شروع فاز ۱ باید یکی از دو مسیر زیر را تأیید کنید:
> - **گزینه A (توصیه‌شده):** نصب Node.js LTS (مثلاً با دستور `winget install OpenJS.NodeJS.LTS`) تا کل زنجیره تولیدی TypeScript + Vite + Vitest + Playwright اجرا شود.
> - **گزینه B (جایگزین در صورت عدم امکان نصب Node):** اجرای پروژه با JavaScript ماژولار استاندارد (ES Modules + JSDoc Type Checking) و سرور تست پایتون؛ که از نظر امنیت تایپ، باندلینگ تولیدی و سرعت تست اتوماتیک ضعیف‌تر از گزینه A خواهد بود.

---

## ۲. معماری لایه‌ای و ساختار پوشه‌ها

معماری بر پایه **الگوی شش‌ضلعی (Hexagonal / Ports & Adapters)** بنا می‌شود. قانون وابستگی یک‌طرفه است:  
`ui / engine / services` ──▶ `core` ──▶ `config`  
هیچ فایلی در `src/core` حق `import` از `window`, `document`, `localStorage`, `AudioContext` یا `CanvasRenderingContext2D` را ندارد.

```text
darkline/
├── docs/
│   ├── GDD.md                    # سند طراحی اجرایی و حلقه های ماندگاری
│   ├── ARCHITECTURE.md           # سند معماری، مدل داده و نسخه‌بندی Save
│   ├── RISK_REGISTER.md          # فهرست ریسک‌ها و راه‌حل‌های پیشگیرانه
│   └── QA_AND_DOD.md             # معیار پذیرش فازها، استراتژی تست و چک‌لیست حقوقی
├── public/
│   ├── manifest.webmanifest      # تنظیمات PWA و آیکون‌ها
│   ├── icons/                    # آیکون‌های استاندارد ۱۹۲/۵۱۲/Maskable
│   └── fonts/                    # فونت وزیرمتن (Vazirmatn) زیرمجموعه‌شده + فونت اعداد
├── src/
│   ├── config/                   # داده‌های خالص بالانس و محتوا (Data-Driven)
│   │   ├── balance.config.ts     # سرعت، ضرایب Graze، شعاع جذب، Cursor Offset، زمان‌ها
│   │   ├── hazards.config.ts     # مشخصات فنی موانع
│   │   ├── campaigns.data.ts     # مراحل دست‌ساز فصل ۱ و ژنراتور فصل‌های ۲ تا ۶
│   │   ├── achievements.data.ts  # لیست دستاوردها و شرایط باز شدن
│   │   ├── cosmetics.data.ts     # اسکین‌ها، رد خط‌ها و تم‌های رنگی (شامل کوررنگی)
│   │   └── themes.data.ts        # پالت‌های رنگی و کنتراست بالا
│   ├── core/                     # هسته خالص شبیه‌سازی (۱۰۰٪ مستقل از مرورگر و فریم‌ریت)
│   │   ├── math/
│   │   │   ├── vec2.ts           # عملیات برداری و فاصله نقطه از پاره‌خط
│   │   │   ├── collision.ts      # برخورد پیوسته Swept Segment-Segment و دایره
│   │   │   └── polyline.ts       # نمونه‌برداری مجدد مسیر، طول کل و ساده سازی RDP
│   │   ├── prng/
│   │   │   ├── mulberry32.ts     # تولیدکننده تصادفی قطعی (Deterministic PRNG)
│   │   │   └── hash.ts           # FNV-1a برای بذر روزانه و چک‌سام Save
│   │   ├── fsm/
│   │   │   └── game-fsm.ts       # ماشین حالت صریح با قوانین انتقال مجاز
│   │   ├── simulation/
│   │   │   ├── hazard-sim.ts     # محاسبه موقعیت و وضعیت فعال/غیرفعال لیزرها در زمان t
│   │   │   ├── path-runner.ts    # اجرای مسیر 120Hz، محاسبه Graze، الماس، پورتال و کلید
│   │   │   └── run-manager.ts    # مدیریت زنجیره اتاق‌ها، جان، چراغ‌قوه و Endless
│   │   ├── generator/
│   │   │   ├── solvability.ts    # اعتبارسنج حل‌پذیری A* Clearance Corridor
│   │   │   └── daily-generator.ts# تولید خزانه روزانه یکسان بر اساس تاریخ UTC
│   │   ├── share/
│   │   │   └── ghost-codec.ts    # کدگذاری و رمزگشایی امن و فشرده لینک شبح (بدون eval/HTML)
│   │   └── save/
│   │       ├── save-schema.ts    # تعریف تایپ‌ها و اعتبارسنج ساختاری تک‌فیلدی
│   │       └── save-migrator.ts  # زنجیره مهاجرت نسخه‌ها (v0 -> v1 -> ...)
│   ├── engine/                   # لایه رندر، ورودی لمسی، صدا و حس بازی (Juice)
│   │   ├── loop.ts               # حلقه Fixed-Timestep Accumulator (1/120s step, clamp dt <= 50ms)
│   │   ├── renderer.ts           # رندرر Canvas 2D با لایه ایستا Offscreen و مقیاس DPR<=2
│   │   ├── particles.ts          # استخر اشیاء (Object Pool) برای جرقه‌ها بدون GC
│   │   ├── feedback.ts           # مدیریت Hitstop، لرزش دوربین و کاهش حرکت (Reduced Motion)
│   │   ├── input.ts              # کنترلر Pointer Events (قفل تک‌پوینتر، Coalesced Events، Offset)
│   │   ├── audio.ts              # سینت سایزر رویه‌ای Web Audio API با مدیریت تعلیق/بازگشت
│   │   └── haptics.ts            # ویبره لمسی با تشخیص قابلیت مرورگر و سوییچ قطع کامل
│   ├── services/                 # آداپتورهای مرزی قابل تعویض (Ports & Adapters)
│   │   ├── interfaces.ts         # قراردادهای IStorage, IAnalytics, ICrash, IMonetization, ITime, IShare
│   │   ├── storage.adapter.ts    # ذخیره‌سازی اتمیک Double-Buffered + Fallback حافظه رم
│   │   ├── time.adapter.ts       # زمان ضد-تقلب (Monotonic Drift Guard) و تاریخ UTC روزانه
│   │   ├── analytics.adapter.ts  # ثبت رویدادهای کلیدی در بافر محلی / آماده اتصال به سرور
│   │   ├── crash.adapter.ts      # ثبت خطاهای زمان اجرا و Unhandled Rejections
│   │   ├── monetization.adapter.ts # پوسته تمیز خرید ظاهری/جایزه‌ای (خاموش یا محلی در MVP)
│   │   └── share.adapter.ts      # تولید تصویر کارت سرقت + Web Share API / Clipboard Fallback
│   ├── i18n/                     # سیستم چندزبانه RTL/LTR
│   │   ├── i18n.ts               # مدیریت زبان، جهت سند (dir="rtl"/"ltr") و فرمت اعداد
│   │   ├── fa.json               # دیکشنری کامل فارسی
│   │   └── en.json               # دیکشنری کامل انگلیسی
│   ├── ui/                       # لایه رابط کاربری واکنش‌گرا با رعایت Safe Area
│   │   ├── hud.ts                # نمایشگر ضریب، جان، شارژ چراغ‌قوه و دکمه مکث
│   │   ├── screens.ts            # منوی اصلی، انتخاب فصل، صفحه خزانه روزانه، برد/باخت
│   │   ├── settings-modal.ts     # تنظیمات صدا، لرزش، کاهش حرکت، کنتراست بالا، زبان، ریست امن
│   │   ├── blueprint-card.ts     # پیش‌نمایش کارت اشتراک‌گذاری نتیجه
│   │   └── styles/               # استایل‌های ماژولار CSS با Logical Properties و env(safe-area)
│   ├── app.ts                    # Composition Root و اتصال چرخه حیات (visibilitychange, resize)
│   └── main.ts                   # نقطه ورود برنامه
└── tests/
    ├── unit/                     # تست‌های ریاضی، برخورد، FSM، PRNG، مهاجرت Save و Codec
    ├── simulation/               # شبیه‌ساز ۱۰۰۰ بذر تصادفی برای تضمین حل‌پذیری و بالانس
    ├── integration/              # تست تعامل SaveManager، RunManager و I18n
    └── e2e/                      # تست‌های Playwright (موبایل/دسکتاپ، لمس خصمانه، آفلاین، نشت حافظه)
```

---

## ۳. ماشین حالت بازی (Finite State Machine)

انتقال‌های غیرمجاز در سطح کد با خطای صریح (یا نادیده‌گرفتن ایمن در ورودی کاربر) مسدود می‌شوند تا هیچ وضعیت مبهمی مثل «کشیدن خط حین مکث» رخ ندهد:

```text
[MENU] ──(Start Run)──▶ [READY] ──(Enter Room)──▶ [SCAN]
  ▲                                                  │
  │                                  (PointerDown on Thief)
  │                                                  ▼
  │                       [PAUSED] ◀──(Visibility/Pause)── [BLACKOUT_DRAW]
  │                          │                                 │         │
  │                          └──(Resume)───────────────────────┘         │
  │                                                                      │
  │       (PointerUp mid-room + Charges > 0) ──▶ [PEEK_FLASH (0.8s)] ────┘ (Resume from Anchor)
  │                                                                      │
  │       (Reach Exit OR PointerUp with 0 Charges) ──────────────────────▼
  │                                                                 [PLAYBACK]
  │                                                                   │    │
  │                        (Hit Laser / Short Line) ──────────────────┘    │ (Reached Exit Safely)
  │                                │                                       ▼
  │                                ▼                                 [ROOM_CLEAR]
  │                          [RUN_FAILED]                              │      │
  │                            │      │             (More Rooms) ──────┘      │ (Final Room)
  └──(Quit to Menu)────────────┴──(Instant Retry <200ms)──▶ [SCAN]            ▼
                                                                        [RUN_VICTORY]
```

---

## ۴. مدل داده‌های اصلی (Core TypeScript Schemas)

این مدل‌ها در فاز ۱ و ۲ مستقیماً در `src/core` و `src/config` پیاده‌سازی می‌شوند:

### ۴.۱ تعریف مرحله و موانع (`LevelDefinition`)
فضای منطقی تمام اتاق‌ها روی یک مختصات نرمال ثابت **`400 x 700`** (نسبت ۹:۱۶ عمودی) تعریف می‌شود و لایه رندر آن را با حفظ نسبت و حاشیه امن (Letterbox-free fit) روی هر صفحه‌ای نگاشت می‌کند تا فیزیک روی همه گوشی‌ها و دسکتاپ ۱۰۰٪ یکسان باشد.

```typescript
export type HazardType =
  | 'STATIC_LASER'
  | 'PATROL_LASER'
  | 'BLINK_LASER'
  | 'WALL_PILLAR'
  | 'LOCK_SWITCH'
  | 'ONE_WAY_PORTAL';

export interface Vec2 {
  readonly x: number; // 0..400 logical units
  readonly y: number; // 0..700 logical units
}

export interface HazardDefinition {
  readonly id: string;
  readonly type: HazardType;
  readonly a: Vec2;                 // نقطه شروع لیزر / مرکز ستون / ورودی پورتال
  readonly b?: Vec2;                // نقطه پایان لیزر / خروجی پورتال
  readonly radius?: number;         // برای ستون، کلید، پورتال
  readonly thickness?: number;      // ضخامت بصری لیزر (پیش‌فرض 6)
  readonly patrolDelta?: Vec2;      // بردار جابه‌جایی ریل برای PATROL_LASER
  readonly speed?: number;          // فرکانس رفت‌وبرگشت (سیکل بر ثانیه)
  readonly phaseOffset?: number;    // فاز شروع [0..1]
  readonly activeMs?: number;       // مدت روشن بودن برای BLINK_LASER
  readonly inactiveMs?: number;     // مدت خاموش بودن برای BLINK_LASER
  readonly linkGroupId?: string;    // اتصال LOCK_SWITCH به لیزر قفل‌شده
}

export interface DiamondLoot {
  readonly id: string;
  readonly pos: Vec2;
  readonly pickupRadius: number;
}

export interface LevelDefinition {
  readonly id: string;
  readonly schemaVersion: 1;
  readonly chapter: number;
  readonly indexInChapter: number;
  readonly seed?: number;
  readonly spawn: Vec2;
  readonly exit: Vec2;
  readonly exitRadius: number;
  readonly fuseDurationMs: number;  // پیش‌فرض 5000ms
  readonly hazards: readonly HazardDefinition[];
  readonly diamonds: readonly DiamondLoot[];
  readonly isBoss?: boolean;
}
```

### ۴.۲ داده‌های مسیر و نتیجه شبیه‌سازی (`StrokePath` & `SimulationResult`)

```typescript
export interface PathSample {
  readonly x: number;
  readonly y: number;
  readonly tMs: number; // زمان نسبی از شروع کشیدن یا ازسرگیری بعد از Peek
}

export interface GrazeEvent {
  readonly hazardId: string;
  readonly tier: 'CLOSE' | 'RAZOR' | 'PHANTOM';
  readonly minDistance: number;
  readonly point: Vec2;
  readonly atProgress: number; // 0..1 روی طول مسیر
}

export interface SimulationResult {
  readonly status: 'CLEARED' | 'HIT_LASER' | 'HIT_WALL' | 'INCOMPLETE_PATH';
  readonly scoreBreakdown: {
    readonly base: number;
    readonly diamonds: number;
    readonly graze: number;
    readonly efficiency: number;
    readonly fuseMultiplier: number;
    readonly noPeekMultiplier: number;
    readonly total: number;
  };
  readonly stars: 0 | 1 | 2 | 3;
  readonly isPhantomRank: boolean;
  readonly collectedDiamondIds: readonly string[];
  readonly grazeEvents: readonly GrazeEvent[];
  readonly failPoint?: Vec2;
  readonly failHazardId?: string;
  readonly quantizedGhost?: string; // رشته کدشده Base64URL زیر ۲۰۰ کاراکتر
}
```

---

## ۵. طرح ذخیره‌سازی مقاوم، نسخه‌بندی Save و آمادگی همگام‌سازی ابری

### ۵.۱ ساختار `SaveDataV1` و پوشش محافظ (`SaveEnvelope`)

```typescript
export interface SaveEnvelope {
  readonly schemaVersion: 1;
  readonly checksum: string; // FNV-1a hex از serialized payload برای تشخیص خرابی/دستکاری خام
  readonly savedAtUtc: number;
  readonly payload: SaveDataV1;
}

export interface SaveDataV1 {
  readonly playerId: string; // UUID محلی ناشناس
  readonly settings: {
    readonly language: 'fa' | 'en';
    readonly sfxEnabled: boolean;
    readonly musicEnabled: boolean;
    readonly hapticsEnabled: boolean;
    readonly reducedMotion: boolean;
    readonly highContrastColorblind: boolean;
  };
  readonly progression: {
    readonly highestUnlockedRoomIndex: number;
    readonly totalScore: number;
    readonly diamondsBalance: number;
    readonly xp: number;
    readonly roomRecords: Record<string, {
      readonly bestScore: number;
      readonly stars: 0 | 1 | 2 | 3;
      readonly phantom: boolean;
      readonly attempts: number;
    }>;
    readonly endlessBestRooms: number;
    readonly endlessBestScore: number;
  };
  readonly daily: {
    readonly lastPlayedUtcDate: string | null; // YYYY-MM-DD
    readonly completedUtcDates: readonly string[]; // حداکثر ۶۰ روز اخیر برای کنترل حجم
    readonly currentStreak: number;
    readonly bestStreak: number;
    readonly streakShields: number; // 0..2
    readonly maxObservedUtcMs: number; // محافظ یکنواختی زمان در برابر دستکاری ساعت
  };
  readonly cosmetics: {
    readonly unlockedIds: readonly string[];
    readonly equippedTrailId: string;
    readonly equippedSkinId: string;
    readonly equippedThemeId: string;
  };
  readonly achievements: Record<string, number>; // id -> unlockedAtUtc
  readonly stats: {
    readonly totalRuns: number;
    readonly totalRoomsCleared: number;
    readonly totalGrazes: number;
    readonly phantomGrazes: number;
    readonly totalPeeksUsed: number;
  };
  readonly syncMeta: {
    readonly revision: number;
    readonly lastSyncedRevision: number;
    readonly lastSyncedAtUtc: number | null;
  };
}
```

### ۵.۲ تضمین بقا در برابر خرابی و آپدیت‌های بعدی
1. **نوشتن اتمیک دو بافری (Double-Buffered Write):**
   - هر تغییر ابتدا با `checksum` در کلید موقت `darkline_save_tmp` نوشته و دوباره خوانده می‌شود؛ تنها پس از تطابق چک‌سام، کلید اصلی `darkline_save_v1` به‌روز شده و نسخه قبلی معتبر در `darkline_save_backup` نگهداری می‌شود.
2. **ترمیم تک‌فیلدی (Per-Field Healing) به‌جای پاک کردن کل پیشرفت:**
   - در زمان لود، اگر کلید اصلی خراب بود به `darkline_save_backup` برمی‌گردد؛ اگر یک فیلد خاص نامعتبر شده بود (مثلاً عدد منفی یا نوع غلط)، **فقط همان فیلد** با مقدار پیش‌فرض ایمن جایگزین می‌شود و بقیه پیشرفت بازیکن کاملاً حفظ می‌شود.
3. **زنجیره مهاجرت صعودی (`migrateSave`):**
   - هر نسخه آینده (`v2`, `v3`) فقط یک تابع خالص `migrateV1ToV2(old)` اضافه می‌کند که قبل از راه‌اندازی بازی به‌صورت ترتیبی اجرا می‌شود.
4. **حالت خصوصی مرورگر / پر بودن حافظه (`QuotaExceededError`):**
   - با شکستن هیچ استثنایی بازی متوقف نمی‌شود؛ `StorageAdapter` به‌صورت خودکار روی بافر درون‌حافظه‌ای (`InMemoryStorage`) سوئیچ کرده و پیام محترمانه غیرمزاحم به کاربر نشان می‌دهد که پیشرفت این نشست ذخیره دائم نمی‌شود.
5. **استراتژی حل تعارض همگام‌سازی ابری (برای آینده):**
   - هنگام اتصال سرور در نسخه‌های آتی، قانون ادغام (Merge Policy) روی `revision` + بیشینه منطقی عمل می‌کند: `bestScore` و `stars` همیشه `max` گرفته می‌شوند، `unlockedIds` و `achievements` اجتماع (`union`) می‌شوند و فقط `settings` از جدیدترین `savedAtUtc` پیروی می‌کند.
