import { BALANCE } from './config/balance.config';
import { COSMETIC_VISUAL_META } from './config/cosmetics.data';
import { generateDailyVault } from './core/generator/daily-generator';
import { generateEndlessVault, getCampaignLevels } from './core/generator/level-generator';
import {
  applyRoomResultToSave,
  createSessionGoals,
  purchaseOrEquipCosmetic,
  updateSessionGoals,
} from './core/progression/progression-engine';
import {
  buildChallengeQuery,
  encodeGhostPath,
  parseChallengeQuery,
} from './core/share/ghost-codec';
import { SessionController } from './core/simulation/session-controller';
import type {
  GameState,
  LevelDefinition,
  SaveDataV1,
  SessionGoal,
  SimulationResult,
} from './core/types';
import { ProceduralAudio } from './engine/audio';
import { FeedbackController } from './engine/feedback';
import { HapticsController } from './engine/haptics';
import { InputController } from './engine/input';
import { FixedTimestepLoop } from './engine/loop';
import { ParticlePool } from './engine/particles';
import { GameRenderer } from './engine/renderer';
import { I18nManager, type LocaleCode } from './i18n/i18n';
import { LocalAnalyticsAdapter } from './services/analytics.adapter';
import { LocalCrashReporter } from './services/crash.adapter';
import { LocalMonetizationAdapter } from './services/monetization.adapter';
import {
  copyTextToClipboard,
  renderBlueprintCardCanvas,
  shareOrDownloadBlueprint,
} from './services/share.adapter';
import { SaveManager } from './services/storage.adapter';
import { LocalTimeService } from './services/time.adapter';
import { ChaptersModalView } from './ui/chapters-modal';
import { ErrorBoundaryView } from './ui/error-boundary';
import { GearModalView } from './ui/gear-modal';
import { HudView } from './ui/hud-view';
import { MenuView } from './ui/menu-view';
import { ResultsView } from './ui/results-view';
import { SettingsModalView } from './ui/settings-modal';
import { buildShellMarkup } from './ui/shell-template';

function requireEl<T extends Element>(root: ParentNode, selector: string): T {
  const el = root.querySelector<T>(selector);
  if (!el) {
    throw new Error(`Missing DOM element: ${selector}`);
  }
  return el;
}

export class GameApp {
  private readonly root: HTMLElement;
  private readonly campaignLevels: readonly LevelDefinition[];
  private readonly timeService: LocalTimeService;
  private readonly saveManager: SaveManager;
  private readonly i18n: I18nManager;
  private readonly analytics: LocalAnalyticsAdapter;
  private readonly crashReporter: LocalCrashReporter;
  private readonly monetization: LocalMonetizationAdapter;

  private readonly renderer: GameRenderer;
  private readonly particles: ParticlePool;
  private readonly feedback: FeedbackController;
  private readonly audio: ProceduralAudio;
  private readonly haptics: HapticsController;
  private readonly session: SessionController;
  private readonly input: InputController;
  private readonly loop: FixedTimestepLoop;

  private readonly hudView: HudView;
  private readonly menuView: MenuView;
  private readonly chaptersModal: ChaptersModalView;
  private readonly gearModal: GearModalView;
  private readonly resultsView: ResultsView;
  private readonly settingsModal: SettingsModalView;
  private readonly errorBoundary: ErrorBoundaryView;

  private saveData: SaveDataV1;
  private sessionGoals: SessionGoal[];
  private selectedChapter = 1;
  private activeMenuSubScreen: 'none' | 'chapters' | 'gear' | 'settings' = 'none';
  private activeGearTab: 'cosmetics' | 'trophies' = 'cosmetics';
  private endlessRunSeed: number;
  private endlessClearedInRun = 0;
  private endlessLootBank = 0;
  private endlessPendingExtract = false;
  private lastViewportSize: { width: number; height: number };

  private retryUnlockTimer: number | null = null;
  private toastTimer: number | null = null;
  private drawSparkCounter = 0;
  private disposed = false;

  // Cached DOM references
  private readonly canvas: HTMLCanvasElement;
  private readonly btnSound: HTMLButtonElement;
  private readonly btnHaptics: HTMLButtonElement;
  private readonly btnPause: HTMLButtonElement;

  private readonly screenMenu: HTMLElement;
  private readonly screenChapters: HTMLElement;
  private readonly screenGear: HTMLElement;
  private readonly screenSettings: HTMLElement;
  private readonly screenPause: HTMLElement;
  private readonly screenFail: HTMLElement;
  private readonly screenClear: HTMLElement;
  private readonly screenEndlessChoice: HTMLElement;

  private readonly toastEl: HTMLElement;

