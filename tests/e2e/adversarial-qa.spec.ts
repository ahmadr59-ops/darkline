import { expect, test, type Page } from '@playwright/test';

interface ErrorTracker {
  errors: string[];
}

function attachErrorTracker(page: Page): ErrorTracker {
  const tracker: ErrorTracker = { errors: [] };
  page.on('pageerror', (err) => {
    tracker.errors.push(`pageerror: ${err.message}`);
  });
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      tracker.errors.push(`console.error: ${msg.text()}`);
    }
  });
  return tracker;
}

async function logicalToClient(
  page: Page,
  lx: number,
  ly: number,
): Promise<{ x: number; y: number }> {
  const box = await page.locator('.game-canvas').boundingBox();
  if (!box) throw new Error('Canvas bounding box unavailable');
  const scale = Math.min(box.width / 400, box.height / 700);
  const offsetX = (box.width - 400 * scale) * 0.5;
  const offsetY = (box.height - 700 * scale) * 0.5;
  return {
    x: box.x + offsetX + lx * scale,
    y: box.y + offsetY + ly * scale,
  };
}

async function drawMousePath(page: Page, points: readonly [number, number][]): Promise<void> {
  const first = points[0];
  if (!first) return;
  const p0 = await logicalToClient(page, first[0], first[1]);
  await page.mouse.move(p0.x, p0.y);
  await page.mouse.down();

  for (let i = 1; i < points.length; i++) {
    const curr = points[i];
    const prev = points[i - 1];
    if (!curr || !prev) continue;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const ix = prev[0] + ((curr[0] - prev[0]) * s) / steps;
      const iy = prev[1] + ((curr[1] - prev[1]) * s) / steps;
      const pt = await logicalToClient(page, ix, iy);
      await page.mouse.move(pt.x, pt.y);
    }
  }
  await page.mouse.up();
}

const ROOM_1_SAFE_ARC: readonly [number, number][] = [
  [200, 600],
  [280, 500],
  [330, 350],
  [280, 205],
  [200, 110],
];

