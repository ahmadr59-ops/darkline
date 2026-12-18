import { ACHIEVEMENTS } from './config/achievements.data';
import { BALANCE } from './config/balance.config';
import { CHAPTER_META } from './config/campaigns.data';
import { COSMETICS } from './config/cosmetics.data';
import { generateDailyVault } from './core/generator/daily-generator';
import { generateEndlessVault, getCampaignLevels } from './core/generator/level-generator';
import {
  applyRoomResultToSave,
  computeMasteryRank,
  countTotalCampaignStars,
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
import { ErrorBoundaryView } from './ui/error-boundary';
import { SettingsModalView } from './ui/settings-modal';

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
  private disposed = false;

  // Cached DOM references
  private readonly canvas: HTMLCanvasElement;
  private readonly hudRoom: HTMLElement;
  private readonly hudCharges: HTMLElement;
  private readonly hudLives: HTMLElement;
  private readonly fuseWrap: HTMLElement;
  private readonly fuseFill: HTMLElement;
  private readonly fuseMult: HTMLElement;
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

  private readonly menuStats: HTMLElement;
  private readonly btnDaily: HTMLButtonElement;
  private readonly btnEndless: HTMLButtonElement;
  private readonly chapterTabs: HTMLElement;
  private readonly vaultGrid: HTMLElement;
  private readonly gearRank: HTMLElement;
  private readonly gearList: HTMLElement;

  private readonly failTitle: HTMLElement;
  private readonly failSub: HTMLElement;
  private readonly btnAssist: HTMLButtonElement;
  private readonly clearTitle: HTMLElement;
  private readonly clearStars: HTMLElement;
  private readonly phantomBadge: HTMLElement;
  private readonly scoreLines: HTMLElement;
  private readonly nextBtn: HTMLButtonElement;
  private readonly endlessSummary: HTMLElement;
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

    this.renderShellMarkup();

    this.canvas = requireEl<HTMLCanvasElement>(root, '.game-canvas');
    this.hudRoom = requireEl<HTMLElement>(root, '[data-hud-room]');
    this.hudCharges = requireEl<HTMLElement>(root, '[data-hud-charges]');
    this.hudLives = requireEl<HTMLElement>(root, '[data-hud-lives]');
    this.fuseWrap = requireEl<HTMLElement>(root, '[data-fuse-wrap]');
    this.fuseFill = requireEl<HTMLElement>(root, '[data-fuse-fill]');
    this.fuseMult = requireEl<HTMLElement>(root, '[data-fuse-mult]');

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

    this.menuStats = requireEl<HTMLElement>(root, '[data-menu-stats]');
    this.btnDaily = requireEl<HTMLButtonElement>(root, '[data-action="play-daily"]');
    this.btnEndless = requireEl<HTMLButtonElement>(root, '[data-action="play-endless"]');
    this.chapterTabs = requireEl<HTMLElement>(root, '[data-chapter-tabs]');
    this.vaultGrid = requireEl<HTMLElement>(root, '[data-vault-grid]');
    this.gearRank = requireEl<HTMLElement>(root, '[data-gear-rank]');
    this.gearList = requireEl<HTMLElement>(root, '[data-gear-list]');

    this.failTitle = requireEl<HTMLElement>(root, '[data-fail-title]');
    this.failSub = requireEl<HTMLElement>(root, '[data-fail-sub]');
    this.btnAssist = requireEl<HTMLButtonElement>(root, '[data-action="activate-assist"]');
    this.clearTitle = requireEl<HTMLElement>(root, '[data-clear-title]');
    this.clearStars = requireEl<HTMLElement>(root, '[data-clear-stars]');
    this.phantomBadge = requireEl<HTMLElement>(root, '[data-phantom-badge]');
    this.scoreLines = requireEl<HTMLElement>(root, '[data-score-lines]');
    this.nextBtn = requireEl<HTMLButtonElement>(root, '[data-action="next"]');
    this.endlessSummary = requireEl<HTMLElement>(root, '[data-endless-summary]');
    this.toastEl = requireEl<HTMLElement>(root, '[data-toast]');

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
        this.haptics.tap();
        this.feedback.setBlackout(false);
        this.feedback.triggerFlash('#7df9ff', 0.25);
      },
      onDrawSample: () => this.audio.playDrawTick(),
      onPortalDrawWarp: (_id, from, to) => {
        this.audio.playPortalWarp();
        this.particles.spawnVaultClear(from);
        this.particles.spawnVaultClear(to);
        this.haptics.tap();
      },
      onSwitchTriggered: (_id, pos) => {
        this.audio.playSwitchUnlock();
        this.particles.spawnDiamondBurst(pos);
        this.particles.spawnPopup(pos.x, pos.y - 16, 'UNLOCKED', '#34d399', 0.95);
        this.haptics.tap();
      },
      onPortalWarp: (_id, from, to) => {
        this.audio.playPortalWarp();
        this.particles.spawnVaultClear(from);
        this.particles.spawnVaultClear(to);
      },
      onDiamondCollected: (_id, pos, count) => {
        this.particles.spawnDiamondBurst(pos);
        this.audio.playDiamond(count - 1);
        this.haptics.diamond();
      },
      onGraze: (event) => {
        const cfg = BALANCE.graze[event.tier];
        this.particles.spawnGrazeSparks(event.point, event.tier);
        this.feedback.addShake(cfg.shake);
        if (cfg.hitstopMs > 0 && !this.saveData.settings.reducedMotion) {
          this.loop.triggerHitstop(cfg.hitstopMs);
        }
        if (event.tier === 'PHANTOM') {
          this.feedback.triggerFlash('#ffd166', 0.22);
        }
        this.audio.playGraze(event.tier, this.session.getSnapshot().grazeEvents.length);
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
        const fb = this.feedback.update(frameDtSec);
        this.renderer.render(
          snap,
          fb,
          this.particles,
          this.input.getTouchDebugIndicator(),
          frameDtSec,
        );
        this.syncHud(snap);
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

  private renderShellMarkup(): void {
    this.root.innerHTML = `
      <div class="stage-wrap">
        <canvas class="game-canvas" aria-label="DARKLINE Playfield"></canvas>

        <header class="hud-top">
          <div class="hud-pill">
            <span data-hud-room></span>
            <span aria-hidden="true">•</span>
            <div class="charges-row" data-hud-charges></div>
            <span data-hud-lives class="hidden"></span>
          </div>
          <div class="hud-actions">
            <button type="button" class="icon-btn" data-btn-sound>🔊</button>
            <button type="button" class="icon-btn" data-btn-haptics>📳</button>
            <button type="button" class="icon-btn" data-btn-pause>❚❚</button>
          </div>
        </header>

        <div class="fuse-wrap" data-fuse-wrap>
          <div class="fuse-track">
            <div class="fuse-fill" data-fuse-fill></div>
          </div>
          <span class="fuse-mult" data-fuse-mult>2.0x</span>
        </div>

        <section class="overlay" data-screen="menu">
          <div class="card">
            <h1 class="title-logo" data-i18n="appTitle"></h1>
            <p class="subtitle" data-i18n="subtitle"></p>
            <div class="stats-bar" data-menu-stats></div>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="play-campaign" data-i18n="menu.continueCampaign"></button>
              <button type="button" class="btn-secondary" data-action="open-chapters" data-i18n="menu.selectVault"></button>
              <button type="button" class="btn-primary gold" data-action="play-daily"></button>
              <button type="button" class="btn-secondary" data-action="play-endless"></button>
              <div class="btn-row">
                <button type="button" class="btn-secondary" data-action="open-gear" data-i18n="menu.gearAndTrophies"></button>
                <button type="button" class="btn-secondary" data-action="open-settings" data-i18n="menu.settings"></button>
              </div>
            </div>
          </div>
        </section>

        <section class="overlay hidden" data-screen="chapters">
          <div class="card">
            <h2 class="result-title" data-i18n="chapters.title"></h2>
            <div class="btn-row" style="grid-template-columns: repeat(3, 1fr); margin-bottom: 8px;" data-chapter-tabs></div>
            <div class="vault-grid" data-vault-grid></div>
            <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
          </div>
        </section>

        <section class="overlay hidden" data-screen="gear">
          <div class="card">
            <h2 class="result-title" data-i18n="gear.title"></h2>
            <div class="stats-bar" data-gear-rank></div>
            <div class="btn-row" style="margin-bottom:8px;">
              <button type="button" class="btn-secondary" data-gear-tab="cosmetics" data-i18n="gear.cosmeticsTab"></button>
              <button type="button" class="btn-secondary" data-gear-tab="trophies" data-i18n="gear.trophiesTab"></button>
            </div>
            <div class="list-scroll" data-gear-list></div>
            <button type="button" class="btn-secondary" data-action="close-modal" data-i18n="common.back"></button>
          </div>
        </section>

        <section class="overlay hidden" data-screen="settings"></section>

        <section class="overlay hidden" data-screen="pause">
          <div class="card">
            <h2 class="result-title" data-i18n="pause.title"></h2>
            <p class="subtitle" data-i18n="pause.sub"></p>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="resume" data-i18n="pause.resume"></button>
              <button type="button" class="btn-secondary" data-action="retry" data-i18n="pause.retry"></button>
              <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
            </div>
          </div>
        </section>

        <section class="overlay bottom-sheet hidden" data-screen="fail">
          <div class="card">
            <h2 class="result-title fail" data-fail-title></h2>
            <p class="subtitle" data-fail-sub></p>
            <div class="btn-stack">
              <button type="button" class="btn-primary danger" data-action="retry" data-i18n="fail.retry"></button>
              <button type="button" class="btn-secondary hidden" data-action="activate-assist" data-i18n="fail.assistBtn"></button>
              <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
            </div>
          </div>
        </section>

        <section class="overlay bottom-sheet hidden" data-screen="clear">
          <div class="card">
            <h2 class="result-title win" data-clear-title></h2>
            <div class="stars-row" data-clear-stars>★★★</div>
            <div class="phantom-badge hidden" data-phantom-badge data-i18n="clear.phantomBadge"></div>
            <div class="score-lines" data-score-lines></div>
            <div class="btn-stack">
              <button type="button" class="btn-primary" data-action="next"></button>
              <div class="btn-row">
                <button type="button" class="btn-secondary" data-action="share-card" data-i18n="clear.sharePng"></button>
                <button type="button" class="btn-secondary" data-action="copy-ghost" data-i18n="clear.copyGhost"></button>
              </div>
              <button type="button" class="btn-secondary" data-action="retry" data-i18n="clear.replayBetter"></button>
              <button type="button" class="btn-secondary" data-action="menu" data-i18n="common.mainMenu"></button>
            </div>
          </div>
        </section>

        <section class="overlay hidden" data-screen="endless-choice">
          <div class="card">
            <h2 class="result-title win" data-i18n="endless.title"></h2>
            <p class="subtitle" data-endless-summary></p>
            <div class="btn-stack">
              <button type="button" class="btn-primary gold" data-action="endless-extract" data-i18n="endless.extract"></button>
              <button type="button" class="btn-primary" data-action="endless-deeper" data-i18n="endless.deeper"></button>
            </div>
          </div>
        </section>

        <div class="system-banner hidden" data-system-banner></div>
        <div class="toast hidden" data-toast></div>
      </div>
    `;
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

  private handleStateTransition(_from: GameState, to: GameState): void {
    if (to === 'BLACKOUT_DRAW') {
      this.feedback.setBlackout(true);
      this.audio.playBlackoutOff();
      this.haptics.blackout();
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
      this.feedback.triggerFlash('#00f5d4', 0.22);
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
      }
      this.feedback.addShake(9);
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
    if (this.retryUnlockTimer !== null) window.clearTimeout(this.retryUnlockTimer);
    this.input.resetActivePointer();
    this.audio.playUiClick();
    this.haptics.tap();
    this.analytics.track('vault_retry', { room: this.session.getCurrentLevel().id });
    this.retryUnlockTimer = window.setTimeout(() => {
      this.retryUnlockTimer = null;
      if (this.session.getMode() === 'ENDLESS' && this.session.getSnapshot().livesRemaining <= 0) {
        this.startEndlessRun();
      } else {
        this.session.retryCurrentRoom();
      }
      this.syncOverlays();
    }, BALANCE.scoring.instantRetryMs);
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

    this.btnSound.textContent = s.sfxEnabled ? '🔊' : '🔇';
    this.btnSound.classList.toggle('is-off', !s.sfxEnabled);
    this.btnHaptics.classList.toggle('is-off', !s.hapticsEnabled);
  }

  private applyLocalizedStaticLabels(): void {
    const elements = this.root.querySelectorAll<HTMLElement>('[data-i18n]');
    for (const el of elements) {
      const key = el.dataset.i18n;
      if (key) {
        el.textContent = this.i18n.t(key);
      }
    }
    this.btnSound.title = this.i18n.t('hud.soundToggle');
    this.btnHaptics.title = this.i18n.t('hud.hapticsToggle');
    this.btnPause.title = this.i18n.t('hud.pause');
    this.hudCharges.title = this.i18n.t('hud.flashCharges');
    this.errorBoundary.render(this.i18n);
  }

  private renderChaptersModal(): void {
    this.chapterTabs.innerHTML = CHAPTER_META.map(
      (c) => `
        <button type="button" class="btn-secondary" style="padding:6px; min-height:34px; font-size:11px; ${
          this.selectedChapter === c.chapter ? `border-color:${c.accentColor}; color:${c.accentColor};` : ''
        }" data-select-chapter="${c.chapter}">${this.i18n.t('chapters.tab', { n: c.chapter })}</button>
      `,
    ).join('');

    const startIdx = CHAPTER_META.filter((c) => c.chapter < this.selectedChapter).reduce(
      (sum, c) => sum + c.roomCount,
      0,
    );
    const meta = CHAPTER_META.find((c) => c.chapter === this.selectedChapter);
    const count = meta?.roomCount ?? 10;

    let cellsHtml = '';
    for (let i = 0; i < count; i++) {
      const globalIdx = startIdx + i;
      const lvl = this.campaignLevels[globalIdx];
      if (!lvl) continue;
      const unlocked = globalIdx <= this.saveData.progression.highestUnlockedRoomIndex;
      const rec = this.saveData.progression.roomRecords[lvl.id];
      const starsStr = rec && rec.stars > 0 ? '★'.repeat(rec.stars) : '☆☆☆';
      cellsHtml += `
        <button type="button" class="vault-cell ${unlocked ? '' : 'locked'} ${
          rec?.phantom ? 'phantom' : ''
        }" ${unlocked ? '' : 'disabled'} data-launch-room="${globalIdx}">
          <span>${lvl.isBoss ? '👑 ' : ''}${this.i18n.formatNumber(i + 1)}</span>
          <span class="vault-cell-stars">${unlocked ? starsStr : '🔒'}</span>
        </button>
      `;
    }
    this.vaultGrid.innerHTML = cellsHtml;
  }

  private renderGearModal(): void {
    const rank = computeMasteryRank(this.saveData.progression.xp);
    this.gearRank.innerHTML = `
      <span>${this.i18n.t('menu.statsRank', { level: rank.level, title: rank.title })}</span>
      <span class="gold">💎 ${this.i18n.formatNumber(this.saveData.progression.diamondsBalance)}</span>
    `;

    if (this.activeGearTab === 'cosmetics') {
      this.gearList.innerHTML = COSMETICS.map((item) => {
        const unlocked = this.saveData.cosmetics.unlockedIds.includes(item.id);
        const equipped =
          this.saveData.cosmetics.equippedTrailId === item.id ||
          this.saveData.cosmetics.equippedSkinId === item.id ||
          this.saveData.cosmetics.equippedThemeId === item.id;

        const btnLabel = equipped
          ? this.i18n.t('gear.equipped')
          : unlocked
            ? this.i18n.t('gear.equip')
            : this.i18n.t('gear.buy', { price: item.priceDiamonds });

        return `
          <div class="list-item ${unlocked ? 'unlocked' : ''}">
            <div>
              <span class="swatch" style="background:${item.primaryColor}"></span>
              <strong>${this.i18n.t(`cosmetic.${item.id}`)}</strong>
              <small>${this.i18n.t(`gear.category.${item.category}`)}</small>
            </div>
            <button type="button" class="btn-secondary toggle-pill ${equipped ? 'is-on' : ''}" ${
              equipped ? 'disabled' : ''
            } data-cosmetic-id="${item.id}">${btnLabel}</button>
          </div>
        `;
      }).join('');
    } else {
      const goalsHtml = this.sessionGoals
        .map(
          (g) => `
          <div class="list-item ${g.claimed ? 'unlocked' : ''}">
            <div>
              <strong>${this.i18n.t(`goal.${g.id}`)}</strong>
              <small>${this.i18n.t('gear.goalSub', { reward: g.rewardDiamonds })}</small>
            </div>
            <span class="cyan">${this.i18n.formatNumber(g.progress)}/${this.i18n.formatNumber(g.target)}</span>
          </div>
        `,
        )
        .join('');

      const achHtml = ACHIEVEMENTS.map((a) => {
        const done = this.saveData.achievements[a.id] !== undefined;
        return `
          <div class="list-item ${done ? 'unlocked' : ''}">
            <div>
              <strong>${done ? '🏆 ' : '⬜ '}${this.i18n.t(`ach.${a.id}.title`)}</strong>
              <small>${this.i18n.t(`ach.${a.id}.desc`)}</small>
            </div>
            <span class="${done ? 'cyan' : ''}">+${this.i18n.formatNumber(a.rewardDiamonds)} 💎</span>
          </div>
        `;
      }).join('');

      this.gearList.innerHTML = goalsHtml + achHtml;
    }
  }

  private syncHud(snap: ReturnType<SessionController['getSnapshot']>): void {
    const idxStr = this.i18n.formatNumber(String(snap.levelIndex + 1).padStart(2, '0'));
    const totalStr = this.i18n.formatNumber(String(snap.totalLevels).padStart(2, '0'));
    const key =
      snap.mode === 'DAILY'
        ? 'hud.daily'
        : snap.mode === 'ENDLESS'
          ? 'hud.endless'
          : snap.mode === 'CHALLENGE'
            ? 'hud.ghost'
            : 'hud.vault';
    this.hudRoom.textContent = this.i18n.t(key, { n: idxStr, total: totalStr });

    if (Number.isFinite(snap.maxLives)) {
      this.hudLives.classList.remove('hidden');
      this.hudLives.textContent = `♥ ${this.i18n.formatNumber(snap.livesRemaining)}`;
    } else {
      this.hudLives.classList.add('hidden');
    }

    if (this.hudCharges.childElementCount !== snap.maxFlashCharges) {
      this.hudCharges.innerHTML = Array.from({ length: snap.maxFlashCharges })
        .map(() => '<span class="charge-pip"></span>')
        .join('');
    }
    const pips = this.hudCharges.children;
    for (let i = 0; i < pips.length; i++) {
      pips[i]?.classList.toggle('active', i < snap.flashCharges);
    }

    const showFuse = snap.state === 'SCAN' || snap.state === 'BLACKOUT_DRAW';
    this.fuseWrap.style.opacity = showFuse ? '1' : '0';
    this.fuseFill.style.transform = `scaleX(${snap.fuseRatio.toFixed(3)})`;
    this.fuseMult.textContent = `${this.i18n.formatNumber(snap.fuseMultiplier.toFixed(1))}x`;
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

    this.btnPause.disabled =
      s === 'MENU' || s === 'RUN_FAILED' || s === 'ROOM_CLEAR' || s === 'RUN_VICTORY';
    this.btnPause.style.opacity = this.btnPause.disabled ? '0.35' : '1';

    if (isMenu) {
      const rank = computeMasteryRank(this.saveData.progression.xp);
      const stars = countTotalCampaignStars(this.saveData);
      const todayUtc = this.timeService.getTodayUtcDate();
      const dailyDone = this.saveData.daily.completedUtcDates.includes(todayUtc);
      const endlessUnlocked = this.saveData.progression.highestUnlockedRoomIndex >= 10;

      this.menuStats.innerHTML = `
        <span class="cyan">${this.i18n.t('menu.statsRank', { level: rank.level, title: rank.title })}</span>
        <span>★ ${this.i18n.formatNumber(stars)}</span>
        <span class="gold">💎 ${this.i18n.formatNumber(this.saveData.progression.diamondsBalance)}</span>
        <span>🔥 ${this.i18n.formatNumber(this.saveData.daily.currentStreak)} (🛡${this.i18n.formatNumber(this.saveData.daily.streakShields)})</span>
      `;
      this.btnDaily.textContent = this.i18n.t(
        dailyDone ? 'menu.dailyVaultDone' : 'menu.dailyVault',
        { date: todayUtc },
      );
      this.btnEndless.disabled = !endlessUnlocked;
      this.btnEndless.textContent = endlessUnlocked
        ? this.i18n.t('menu.endless', { best: this.saveData.progression.endlessBestRooms })
        : this.i18n.t('menu.endlessLocked', {
            progress: Math.min(10, this.saveData.progression.highestUnlockedRoomIndex),
          });

      if (this.activeMenuSubScreen === 'chapters') this.renderChaptersModal();
      if (this.activeMenuSubScreen === 'gear') this.renderGearModal();
      if (this.activeMenuSubScreen === 'settings') {
        this.settingsModal.render(this.saveData, this.i18n);
      }
    }

    if (s === 'RUN_FAILED' && snap.lastResult) {
      this.failTitle.textContent = this.i18n.t(`fail.${snap.lastResult.status}`);
      this.failSub.textContent =
        Number.isFinite(snap.maxLives) && snap.livesRemaining <= 0
          ? this.i18n.t('fail.subNoLives')
          : this.i18n.t('fail.subDefault');
      this.btnAssist.classList.toggle('hidden', !snap.assistAvailable);
    }

    if (this.endlessPendingExtract) {
      this.endlessSummary.textContent = this.i18n.t('endless.summary', {
        loot: this.endlessLootBank,
        rooms: this.endlessClearedInRun,
      });
    }

    if ((s === 'ROOM_CLEAR' || s === 'RUN_VICTORY') && snap.lastResult && !this.endlessPendingExtract) {
      const r = snap.lastResult;
      const isFinal =
        s === 'RUN_VICTORY' || (snap.mode !== 'ENDLESS' && snap.levelIndex + 1 >= snap.totalLevels);
      this.clearTitle.textContent = this.i18n.t(
        isFinal ? 'clear.heistComplete' : 'clear.title',
      );
      this.clearStars.textContent = '★'.repeat(r.stars) + '☆'.repeat(3 - r.stars);
      this.phantomBadge.classList.toggle('hidden', !r.isPhantomRank);
      this.nextBtn.textContent = this.i18n.t(
        isFinal ? 'clear.playAgain' : 'clear.nextVault',
      );

      const b = r.scoreBreakdown;
      this.scoreLines.innerHTML = `
        <span>${this.i18n.t('clear.baseVault')}</span><span class="val">+${this.i18n.formatNumber(b.base)}</span>
        <span>${this.i18n.t('clear.diamonds')}</span><span class="val">+${this.i18n.formatNumber(b.diamonds)}</span>
        <span>${this.i18n.t('clear.graze')}</span><span class="val">+${this.i18n.formatNumber(b.graze)}</span>
        <span>${this.i18n.t('clear.efficiency')}</span><span class="val">+${this.i18n.formatNumber(b.efficiency)}</span>
        <span>${this.i18n.t('clear.multipliers')}</span><span class="val">${this.i18n.formatNumber(b.fuseMultiplier)}x × ${this.i18n.formatNumber(b.noPeekMultiplier)}x</span>
        <span class="total-row">${this.i18n.t('clear.total')}</span><span class="val total-row">${this.i18n.formatNumber(b.total)}</span>
      `;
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