  constructor(root: HTMLElement) {
    this.root = root;
    this.campaignLevels = getCampaignLevels();
    this.timeService = new LocalTimeService();
    this.saveManager = new SaveManager(undefined, () => this.timeService.nowUtcMs());
    this.saveData = this.saveManager.load();

    // Respect OS reduced-motion preference on first fresh profile
    if (
      this.saveData.stats.totalRoomsCleared === 0 &&
      this.saveData.stats.totalRuns === 0 &&
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches &&
      !this.saveData.settings.reducedMotion
    ) {
      this.saveData = {
        ...this.saveData,
        settings: { ...this.saveData.settings, reducedMotion: true },
      };
      this.saveManager.save(this.saveData);
    }

    this.i18n = new I18nManager(this.saveData.settings.language);
    this.i18n.applyToDocument();

    this.analytics = new LocalAnalyticsAdapter({
      initialConsent: this.saveData.settings.analyticsConsent,
      nowFn: () => this.timeService.nowUtcMs(),
    });
    this.crashReporter = new LocalCrashReporter({
      nowFn: () => this.timeService.nowUtcMs(),
    });
    this.monetization = new LocalMonetizationAdapter(false);

    this.sessionGoals = createSessionGoals(this.timeService.nowUtcMs() >>> 0);
    this.endlessRunSeed = this.timeService.nowUtcMs() >>> 0;
    this.lastViewportSize = {
      width: typeof window !== 'undefined' ? window.innerWidth : 400,
      height: typeof window !== 'undefined' ? window.innerHeight : 700,
    };

    this.root.innerHTML = buildShellMarkup();

    this.canvas = requireEl<HTMLCanvasElement>(root, '.game-canvas');
    this.btnSound = requireEl<HTMLButtonElement>(root, '[data-btn-sound]');
    this.btnHaptics = requireEl<HTMLButtonElement>(root, '[data-btn-haptics]');
    this.btnPause = requireEl<HTMLButtonElement>(root, '[data-btn-pause]');

    this.screenMenu = requireEl<HTMLElement>(root, '[data-screen="menu"]');
    this.screenChapters = requireEl<HTMLElement>(root, '[data-screen="chapters"]');
    this.screenGear = requireEl<HTMLElement>(root, '[data-screen="gear"]');
    this.screenSettings = requireEl<HTMLElement>(root, '[data-screen="settings"]');
    this.screenPause = requireEl<HTMLElement>(root, '[data-screen="pause"]');
    this.screenFail = requireEl<HTMLElement>(root, '[data-screen="fail"]');
    this.screenClear = requireEl<HTMLElement>(root, '[data-screen="clear"]');
    this.screenEndlessChoice = requireEl<HTMLElement>(root, '[data-screen="endless-choice"]');
    this.toastEl = requireEl<HTMLElement>(root, '[data-toast]');

    this.hudView = new HudView(root);
    this.menuView = new MenuView(root);
    this.chaptersModal = new ChaptersModalView(root);
    this.gearModal = new GearModalView(root);
    this.resultsView = new ResultsView(root);
    this.settingsModal = new SettingsModalView(this.screenSettings);
    this.errorBoundary = new ErrorBoundaryView(
      requireEl<HTMLElement>(root, '[data-system-banner]'),
    );
    this.errorBoundary.setDegradedStorage(this.saveManager.isDegradedMode());
    this.errorBoundary.render(this.i18n);

    this.renderer = new GameRenderer(this.canvas);
    this.particles = new ParticlePool();
    this.feedback = new FeedbackController();
    this.audio = new ProceduralAudio();
    this.haptics = new HapticsController();

    this.applySettingsToSubsystems();

    this.session = new SessionController(this.campaignLevels, {
      onStateChange: (from, to) => this.handleStateTransition(from, to),
      onPeekFlash: () => {
        this.audio.playPeekFlash();
        this.haptics.peek();
        this.feedback.setBlackout(false);
        this.feedback.pulseZoom(0.01);
        this.feedback.triggerFlash('#7df9ff', 0.25);
      },
      onDrawSample: (pt) => {
        this.audio.playDrawTick();
        this.drawSparkCounter += 1;
        if (this.drawSparkCounter % 3 === 0) {
          const vel = this.input.getLastVelocity();
          const sparkColor =
            COSMETIC_VISUAL_META[this.saveData.cosmetics.equippedTrailId]?.sparkColor ?? '#7df9ff';
          this.particles.spawnDrawSpark(pt, vel.x, vel.y, sparkColor);
        }
      },
      onPortalDrawWarp: (_id, from, to) => {
        this.audio.playPortalWarp();
        this.particles.spawnPortalRing(from, false);
        this.particles.spawnPortalRing(to, true);
        this.feedback.pulseZoom(0.014);
        this.haptics.portal();
      },
      onSwitchTriggered: (_id, pos) => {
        this.audio.playSwitchUnlock();
        this.particles.spawnSwitchBurst(pos);
        this.feedback.pulseZoom(0.012);
        this.particles.spawnPopup(pos.x, pos.y - 16, 'UNLOCKED', '#34d399', 0.95);
        this.haptics.switchUnlock();
      },
      onPortalWarp: (_id, from, to) => {
        this.audio.playPortalWarp();
        this.particles.spawnPortalRing(from, false);
        this.particles.spawnPortalRing(to, true);
        this.feedback.pulseZoom(0.016);
        this.haptics.portal();
      },
      onDiamondCollected: (_id, pos, count) => {
        this.particles.spawnDiamondBurst(pos);
        this.feedback.pulseZoom(0.01);
        this.audio.playDiamond(count - 1);
        this.haptics.diamond();
      },
      onGraze: (event) => {
        const cfg = BALANCE.graze[event.tier];
        const snap = this.session.getSnapshot();
        const dx = snap.thiefPos.x - event.point.x;
        const dy = snap.thiefPos.y - event.point.y;
        this.particles.spawnGrazeSparks(event.point, event.tier, dx, dy);

        const trauma = event.tier === 'PHANTOM' ? 0.68 : event.tier === 'RAZOR' ? 0.45 : 0.24;
        this.feedback.addDirectionalImpact(dx, dy, trauma);
        this.feedback.pulseZoom(
          event.tier === 'PHANTOM' ? 0.018 : event.tier === 'RAZOR' ? 0.01 : 0.004,
        );

        const hitstopMs =
          event.tier === 'PHANTOM'
            ? cfg.hitstopMs
            : event.tier === 'RAZOR'
              ? cfg.hitstopMs
              : 14;
        if (hitstopMs > 0 && !this.saveData.settings.reducedMotion) {
          this.loop.triggerHitstop(hitstopMs);
        }
        if (event.tier === 'PHANTOM') {
          this.feedback.triggerFlash('#ffd166', 0.22);
        } else if (event.tier === 'RAZOR') {
          this.feedback.triggerFlash('#00f5d4', 0.12);
        }
        this.audio.playGraze(event.tier, snap.grazeEvents.length);
        this.haptics.graze(event.tier);
      },
      onSimulationComplete: (result) => this.handleSimulationComplete(result),
    });

    this.input = new InputController(this.canvas, {
      onPointerDown: (pos) => {
        this.audio.unlock();
        this.session.handlePointerDown(pos);
      },
      onPointerMove: (pos) => {
        this.session.handlePointerMove(pos);
      },
      onPointerUp: () => {
        this.session.handlePointerUp();
      },
      onPointerCancel: () => {
        if (this.session.getState() === 'BLACKOUT_DRAW') {
          this.session.pause();
          this.syncOverlays();
        } else {
          this.session.handlePointerUp();
        }
      },
      onShortcutRetry: () => {
        const state = this.session.getState();
        if (state === 'RUN_FAILED' || state === 'SCAN' || state === 'ROOM_CLEAR') {
          this.triggerInstantRetry();
        }
      },
      onShortcutPauseToggle: () => {
        const state = this.session.getState();
        if (state === 'PAUSED') {
          this.session.resume();
        } else {
          this.session.pause();
        }
        this.syncOverlays();
      },
      onShortcutMuteToggle: () => this.toggleSound(),
    });
    this.input.setViewportTransform(this.renderer.getViewportTransform());

    this.loop = new FixedTimestepLoop({
      onFixedStep: (dtSec) => this.session.stepFixed(dtSec),
      onRender: (frameDtSec) => {
        this.particles.update(frameDtSec);
        const snap = this.session.getSnapshot();
        this.updateDiegeticAndCamera(snap);
        const fb = this.feedback.update(frameDtSec);
        this.renderer.render(
          snap,
          fb,
          this.particles,
          this.input.getTouchDebugIndicator(),
          frameDtSec,
        );
        this.hudView.sync(snap, this.i18n);
      },
    });

    this.bindEvents();
    this.crashReporter.attachGlobalHandlers(() => {
      this.errorBoundary.setRecoveredError(true);
      this.errorBoundary.render(this.i18n);
    });

    // Load incoming Ghost Challenge if present in URL
    const incoming = parseChallengeQuery(window.location.search);
    if (incoming) {
      if (incoming.mode === 'daily' && incoming.date) {
        const dailyRooms = generateDailyVault(incoming.date);
        this.session.loadLevels(dailyRooms, {
          mode: 'CHALLENGE',
          lives: 3,
          ghostPath: incoming.ghostPath,
        });
        this.session.startRun(0);
      } else {
        const roomIdx = incoming.room ?? 0;
        this.session.loadLevels(this.campaignLevels, {
          mode: 'CHALLENGE',
          startIndex: roomIdx,
          ghostPath: incoming.ghostPath,
        });
        this.session.startRun(roomIdx);
      }
      this.showToast(this.i18n.t('toast.ghostLoaded'));
    }

    const loadNotice = this.saveManager.getLastLoadNotice();
    if (loadNotice) {
      this.showToast(loadNotice);
    }

    this.analytics.track('session_start', { lang: this.saveData.settings.language });
    this.applyLocalizedStaticLabels();
    this.syncOverlays();
    this.loop.start();
  }