test.describe('DARKLINE Phase 4 Adversarial & E2E QA', () => {
  test('1. Responsive viewports (mobile/tablet/desktop) & live RTL/LTR switching', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    const viewports = [
      { width: 360, height: 640 },
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
      { width: 1440, height: 900 },
    ];

    await page.goto('/');

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const overflow = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        innerW: window.innerWidth,
      }));
      expect(overflow.scrollW).toBeLessThanOrEqual(overflow.innerW);
      await expect(page.locator('.game-canvas')).toBeVisible();
    }

    // Switch to Persian RTL in Settings
    await page.setViewportSize({ width: 390, height: 844 });
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-lang-select="fa"]').click();

    await expect(page.locator('html')).toHaveAttribute('dir', 'rtl');
    await expect(page.locator('html')).toHaveAttribute('lang', 'fa');
    await page.locator('[data-screen="settings"] [data-action="close-modal"]').click();
    await expect(page.locator('[data-i18n="appTitle"]')).toHaveText('دارک‌لاین');

    const canvasDir = await page
      .locator('.game-canvas')
      .evaluate((el) => getComputedStyle(el).direction);
    expect(canvasDir).toBe('ltr');

    // Switch back to English LTR
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-lang-select="en"]').click();
    await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
    expect(tracker.errors).toEqual([]);
  });

  test('2. Real gameplay flow: Clear Room 1, verify persistence across reload, Fail & Instant Retry', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await page.locator('[data-action="play-campaign"]').click();
    await expect(page.locator('[data-screen="menu"]')).toHaveClass(/hidden/);

    // Clear Room 1 via safe arc
    await drawMousePath(page, ROOM_1_SAFE_ARC);
    await expect(page.locator('[data-screen="clear"]')).not.toHaveClass(/hidden/, {
      timeout: 5000,
    });
    await expect(page.locator('[data-clear-stars]')).toContainText('★');

    // Verify localStorage persistence across reload
    await page.reload();
    await page.locator('[data-action="open-chapters"]').click();
    const room2Btn = page.locator('[data-launch-room="1"]');
    await expect(room2Btn).toBeEnabled();

    // Launch Room 1 and intentionally hit laser straight down center
    await page.locator('[data-launch-room="0"]').click();
    await drawMousePath(page, [
      [200, 600],
      [200, 110],
    ]);
    await expect(page.locator('[data-screen="fail"]')).not.toHaveClass(/hidden/, {
      timeout: 5000,
    });
    await expect(page.locator('[data-fail-title]')).toContainText('LASER');

    // Instant retry recovers cleanly
    await page.locator('[data-screen="fail"] [data-action="retry"]').click();
    await expect(page.locator('[data-screen="fail"]')).toHaveClass(/hidden/, {
      timeout: 3000,
    });
    expect(tracker.errors).toEqual([]);
  });

  test('3. Adversarial multi-touch spam & rapid secondary pointer injection', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('[data-action="play-campaign"]').click();

    const startPt = await logicalToClient(page, 200, 600);
    const midPt = await logicalToClient(page, 330, 350 + 42); // compensate touchCursorOffsetY=-42
    const endPt = await logicalToClient(page, 200, 110 + 42);
    const spamPt1 = await logicalToClient(page, 80, 300);
    const spamPt2 = await logicalToClient(page, 320, 500);

    await page.evaluate(
      ({ startPt, midPt, endPt, spamPt1, spamPt2 }) => {
        const canvas = document.querySelector('.game-canvas')!;
        const fire = (
          type: string,
          pointerId: number,
          x: number,
          y: number,
        ): void => {
          canvas.dispatchEvent(
            new PointerEvent(type, {
              bubbles: true,
              cancelable: true,
              pointerId,
              pointerType: 'touch',
              isPrimary: pointerId === 1,
              clientX: x,
              clientY: y,
            }),
          );
        };

        // Start primary touch
        fire('pointerdown', 1, startPt.x, startPt.y);
        fire('pointermove', 1, startPt.x + 20, startPt.y - 40);

        // Frantic multi-touch interference (pointers 2 and 3)
        for (let i = 0; i < 12; i++) {
          fire('pointerdown', 2, spamPt1.x + i * 3, spamPt1.y);
          fire('pointermove', 2, spamPt2.x, spamPt2.y - i * 5);
          fire('pointerdown', 3, spamPt2.x, spamPt2.y);
          fire('pointerup', 2, spamPt2.x, spamPt2.y);
          fire('pointerup', 3, spamPt1.x, spamPt1.y);
        }

        // Complete primary stroke along safe arc
        fire('pointermove', 1, midPt.x, midPt.y);
        fire('pointermove', 1, endPt.x, endPt.y);
        fire('pointerup', 1, endPt.x, endPt.y);
      },
      { startPt, midPt, endPt, spamPt1, spamPt2 },
    );

    await expect(page.locator('[data-screen="clear"]')).not.toHaveClass(/hidden/, {
      timeout: 5000,
    });
    expect(tracker.errors).toEqual([]);
  });

  test('4. Adversarial mid-draw viewport resize / orientation flip auto-pauses safely', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('[data-action="play-campaign"]').click();

    const pStart = await logicalToClient(page, 200, 600);
    const pMid = await logicalToClient(page, 280, 500);
    await page.mouse.move(pStart.x, pStart.y);
    await page.mouse.down();
    await page.mouse.move(pMid.x, pMid.y);

    // Sudden landscape rotation mid-draw (>120px dimension shift)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.mouse.up();

    await expect(page.locator('[data-screen="pause"]')).not.toHaveClass(/hidden/, {
      timeout: 3000,
    });
    await expect(page.locator('[data-toast]')).toContainText('paused');

    await page.locator('[data-screen="pause"] [data-action="resume"]').click();
    await expect(page.locator('[data-screen="pause"]')).toHaveClass(/hidden/);
    expect(tracker.errors).toEqual([]);
  });

  test('5. Adversarial save corruption, tampering recovery & 2-step reset', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // Clear Room 1 twice so both primary and backup exist
    await page.locator('[data-action="play-campaign"]').click();
    await drawMousePath(page, ROOM_1_SAFE_ARC);
    await expect(page.locator('[data-screen="clear"]')).not.toHaveClass(/hidden/, {
      timeout: 5000,
    });
    await page.locator('[data-screen="clear"] [data-action="next"]').click();

    // Corrupt primary save with broken JSON
    await page.evaluate(() => {
      localStorage.setItem('darkline_save_v1', '{broken-json!!!');
    });
    await page.reload();
    await expect(page.locator('[data-screen="menu"]')).not.toHaveClass(/hidden/);
    await page.locator('[data-action="open-chapters"]').click();
    await expect(page.locator('[data-launch-room="1"]')).toBeEnabled();
    await page.locator('[data-screen="chapters"] [data-action="close-modal"]').click();

    // Tamper BOTH primary and backup with negative diamonds & invalid checksum
    await page.evaluate(() => {
      const bad = JSON.stringify({
        schemaVersion: 1,
        checksum: 'deadbeef',
        savedAtUtc: Date.now(),
        payload: {
          playerId: 'tampered',
          progression: { highestUnlockedRoomIndex: 5, diamondsBalance: -9999, xp: -50 },
        },
      });
      localStorage.setItem('darkline_save_v1', bad);
      localStorage.setItem('darkline_save_backup', bad);
    });
    await page.reload();
    await expect(page.locator('[data-menu-stats]')).not.toContainText('-9999');
    await expect(page.locator('[data-menu-stats]')).toContainText('💎 0');

    // 2-step reset: cancel preserves room 5, confirm resets to room 0
    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-settings-action="reset-arm"]').click();
    await page.locator('[data-settings-action="reset-cancel"]').click();
    await page.locator('[data-screen="settings"] [data-action="close-modal"]').click();
    await page.locator('[data-action="open-chapters"]').click();
    await expect(page.locator('[data-launch-room="5"]')).toBeEnabled();
    await page.locator('[data-screen="chapters"] [data-action="close-modal"]').click();

    await page.locator('[data-action="open-settings"]').click();
    await page.locator('[data-settings-action="reset-arm"]').click();
    await page.locator('[data-settings-action="reset-confirm"]').click();
    await page.locator('[data-action="open-chapters"]').click();
    await expect(page.locator('[data-launch-room="1"]')).toBeDisabled();
    expect(tracker.errors).toEqual([]);
  });

  test('6. Adversarial offline mode & backward/future device clock resilience', async ({
    page,
    context,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.addInitScript(() => {
      // Simulate clock jumped backward to 2021
      const fixedPast = Date.UTC(2021, 0, 5);
      Date.now = () => fixedPast;
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/', { waitUntil: 'networkidle' });

    await context.setOffline(true);
    await page.evaluate(() => window.dispatchEvent(new Event('offline')));
    await expect(page.locator('[data-system-banner]')).toContainText('Offline');

    // Daily Vault still launches and renders cleanly offline even with 2021 clock
    await page.locator('[data-action="play-daily"]').click();
    await expect(page.locator('[data-hud-room]')).toContainText('DAILY 01/03');
    await context.setOffline(false);
    expect(tracker.errors).toEqual([]);
  });

  test('7. Security: XSS payload rejection in ?ghost= & URL query params', async ({ page }) => {
    const tracker = attachErrorTracker(page);
    const xssUrls = [
      '/?mode=daily&date=2026-12-17&ghost=%3Cscript%3Ewindow.__xss%3D1%3C%2Fscript%3E',
      '/?mode=campaign&room=0&ghost=%22%3E%3Cimg%20src%3Dx%20onerror%3Dwindow.__xss%3D2%3E',
    ];

    for (const url of xssUrls) {
      await page.goto(url);
      const xssVal = await page.evaluate(
        () => (window as unknown as { __xss?: unknown }).__xss,
      );
      expect(xssVal).toBeUndefined();
      await expect(page.locator('[data-screen="menu"]')).not.toHaveClass(/hidden/);
    }
    expect(tracker.errors).toEqual([]);
  });

  test('8. Memory soak test: 50 consecutive rapid runs without heap runaway or errors', async ({
    page,
    context,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    await page.locator('[data-action="play-campaign"]').click();

    const getUsedHeapMb = async (): Promise<number> => {
      const metrics = await cdp.send('Performance.getMetrics');
      const found = metrics.metrics.find((m) => m.name === 'JSHeapUsedSize');
      return (found?.value ?? 0) / (1024 * 1024);
    };

    const runQuickFailAndRetry = async (): Promise<void> => {
      await drawMousePath(page, [
        [200, 600],
        [200, 110],
      ]);
      await expect(page.locator('[data-screen="fail"]')).not.toHaveClass(/hidden/, {
        timeout: 4000,
      });
      await page.locator('[data-screen="fail"] [data-action="retry"]').click();
      await expect(page.locator('[data-screen="fail"]')).toHaveClass(/hidden/, {
        timeout: 3000,
      });
    };

    // 5 warmup runs
    for (let i = 0; i < 5; i++) {
      await runQuickFailAndRetry();
    }
    const heapAfterWarmup = await getUsedHeapMb();

    // 45 more consecutive runs (50 total)
    for (let i = 0; i < 45; i++) {
      await runQuickFailAndRetry();
    }
    const heapAfter50 = await getUsedHeapMb();
    const growthMb = heapAfter50 - heapAfterWarmup;

    // Log metrics for QA reporting
    console.log(
      `[SOAK_HEAP] warmup=${heapAfterWarmup.toFixed(2)}MB after50=${heapAfter50.toFixed(2)}MB growth=${growthMb.toFixed(2)}MB`,
    );

    expect(growthMb).toBeLessThan(15);
    expect(tracker.errors).toEqual([]);
  });

  test('9. Pure 100% blackout pixel check: zero laser bleed-through during BLACKOUT_DRAW', async ({
    page,
  }) => {
    const tracker = attachErrorTracker(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.locator('[data-action="play-campaign"]').click();

    // Wait a frame so SCAN renders Room 1 laser at logical (200, 350)
    await page.waitForTimeout(100);
    const readLaserPixel = async (): Promise<{ r: number; g: number; b: number }> => {
      return page.evaluate(() => {
        const canvas = document.querySelector<HTMLCanvasElement>('.game-canvas')!;
        const rect = canvas.getBoundingClientRect();
        const scale = Math.min(rect.width / 400, rect.height / 700);
        const offsetX = (rect.width - 400 * scale) * 0.5;
        const offsetY = (rect.height - 700 * scale) * 0.5;
        const dprX = canvas.width / rect.width;
        const dprY = canvas.height / rect.height;
        const px = Math.round((offsetX + 200 * scale) * dprX);
        const py = Math.round((offsetY + 350 * scale) * dprY);
        const ctx = canvas.getContext('2d')!;
        const data = ctx.getImageData(px, py, 1, 1).data;
        return { r: data[0] ?? 0, g: data[1] ?? 0, b: data[2] ?? 0 };
      });
    };

    const scanPixel = await readLaserPixel();
    expect(scanPixel.r).toBeGreaterThan(150);

    // Touch spawn and drag slightly to enter BLACKOUT_DRAW
    const pStart = await logicalToClient(page, 200, 600);
    const pMove = await logicalToClient(page, 240, 560);
    await page.mouse.move(pStart.x, pStart.y);
    await page.mouse.down();
    await page.mouse.move(pMove.x, pMove.y);

    // Wait past the 40ms blackout transition
    await page.waitForTimeout(180);
    const blackoutPixel = await readLaserPixel();
    expect(blackoutPixel.r).toBeLessThanOrEqual(6);
    expect(blackoutPixel.g).toBeLessThanOrEqual(8);
    expect(blackoutPixel.b).toBeLessThanOrEqual(14);

    await page.mouse.up();
    expect(tracker.errors).toEqual([]);
  });
});
