import { describe, expect, it } from 'vitest';
import { ONBOARDING_LEVELS } from '../../src/config/onboarding.levels';
import { migrateSave } from '../../src/core/save/save-migrator';
import { createDefaultSave } from '../../src/core/save/save-schema';
import { SessionController } from '../../src/core/simulation/session-controller';
import { LocalAnalyticsAdapter } from '../../src/services/analytics.adapter';
import { LocalCrashReporter } from '../../src/services/crash.adapter';
import type { AnalyticsEvent } from '../../src/services/interfaces';
import { LocalMonetizationAdapter } from '../../src/services/monetization.adapter';

describe('Adapters, Privacy Consent & Campaign Dynamic Assist', () => {
  it('enforces Analytics consent gate and caps buffered events at 200', () => {
    const dispatched: AnalyticsEvent[] = [];
    const analytics = new LocalAnalyticsAdapter({
      initialConsent: false,
      transport: (ev) => dispatched.push(ev),
      nowFn: () => 1000,
    });

    analytics.track('session_start', { url: 'https://x.test?ghost=SECRET_TOKEN' });
    expect(dispatched).toHaveLength(0);
    expect(analytics.getBufferedEvents()[0]?.props?.url).toBe('https://x.test');

    analytics.setConsent(true);
    for (let i = 0; i < 210; i++) {
      analytics.track('vault_retry', { idx: i });
    }
    expect(dispatched.length).toBe(210);
    expect(analytics.getBufferedEvents().length).toBe(200);
  });

  it('captures errors safely without throwing even if external transport fails', () => {
    const reporter = new LocalCrashReporter({
      transport: () => {
        throw new Error('Network down');
      },
      nowFn: () => 2000,
    });

    expect(() =>
      reporter.reportError(new Error('Crash with ?ghost=abcdef123'), 'render'),
    ).not.toThrow();

    const entries = reporter.getCapturedErrors();
    expect(entries).toHaveLength(1);
    expect(entries[0]?.message).toContain('ghost=[REDACTED]');
  });

  it('isolates Monetization rewarded flash away from DAILY/ENDLESS/CHALLENGE modes', async () => {
    const mon = new LocalMonetizationAdapter(true);
    expect(mon.canOfferRewardedFlash('CAMPAIGN')).toBe(true);
    expect(mon.canOfferRewardedFlash('DAILY')).toBe(false);
    expect(mon.canOfferRewardedFlash('ENDLESS')).toBe(false);
    expect(mon.canOfferRewardedFlash('CHALLENGE')).toBe(false);

    const denied = await mon.requestRewardedFlash('DAILY');
    expect(denied.granted).toBe(false);
    const allowed = await mon.requestRewardedFlash('CAMPAIGN');
    expect(allowed.granted).toBe(true);
  });

  it('unlocks Campaign Dynamic Assist only after 4 consecutive fails and caps rank at 1 star', () => {
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1 || !room1.onboardingGuidePath) throw new Error('Missing Room 1');

    const ctrl = new SessionController([room1]);
    ctrl.startRun(0);

    for (let attempt = 0; attempt < 4; attempt++) {
      expect(ctrl.isAssistAvailable()).toBe(false);
      ctrl.handlePointerDown(room1.spawn);
      ctrl.handlePointerMove(room1.exit); // straight through center laser -> HIT_LASER
      for (let i = 0; i < 600; i++) {
        ctrl.stepFixed(1 / 120);
        if (ctrl.getState() !== 'PLAYBACK') break;
      }
      expect(ctrl.getState()).toBe('RUN_FAILED');
      if (attempt < 3) {
        ctrl.retryCurrentRoom();
      }
    }

    expect(ctrl.isAssistAvailable()).toBe(true);
    ctrl.retryCurrentRoom();
    expect(ctrl.activateAssist()).toBe(true);
    const snap = ctrl.getSnapshot();
    expect(snap.assistActive).toBe(true);
    expect(snap.assistHintPath?.length).toBeGreaterThanOrEqual(2);

    // Clear Room 1 while assist is active -> capped at 1 star and never Phantom
    ctrl.handlePointerDown(room1.spawn);
    for (const pt of room1.onboardingGuidePath.slice(1)) {
      ctrl.handlePointerMove(pt);
    }
    for (let i = 0; i < 600; i++) {
      ctrl.stepFixed(1 / 120);
      if (ctrl.getState() !== 'PLAYBACK') break;
    }
    expect(ctrl.getState()).toBe('ROOM_CLEAR');
    expect(ctrl.getSnapshot().lastResult?.stars).toBe(1);
    expect(ctrl.getSnapshot().lastResult?.isPhantomRank).toBe(false);
  });

  it('never enables Dynamic Assist in DAILY mode even after 4 fails', () => {
    const room1 = ONBOARDING_LEVELS[0];
    if (!room1) throw new Error('Missing Room 1');

    const ctrl = new SessionController([room1]);
    ctrl.loadLevels([room1], { mode: 'DAILY', lives: 5 });
    ctrl.startRun(0);

    for (let attempt = 0; attempt < 4; attempt++) {
      ctrl.handlePointerDown(room1.spawn);
      ctrl.handlePointerMove(room1.exit);
      for (let i = 0; i < 600; i++) {
        ctrl.stepFixed(1 / 120);
        if (ctrl.getState() !== 'PLAYBACK') break;
      }
      if (attempt < 3) ctrl.retryCurrentRoom();
    }

    expect(ctrl.isAssistAvailable()).toBe(false);
    expect(ctrl.activateAssist()).toBe(false);
  });

  it('defaults analyticsConsent to false cleanly when healing older v1 saves', () => {
    const def = createDefaultSave(1000);
    const withoutConsent = {
      schemaVersion: 1,
      checksum: '00000000',
      savedAtUtc: 1000,
      payload: {
        ...def,
        settings: {
          language: 'fa',
          sfxEnabled: true,
          musicEnabled: true,
          hapticsEnabled: true,
          reducedMotion: false,
          highContrastColorblind: false,
        },
      },
    };
    const migrated = migrateSave(withoutConsent, 1000);
    expect(migrated.data.settings.language).toBe('fa');
    expect(migrated.data.settings.analyticsConsent).toBe(false);
  });
});