  public getCrashReporter(): LocalCrashReporter {
    return this.crashReporter;
  }

  public getAnalytics(): LocalAnalyticsAdapter {
    return this.analytics;
  }

  public getMonetization(): LocalMonetizationAdapter {
    return this.monetization;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    if (this.retryUnlockTimer !== null) window.clearTimeout(this.retryUnlockTimer);
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);

    this.loop.dispose();
    this.input.dispose();
    this.audio.dispose();
    this.crashReporter.detach();

    this.root.removeEventListener('click', this.handleRootClick);
    this.btnSound.removeEventListener('click', this.handleSoundClick);
    this.btnHaptics.removeEventListener('click', this.handleHapticsClick);
    this.btnPause.removeEventListener('click', this.handlePauseClick);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('online', this.handleNetworkChange);
    window.removeEventListener('offline', this.handleNetworkChange);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private bindEvents(): void {
    this.btnSound.addEventListener('click', this.handleSoundClick);
    this.btnHaptics.addEventListener('click', this.handleHapticsClick);
    this.btnPause.addEventListener('click', this.handlePauseClick);
    this.root.addEventListener('click', this.handleRootClick);
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('online', this.handleNetworkChange);
    window.addEventListener('offline', this.handleNetworkChange);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
  }

  private readonly handleSoundClick = (): void => {
    this.audio.unlock();
    this.toggleSound();
    this.audio.playUiClick();
  };

  private readonly handleHapticsClick = (): void => {
    this.audio.unlock();
    this.toggleHaptics();
    this.audio.playUiClick();
  };

  private readonly handlePauseClick = (): void => {
    this.audio.unlock();
    this.audio.playUiClick();
    this.session.pause();
    this.syncOverlays();
  };

  private readonly handleResize = (): void => {
    const newW = window.innerWidth;
    const newH = window.innerHeight;
    const orientationOrMajorChange =
      Math.abs(newW - this.lastViewportSize.width) > 120 ||
      Math.abs(newH - this.lastViewportSize.height) > 120;
    this.lastViewportSize = { width: newW, height: newH };

    const state = this.session.getState();
    if (
      orientationOrMajorChange &&
      (state === 'BLACKOUT_DRAW' || state === 'PEEK_FLASH' || state === 'PAUSED')
    ) {
      this.input.resetActivePointer();
      if (state !== 'PAUSED') {
        this.session.pause();
      }
      this.showToast(this.i18n.t('toast.resizePaused'));
      this.syncOverlays();
    }

    this.input.setViewportTransform(this.renderer.resize());
  };

  private readonly handleNetworkChange = (): void => {
    this.errorBoundary.setOffline(!navigator.onLine);
    this.errorBoundary.render(this.i18n);
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.input.resetActivePointer();
      const prevState = this.session.getState();
      this.session.pause();
      this.audio.setSuspendedForBackground(true);
      this.loop.setPausedForBackground(true);
      if (prevState !== 'MENU') {
        this.saveManager.save(this.saveData);
      }
      this.syncOverlays();
    } else {
      this.audio.setSuspendedForBackground(false);
      this.loop.setPausedForBackground(false);
    }
  };

  private readonly handleRootClick = async (e: Event): Promise<void> => {
    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('button');
    if (!target || (target as HTMLButtonElement).disabled) return;

    this.audio.unlock();
    this.audio.playUiClick();
    this.haptics.tap();

    if (this.errorBoundary.handleClick(target, this.i18n)) {
      return;
    }

    if (
      this.settingsModal.handleClick(target, this.saveData, this.i18n, {
        onLanguageChange: (lang) => this.changeLanguage(lang),
        onToggleSetting: (key) => this.toggleSetting(key),
        onResetConfirmed: () => this.resetAllProgress(),
        onClose: () => {
          this.activeMenuSubScreen = 'none';
          this.syncOverlays();
        },
      })
    ) {
      return;
    }

    const chapterAttr = target.dataset.selectChapter;
    if (chapterAttr) {
      this.selectedChapter = Number(chapterAttr);
      this.renderChaptersModal();
      return;
    }

    const launchRoomAttr = target.dataset.launchRoom;
    if (launchRoomAttr) {
      const idx = Number(launchRoomAttr);
      this.activeMenuSubScreen = 'none';
      this.session.loadLevels(this.campaignLevels, { mode: 'CAMPAIGN', startIndex: idx });
      this.session.startRun(idx);
      this.analytics.track('vault_start', { mode: 'CAMPAIGN', room: idx });
      this.syncOverlays();
      return;
    }

    const gearTabAttr = target.dataset.gearTab;
    if (gearTabAttr === 'cosmetics' || gearTabAttr === 'trophies') {
      this.activeGearTab = gearTabAttr;
      this.renderGearModal();
      return;
    }

    const cosmeticId = target.dataset.cosmeticId;
    if (cosmeticId) {
      const res = purchaseOrEquipCosmetic(this.saveData, cosmeticId);
      if (res.success) {
        this.saveData = res.nextSave;
        this.saveManager.save(this.saveData);
        this.applySettingsToSubsystems();
        this.analytics.track('cosmetic_unlock', { cosmeticId });
        this.renderGearModal();
      } else {
        this.showToast(this.i18n.t('toast.notEnoughDiamonds'));
      }
      return;
    }

    const action = target.dataset.action;
    if (!action) return;

    if (action === 'play-campaign') {
      const startIdx = Math.min(
        this.saveData.progression.highestUnlockedRoomIndex,
        this.campaignLevels.length - 1,
      );
      this.session.loadLevels(this.campaignLevels, { mode: 'CAMPAIGN', startIndex: startIdx });
      this.session.startRun(startIdx);
      this.analytics.track('vault_start', { mode: 'CAMPAIGN', room: startIdx });
    } else if (action === 'open-chapters') {
      this.activeMenuSubScreen = 'chapters';
    } else if (action === 'open-gear') {
      this.activeMenuSubScreen = 'gear';
    } else if (action === 'open-settings') {
      this.settingsModal.resetConfirmationState();
      this.activeMenuSubScreen = 'settings';
    } else if (action === 'close-modal') {
      this.activeMenuSubScreen = 'none';
    } else if (action === 'play-daily') {
      const todayUtc = this.timeService.getTodayUtcDate();
      const dailyRooms = generateDailyVault(todayUtc);
      this.session.loadLevels(dailyRooms, { mode: 'DAILY', lives: 3 });
      this.session.startRun(0);
      this.analytics.track('vault_start', { mode: 'DAILY' });
    } else if (action === 'play-endless') {
      this.startEndlessRun();
      this.analytics.track('vault_start', { mode: 'ENDLESS' });
    } else if (action === 'activate-assist') {
      this.session.retryCurrentRoom();
      if (this.session.activateAssist()) {
        this.analytics.track('assist_used', { room: this.session.getCurrentLevel().id });
        this.showToast(this.i18n.t('toast.assistActive'));
      }
    } else if (action === 'endless-extract') {
      this.endlessPendingExtract = false;
      const loot = this.endlessLootBank;
      this.saveData = {
        ...this.saveData,
        progression: {
          ...this.saveData.progression,
          diamondsBalance: this.saveData.progression.diamondsBalance + loot,
        },
      };
      this.showToast(this.i18n.t('toast.extracted', { loot }));
      this.analytics.track('endless_extract', { loot, rooms: this.endlessClearedInRun });
      this.endlessLootBank = 0;
      this.saveManager.save(this.saveData);
      this.session.returnToMenu();
    } else if (action === 'endless-deeper') {
      this.endlessPendingExtract = false;
      const nextDepth = this.endlessClearedInRun;
      this.session.appendEndlessLevels([
        generateEndlessVault(nextDepth, this.endlessRunSeed),
        generateEndlessVault(nextDepth + 1, this.endlessRunSeed),
        generateEndlessVault(nextDepth + 2, this.endlessRunSeed),
      ]);
      this.session.advanceNextRoom();
    } else if (action === 'resume') {
      this.session.resume();
    } else if (action === 'retry') {
      this.triggerInstantRetry();
      return;
    } else if (action === 'next') {
      const hasNext = this.session.advanceNextRoom();
      if (!hasNext) {
        if (this.session.getMode() === 'DAILY') {
          this.session.loadLevels(generateDailyVault(this.timeService.getTodayUtcDate()), {
            mode: 'DAILY',
            lives: 3,
          });
          this.session.startRun(0);
        } else {
          this.session.startRun(0);
        }
      }
    } else if (action === 'share-card') {
      const snap = this.session.getSnapshot();
      if (snap.lastResult) {
        const cardCanvas = renderBlueprintCardCanvas(
          snap.level,
          snap.strokePoints,
          snap.lastResult,
          {
            title: `${snap.mode} • ${snap.level.id.toUpperCase()}`,
            rankBadge: snap.lastResult.isPhantomRank
              ? 'PHANTOM'
              : '★'.repeat(snap.lastResult.stars),
            subtitle: this.timeService.getTodayUtcDate(),
            accentColor: '#00f5d4',
          },
        );
        const outcome = await shareOrDownloadBlueprint(
          cardCanvas,
          `darkline-${snap.level.id}.png`,
          `I scored ${snap.lastResult.scoreBreakdown.total} on DARKLINE!`,
        );
        this.showToast(
          outcome === 'shared'
            ? this.i18n.t('toast.blueprintShared')
            : this.i18n.t('toast.blueprintDownloaded'),
        );
      }
    } else if (action === 'copy-ghost') {
      const snap = this.session.getSnapshot();
      const encoded = encodeGhostPath(snap.strokePoints);
      const query = buildChallengeQuery({
        mode: snap.mode === 'DAILY' ? 'daily' : 'campaign',
        date: snap.mode === 'DAILY' ? this.timeService.getTodayUtcDate() : undefined,
        room: snap.mode === 'DAILY' ? undefined : snap.levelIndex,
        ghostEncoded: encoded,
      });
      const shareUrl = `${window.location.origin}${window.location.pathname}${query}`;
      const copied = await copyTextToClipboard(shareUrl);
      this.showToast(
        copied
          ? this.i18n.t('toast.ghostCopied')
          : this.i18n.t('toast.ghostReady', { len: encoded.length }),
      );
    } else if (action === 'menu') {
      this.particles.clear();
      this.feedback.reset();
      this.input.resetActivePointer();
      this.endlessPendingExtract = false;
      this.activeMenuSubScreen = 'none';
      this.session.returnToMenu();
    }

    this.syncOverlays();
  };

  private updateDiegeticAndCamera(snap: ReturnType<SessionController['getSnapshot']>): void {
    if (snap.state === 'PLAYBACK') {
      const leadX = (200 - snap.thiefPos.x) * 0.045;
      const leadY = (350 - snap.thiefPos.y) * 0.032;
      const comboZoom = Math.min(0.016, snap.grazeEvents.length * 0.005);
      this.feedback.setCameraTarget(leadX, leadY, 1.012 + comboZoom);
      this.feedback.setDiegeticTension(
        snap.grazeEvents.length >= 2 ? '#ffd166' : '#00f5d4',
        snap.grazeEvents.length >= 2 ? 0.22 : 0.1,
      );
      this.audio.setAmbientTension(0.45 + Math.min(0.55, snap.grazeEvents.length * 0.18), false);
      return;
    }

    if (snap.state === 'ROOM_CLEAR') {
      this.feedback.setCameraTarget(0, 0, 1.022);
      this.feedback.setDiegeticTension('#00f5d4', 0.24);
      this.audio.setAmbientTension(0.35, false);
      return;
    }

    if (snap.state === 'RUN_FAILED') {
      this.feedback.setCameraTarget(0, 0, 0.99);
      this.feedback.setDiegeticTension('#ff3366', 0.3);
      this.audio.setAmbientTension(0.15, false);
      return;
    }

    // SCAN, BLACKOUT_DRAW, PEEK_FLASH, MENU keep exact 1:1 coordinate framing
    this.feedback.setCameraTarget(0, 0, 1);
    if (snap.state === 'BLACKOUT_DRAW' || snap.state === 'PEEK_FLASH') {
      this.audio.setAmbientTension(0.2, snap.state === 'BLACKOUT_DRAW');
    } else if (snap.state === 'SCAN') {
      this.audio.setAmbientTension(Math.max(0, Math.min(0.85, (1 - snap.fuseRatio) * 0.85)), false);
    } else {
      this.audio.setAmbientTension(0.05, false);
    }

    if (snap.state === 'SCAN' && snap.fuseRatio < 0.28) {
      const urgency = (0.28 - snap.fuseRatio) / 0.28;
      this.feedback.setDiegeticTension('#ff4d6d', 0.12 + urgency * 0.22);
    } else {
      this.feedback.setDiegeticTension(null, 0);
    }
  }

  private handleStateTransition(from: GameState, to: GameState): void {
    if (to === 'BLACKOUT_DRAW') {
      this.drawSparkCounter = 0;
      this.feedback.setBlackout(true);
      this.audio.playBlackoutOff();
      if (from === 'SCAN') {
        this.haptics.drawStart();
      } else {
        this.haptics.blackout();
      }
    } else if (to === 'PLAYBACK') {
      this.feedback.setBlackout(false);
      this.audio.playLightsOn();
    } else if (to === 'SCAN') {
      this.particles.clear();
      this.feedback.reset();
    }
    this.syncOverlays();
  }

  private handleSimulationComplete(result: SimulationResult): void {
    const snap = this.session.getSnapshot();
    const mode = snap.mode;
    const nowMs = this.timeService.nowUtcMs();

    const applied = applyRoomResultToSave(
      this.saveData,
      snap.level.id,
      snap.levelIndex,
      result,
      mode,
      snap.usedPeekInRoom,
      nowMs,
    );
    this.saveData = applied.nextSave;

    const goalRes = updateSessionGoals(this.sessionGoals, result);
    this.sessionGoals = goalRes.goals;
    if (goalRes.bonusDiamonds > 0) {
      this.saveData = {
        ...this.saveData,
        progression: {
          ...this.saveData.progression,
          diamondsBalance: this.saveData.progression.diamondsBalance + goalRes.bonusDiamonds,
        },
      };
    }

    if (result.status === 'CLEARED') {
      this.particles.spawnVaultClear(snap.level.exit);
      this.feedback.pulseZoom(0.02);
      if (!this.saveData.settings.reducedMotion) {
        this.loop.triggerHitstop(32);
      }
      this.feedback.triggerFlash('#00f5d4', 0.24);
      this.audio.playRoomClear();
      this.haptics.clear();

      this.analytics.track('vault_clear', {
        mode,
        room: snap.level.id,
        stars: result.stars,
        phantom: result.isPhantomRank,
      });

      if (mode === 'ENDLESS') {
        this.endlessClearedInRun += 1;
        this.endlessLootBank += 2 + result.collectedDiamondIds.length;
        if (this.endlessClearedInRun > this.saveData.progression.endlessBestRooms) {
          this.saveData = {
            ...this.saveData,
            progression: {
              ...this.saveData.progression,
              endlessBestRooms: this.endlessClearedInRun,
              endlessBestScore: Math.max(
                this.saveData.progression.endlessBestScore,
                snap.totalRunScore,
              ),
            },
          };
        }
        if (this.endlessClearedInRun % 3 === 0) {
          this.endlessPendingExtract = true;
        }
      }

      if (mode === 'DAILY' && snap.levelIndex + 1 >= snap.totalLevels) {
        const dailyRes = this.timeService.applyDailyCompletion(this.saveData.daily, nowMs);
        this.saveData = {
          ...this.saveData,
          daily: dailyRes.nextDaily,
          progression: {
            ...this.saveData.progression,
            diamondsBalance: this.saveData.progression.diamondsBalance + 10,
          },
          stats: {
            ...this.saveData.stats,
            dailyCompletions: this.saveData.stats.dailyCompletions + 1,
          },
        };
        this.analytics.track('daily_complete', { streak: dailyRes.nextDaily.currentStreak });
        if (dailyRes.shieldUsed) this.showToast(this.i18n.t('toast.shieldUsed'));
        else if (dailyRes.shieldEarned) this.showToast(this.i18n.t('toast.shieldEarned'));
      }

      if (applied.newlyUnlockedAchievements.length > 0) {
        const firstId = applied.newlyUnlockedAchievements[0];
        if (firstId) {
          this.showToast(
            this.i18n.t('toast.achievement', { title: this.i18n.t(`ach.${firstId}.title`) }),
          );
        }
      } else if (goalRes.newlyClaimed.length > 0) {
        this.showToast(this.i18n.t('toast.goalComplete', { diamonds: goalRes.bonusDiamonds }));
      }
    } else {
      if (result.failPoint) {
        this.particles.spawnZapFailure(result.failPoint);
        const dx = snap.level.spawn.x - result.failPoint.x;
        const dy = snap.level.spawn.y - result.failPoint.y;
        this.feedback.addDirectionalImpact(dx, dy, 0.92);
      } else {
        this.feedback.addShake(9);
      }
      this.feedback.pulseZoom(-0.016);
      if (!this.saveData.settings.reducedMotion) {
        this.loop.triggerHitstop(42);
      }
      this.feedback.triggerFlash('#ff3366', 0.35);
      this.audio.playFailZap();
      this.haptics.fail();

      this.analytics.track('vault_fail', {
        mode,
        room: snap.level.id,
        reason: result.status,
      });

      if (mode === 'ENDLESS' && snap.livesRemaining <= 0 && this.endlessLootBank > 0) {
        const penaltyLost = Math.floor(this.endlessLootBank / 2);
        const kept = this.endlessLootBank - penaltyLost;
        this.saveData = {
          ...this.saveData,
          progression: {
            ...this.saveData.progression,
            diamondsBalance: this.saveData.progression.diamondsBalance + kept,
          },
        };
        this.endlessLootBank = 0;
      }
    }

    this.saveManager.save(this.saveData);
    this.syncOverlays();
  }

  private triggerInstantRetry(): void {
    if (this.retryUnlockTimer !== null) {
      window.clearTimeout(this.retryUnlockTimer);
      this.retryUnlockTimer = null;
    }
    this.input.resetActivePointer();
    this.audio.playUiClick();
    this.haptics.retry();
    this.analytics.track('vault_retry', { room: this.session.getCurrentLevel().id });
    if (this.session.getMode() === 'ENDLESS' && this.session.getSnapshot().livesRemaining <= 0) {
      this.startEndlessRun();
    } else {
      this.session.retryCurrentRoom();
    }
    this.feedback.triggerResetPulse('#00f5d4');
    this.syncOverlays();
  }

  private startEndlessRun(): void {
    this.endlessRunSeed = this.timeService.nowUtcMs() >>> 0;
    this.endlessClearedInRun = 0;
    this.endlessLootBank = 0;
    this.endlessPendingExtract = false;
    const initial = [
      generateEndlessVault(0, this.endlessRunSeed),
      generateEndlessVault(1, this.endlessRunSeed),
      generateEndlessVault(2, this.endlessRunSeed),
    ];
    this.session.loadLevels(initial, { mode: 'ENDLESS', lives: 3 });
    this.session.startRun(0);
    this.syncOverlays();
  }

  private changeLanguage(lang: LocaleCode): void {
    this.i18n.setLocale(lang);
    this.i18n.applyToDocument();
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, language: lang },
    };
    this.saveManager.save(this.saveData);
    this.analytics.track('language_change', { lang });
    this.applyLocalizedStaticLabels();
    this.syncOverlays();
  }

  private toggleSetting(
    key:
      | 'sfxEnabled'
      | 'musicEnabled'
      | 'hapticsEnabled'
      | 'reducedMotion'
      | 'highContrastColorblind'
      | 'analyticsConsent',
  ): void {
    const nextVal = !this.saveData.settings[key];
    this.saveData = {
      ...this.saveData,
      settings: { ...this.saveData.settings, [key]: nextVal },
    };
    this.saveManager.save(this.saveData);
    this.applySettingsToSubsystems();
    this.syncOverlays();
  }

  private resetAllProgress(): void {
    this.analytics.track('progress_reset');
    this.saveData = this.saveManager.reset();
    this.sessionGoals = createSessionGoals(this.timeService.nowUtcMs() >>> 0);
    this.i18n.setLocale(this.saveData.settings.language);
    this.i18n.applyToDocument();
    this.applySettingsToSubsystems();
    this.applyLocalizedStaticLabels();
    this.activeMenuSubScreen = 'none';
    this.showToast(this.i18n.t('toast.progressReset'));
    this.syncOverlays();
  }

  private toggleSound(): void {
    this.toggleSetting('sfxEnabled');
  }

  private toggleHaptics(): void {
    this.toggleSetting('hapticsEnabled');
    if (this.saveData.settings.hapticsEnabled) this.haptics.tap();
  }

  private applySettingsToSubsystems(): void {
    const s = this.saveData.settings;
    this.audio.setEnabled(s.sfxEnabled);
    this.audio.setMusicEnabled(s.musicEnabled);
    this.haptics.setEnabled(s.hapticsEnabled);
    this.feedback.setReducedMotion(s.reducedMotion);
    this.analytics.setConsent(s.analyticsConsent);

    this.renderer.setCosmetics(
      this.saveData.cosmetics.equippedTrailId,
      this.saveData.cosmetics.equippedSkinId,
      this.saveData.cosmetics.equippedThemeId,
    );
    this.renderer.setAccessibility({
      highContrastColorblind: s.highContrastColorblind,
      reducedMotion: s.reducedMotion,
    });

    this.hudView.setAudioState(s.sfxEnabled, s.hapticsEnabled);
  }

  private applyLocalizedStaticLabels(): void {
    const elements = this.root.querySelectorAll<HTMLElement>('[data-i18n]');
    for (const el of elements) {
      const key = el.dataset.i18n;
      if (key) {
        el.textContent = this.i18n.t(key);
      }
    }
    this.hudView.applyLabels(this.i18n);
    this.errorBoundary.render(this.i18n);
  }

  private renderChaptersModal(): void {
    this.chaptersModal.render(
      this.selectedChapter,
      this.campaignLevels,
      this.saveData,
      this.i18n,
    );
  }

  private renderGearModal(): void {
    this.gearModal.render(
      this.activeGearTab,
      this.saveData,
      this.sessionGoals,
      this.i18n,
    );
  }

  private syncOverlays(): void {
    const snap = this.session.getSnapshot();
    const s = snap.state;
    const isMenu = s === 'MENU';

    this.screenMenu.classList.toggle('hidden', !isMenu || this.activeMenuSubScreen !== 'none');
    this.screenChapters.classList.toggle(
      'hidden',
      !isMenu || this.activeMenuSubScreen !== 'chapters',
    );
    this.screenGear.classList.toggle('hidden', !isMenu || this.activeMenuSubScreen !== 'gear');
    this.screenSettings.classList.toggle(
      'hidden',
      !isMenu || this.activeMenuSubScreen !== 'settings',
    );

    this.screenPause.classList.toggle('hidden', s !== 'PAUSED');
    this.screenFail.classList.toggle('hidden', s !== 'RUN_FAILED');
    this.screenClear.classList.toggle(
      'hidden',
      (s !== 'ROOM_CLEAR' && s !== 'RUN_VICTORY') || this.endlessPendingExtract,
    );
    this.screenEndlessChoice.classList.toggle('hidden', !this.endlessPendingExtract);

    this.hudView.setPausedDisabled(
      s === 'MENU' || s === 'RUN_FAILED' || s === 'ROOM_CLEAR' || s === 'RUN_VICTORY',
    );

    if (isMenu) {
      this.menuView.render(this.saveData, this.timeService.getTodayUtcDate(), this.i18n);
      if (this.activeMenuSubScreen === 'chapters') this.renderChaptersModal();
      if (this.activeMenuSubScreen === 'gear') this.renderGearModal();
      if (this.activeMenuSubScreen === 'settings') {
        this.settingsModal.render(this.saveData, this.i18n);
      }
    }

    if (s === 'RUN_FAILED') {
      this.resultsView.renderFail(snap, this.i18n);
    }

    if (this.endlessPendingExtract) {
      this.resultsView.renderEndlessChoice(this.endlessLootBank, this.endlessClearedInRun, this.i18n);
    }

    if ((s === 'ROOM_CLEAR' || s === 'RUN_VICTORY') && !this.endlessPendingExtract) {
      this.resultsView.renderClear(snap, s === 'RUN_VICTORY', this.i18n);
    }
  }

  private showToast(msg: string): void {
    this.toastEl.textContent = msg;
    this.toastEl.classList.remove('hidden');
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.classList.add('hidden');
      this.toastTimer = null;
    }, 2600);
  }
}
