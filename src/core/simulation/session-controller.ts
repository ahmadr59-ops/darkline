import { BALANCE } from '../../config/balance.config';
import { GameFSM } from '../fsm/game-fsm';
import { validateLevelSolvability } from '../generator/solvability';
import { pointInCircle } from '../math/collision';
import { polylineLength } from '../math/polyline';
import { clamp, dist } from '../math/vec2';
import type {
  ActiveHazardState,
  GameState,
  GrazeEvent,
  LevelDefinition,
  PlayMode,
  SimulationResult,
  Vec2,
} from '../types';
import { evaluateHazardAtTime } from './hazard-sim';
import { PlaybackStepper } from './path-runner';

export interface SessionEvents {
  readonly onStateChange?: (from: GameState, to: GameState) => void;
  readonly onPeekFlash?: (chargesLeft: number) => void;
  readonly onDrawSample?: (point: Vec2) => void;
  readonly onPortalDrawWarp?: (portalId: string, from: Vec2, to: Vec2) => void;
  readonly onSwitchTriggered?: (hazardId: string, pos: Vec2, linkGroupId: string) => void;
  readonly onPortalWarp?: (portalId: string, from: Vec2, to: Vec2) => void;
  readonly onDiamondCollected?: (diamondId: string, pos: Vec2, count: number) => void;
  readonly onGraze?: (event: GrazeEvent) => void;
  readonly onSimulationComplete?: (result: SimulationResult) => void;
}

export interface LoadRunOptions {
  readonly mode?: PlayMode;
  readonly lives?: number;
  readonly ghostPath?: readonly Vec2[] | null;
  readonly startIndex?: number;
  readonly resetScore?: boolean;
}

export interface SessionSnapshot {
  readonly state: GameState;
  readonly resumeState: GameState | null;
  readonly mode: PlayMode;
  readonly livesRemaining: number;
  readonly maxLives: number;
  readonly levelIndex: number;
  readonly totalLevels: number;
  readonly level: LevelDefinition;
  readonly activeHazards: readonly ActiveHazardState[];
  readonly fuseRatio: number;
  readonly fuseMultiplier: number;
  readonly flashCharges: number;
  readonly maxFlashCharges: number;
  readonly usedPeekInRoom: boolean;
  readonly peekFlashActive: boolean;
  readonly peekRemainingMs: number;
  readonly blackoutElapsedSec: number;
  readonly strokePoints: readonly Vec2[];
  readonly anchorPoint: Vec2 | null;
  readonly thiefPos: Vec2;
  readonly ghostPos: Vec2 | null;
  readonly ghostPath: readonly Vec2[] | null;
  readonly collectedDiamondIds: readonly string[];
  readonly grazeEvents: readonly GrazeEvent[];
  readonly unlockedGroups: readonly string[];
  readonly lastResult: SimulationResult | null;
  readonly totalRunScore: number;
  readonly roomElapsedSec: number;
  readonly consecutiveFailsInRoom: number;
  readonly assistAvailable: boolean;
  readonly assistActive: boolean;
  readonly assistHintPath: readonly Vec2[] | null;
}

export class SessionController {
  private levels: readonly LevelDefinition[];
  private readonly fsm = new GameFSM('MENU');
  private readonly events: SessionEvents;

  private mode: PlayMode = 'CAMPAIGN';
  private maxLives = Number.POSITIVE_INFINITY;
  private livesRemaining = Number.POSITIVE_INFINITY;
  private ghostPath: readonly Vec2[] | null = null;

  private levelIndex = 0;
  private fuseRemainingMs: number = BALANCE.fuseAndPeek.defaultFuseMs;
  private lockedFuseMultiplier: number = BALANCE.fuseAndPeek.fuseMaxMultiplier;
  private flashCharges: number = BALANCE.fuseAndPeek.flashChargesPerRun;
  private usedPeekInRoom = false;
  private peekRemainingMs = 0;
  private roomElapsedSec = 0;
  private blackoutElapsedSec = 0;
  private blackoutStartHazardSec = 0;
  private strokePoints: Vec2[] = [];
  private anchorPoint: Vec2 | null = null;
  private portalOffset: Vec2 = { x: 0, y: 0 };
  private readonly usedDrawPortalIds = new Set<string>();
  private playback: PlaybackStepper | null = null;
  private lastResult: SimulationResult | null = null;
  private totalRunScore = 0;
  private consecutiveFailsInRoom = 0;
  private assistUsedInRoom = false;
  private assistHintPath: readonly Vec2[] | null = null;

  constructor(levels: readonly LevelDefinition[], events: SessionEvents = {}) {
    if (levels.length === 0) {
      throw new Error('SessionController requires at least one level.');
    }
    this.levels = levels;
    this.events = events;
    this.resetRoomState();
  }

  public getCurrentLevel(): LevelDefinition {
    const level = this.levels[this.levelIndex];
    if (!level) {
      throw new Error(`Invalid level index: ${this.levelIndex}`);
    }
    return level;
  }

  public getState(): GameState {
    return this.fsm.getState();
  }

  public getMode(): PlayMode {
    return this.mode;
  }

  public loadLevels(
    levels: readonly LevelDefinition[],
    options: LoadRunOptions = {},
  ): void {
    if (levels.length === 0) {
      throw new Error('Cannot load empty level list.');
    }
    this.levels = levels;
    this.mode = options.mode ?? 'CAMPAIGN';
    this.maxLives = options.lives ?? Number.POSITIVE_INFINITY;
    this.livesRemaining = this.maxLives;
    this.ghostPath = options.ghostPath ?? null;
    this.levelIndex = clamp(options.startIndex ?? 0, 0, levels.length - 1);
    if (options.resetScore !== false) {
      this.totalRunScore = 0;
    }
    this.flashCharges = BALANCE.fuseAndPeek.flashChargesPerRun;
    this.consecutiveFailsInRoom = 0;
    this.resetRoomState();
  }

  public startRun(startIndex?: number): void {
    const prev = this.fsm.getState();
    if (startIndex !== undefined) {
      this.levelIndex = clamp(startIndex, 0, this.levels.length - 1);
    }
    this.livesRemaining = this.maxLives;
    this.totalRunScore = 0;
    this.flashCharges = BALANCE.fuseAndPeek.flashChargesPerRun;
    this.consecutiveFailsInRoom = 0;
    this.fsm.reset('READY');
    this.resetRoomState();
    this.transitionTo('SCAN', prev);
  }

  public isAssistAvailable(): boolean {
    return this.mode === 'CAMPAIGN' && this.consecutiveFailsInRoom >= 4;
  }

  public activateAssist(): boolean {
    if (!this.isAssistAvailable()) {
      return false;
    }
    const level = this.getCurrentLevel();
    const report = validateLevelSolvability(level);
    if (!report.solvable || report.path.length < 2) {
      return false;
    }
    const sliceEnd = Math.max(2, Math.ceil(report.path.length * 0.4));
    this.assistHintPath = report.path.slice(0, sliceEnd);
    this.assistUsedInRoom = true;
    return true;
  }

  public retryCurrentRoom(): void {
    const prev = this.fsm.getState();
    if (
      Number.isFinite(this.maxLives) &&
      this.livesRemaining <= 0 &&
      prev === 'RUN_FAILED'
    ) {
      // Restart full multi-life run when out of lives
      this.livesRemaining = this.maxLives;
      this.totalRunScore = 0;
      if (this.mode === 'DAILY' || this.mode === 'ENDLESS') {
        this.levelIndex = 0;
      }
    }
    this.flashCharges = BALANCE.fuseAndPeek.flashChargesPerRun;
    this.resetRoomState();
    this.transitionTo('SCAN', prev);
  }

  public advanceNextRoom(): boolean {
    if (this.fsm.getState() !== 'ROOM_CLEAR') {
      return false;
    }
    if (this.levelIndex + 1 >= this.levels.length) {
      this.transitionTo('RUN_VICTORY');
      return false;
    }
    this.levelIndex += 1;
    this.consecutiveFailsInRoom = 0;
    this.resetRoomState();
    this.transitionTo('SCAN');
    return true;
  }

  public appendEndlessLevels(moreLevels: readonly LevelDefinition[]): void {
    this.levels = [...this.levels, ...moreLevels];
  }

  public returnToMenu(): void {
    const prev = this.fsm.getState();
    this.playback = null;
    this.fsm.reset('MENU');
    this.levelIndex = 0;
    this.resetRoomState();
    if (prev !== 'MENU') {
      this.events.onStateChange?.(prev, 'MENU');
    }
  }

  public pause(): boolean {
    if (!this.fsm.canPause()) {
      return false;
    }
    const prev = this.fsm.getState();
    const next = this.fsm.pause();
    this.events.onStateChange?.(prev, next);
    return true;
  }

  public resume(): boolean {
    if (this.fsm.getState() !== 'PAUSED') {
      return false;
    }
    const prev = this.fsm.getState();
    const next = this.fsm.resume();
    this.events.onStateChange?.(prev, next);
    return true;
  }

  public handlePointerDown(pos: Vec2): boolean {
    const state = this.fsm.getState();
    const level = this.getCurrentLevel();
    const clampedPos = this.clampToPlayfield(pos);

    if (state === 'SCAN') {
      if (!pointInCircle(clampedPos, level.spawn, BALANCE.entities.startGrabRadius)) {
        return false;
      }
      this.lockedFuseMultiplier = this.computeCurrentFuseMultiplier();
      this.strokePoints = [{ x: level.spawn.x, y: level.spawn.y }];
      this.anchorPoint = null;
      this.portalOffset = { x: 0, y: 0 };
      this.usedDrawPortalIds.clear();
      this.blackoutElapsedSec = 0;
      this.blackoutStartHazardSec = this.roomElapsedSec;
      this.transitionTo('BLACKOUT_DRAW');
      return true;
    }

    if (state === 'PEEK_FLASH' && this.anchorPoint !== null) {
      if (!pointInCircle(clampedPos, this.anchorPoint, BALANCE.entities.anchorGrabRadius)) {
        return false;
      }
      this.peekRemainingMs = 0;
      this.portalOffset = { x: 0, y: 0 };
      this.transitionTo('BLACKOUT_DRAW');
      return true;
    }

    return false;
  }

  public handlePointerMove(pos: Vec2): boolean {
    if (this.fsm.getState() !== 'BLACKOUT_DRAW') {
      return false;
    }

    const level = this.getCurrentLevel();
    const shifted = this.clampToPlayfield({
      x: pos.x + this.portalOffset.x,
      y: pos.y + this.portalOffset.y,
    });
    const last = this.strokePoints[this.strokePoints.length - 1];
    if (!last) return false;

    // Check portal entry during drawing
    for (const h of level.hazards) {
      if (h.type !== 'ONE_WAY_PORTAL' || !h.b) continue;
      if (this.usedDrawPortalIds.has(h.id)) continue;
      const triggerR = (h.radius ?? 22) + 4;
      if (pointInCircle(shifted, h.a, triggerR)) {
        this.usedDrawPortalIds.add(h.id);
        this.strokePoints.push({ x: h.a.x, y: h.a.y });
        this.strokePoints.push({ x: h.b.x, y: h.b.y });
        this.portalOffset = {
          x: this.portalOffset.x + (h.b.x - h.a.x),
          y: this.portalOffset.y + (h.b.y - h.a.y),
        };
        this.events.onPortalDrawWarp?.(h.id, h.a, h.b);
        return true;
      }
    }

    if (dist(last, shifted) < BALANCE.input.minSampleDistance) {
      if (pointInCircle(shifted, level.exit, level.exitRadius)) {
        this.strokePoints.push({ x: level.exit.x, y: level.exit.y });
        this.beginPlayback();
        return true;
      }
      return false;
    }

    if (this.strokePoints.length < BALANCE.input.maxPathPoints) {
      this.strokePoints.push(shifted);
      this.events.onDrawSample?.(shifted);
    }

    if (pointInCircle(shifted, level.exit, level.exitRadius)) {
      this.strokePoints.push({ x: level.exit.x, y: level.exit.y });
      this.beginPlayback();
      return true;
    }

    return true;
  }

  public handlePointerUp(): void {
    if (this.fsm.getState() !== 'BLACKOUT_DRAW') {
      return;
    }

    const pathLen = polylineLength(this.strokePoints);
    if (pathLen < BALANCE.input.minTapCancelLength && !this.usedPeekInRoom) {
      this.strokePoints = [];
      this.portalOffset = { x: 0, y: 0 };
      this.usedDrawPortalIds.clear();
      this.transitionTo('SCAN');
      return;
    }

    if (this.flashCharges > 0) {
      this.flashCharges -= 1;
      this.usedPeekInRoom = true;
      this.peekRemainingMs = BALANCE.fuseAndPeek.peekFlashDurationMs;
      const last = this.strokePoints[this.strokePoints.length - 1] ?? this.getCurrentLevel().spawn;
      this.anchorPoint = { x: last.x, y: last.y };
      this.transitionTo('PEEK_FLASH');
      this.events.onPeekFlash?.(this.flashCharges);
      return;
    }

    this.beginPlayback();
  }

  public stepFixed(dtSec: number): void {
    const state = this.fsm.getState();
    if (state === 'PAUSED' || state === 'MENU' || state === 'READY') {
      return;
    }

    if (state === 'SCAN') {
      this.roomElapsedSec += dtSec;
      this.fuseRemainingMs = Math.max(0, this.fuseRemainingMs - dtSec * 1000);
      return;
    }

    if (state === 'BLACKOUT_DRAW') {
      this.roomElapsedSec += dtSec;
      this.blackoutElapsedSec += dtSec;
      return;
    }

    if (state === 'PEEK_FLASH') {
      this.roomElapsedSec += dtSec;
      if (this.peekRemainingMs > 0) {
        this.peekRemainingMs = Math.max(0, this.peekRemainingMs - dtSec * 1000);
      }
      return;
    }

    if (state === 'PLAYBACK' && this.playback !== null) {
      this.roomElapsedSec += dtSec;
      this.playback.step(dtSec);
    }
  }

  public getSnapshot(): SessionSnapshot {
    const level = this.getCurrentLevel();
    const state = this.fsm.getState();
    const playbackSnap = this.playback?.getSnapshot() ?? null;
    const unlockedSet = new Set(playbackSnap?.unlockedGroups ?? []);

    const hazardEvalTime =
      state === 'PLAYBACK'
        ? this.blackoutStartHazardSec + (playbackSnap?.elapsedSec ?? 0)
        : this.roomElapsedSec;

    const activeHazards = level.hazards.map((h) =>
      evaluateHazardAtTime(h, hazardEvalTime, unlockedSet),
    );
    const fuseRatio = clamp(
      this.fuseRemainingMs / Math.max(1, level.fuseDurationMs),
      0,
      1,
    );

    const thiefPos =
      playbackSnap?.thiefPos ??
      (state === 'BLACKOUT_DRAW' || state === 'PEEK_FLASH'
        ? (this.strokePoints[this.strokePoints.length - 1] ?? level.spawn)
        : level.spawn);

    return {
      state,
      resumeState: this.fsm.getResumeTarget(),
      mode: this.mode,
      livesRemaining: this.livesRemaining,
      maxLives: this.maxLives,
      levelIndex: this.levelIndex,
      totalLevels: this.levels.length,
      level,
      activeHazards,
      fuseRatio,
      fuseMultiplier:
        state === 'SCAN' ? this.computeCurrentFuseMultiplier() : this.lockedFuseMultiplier,
      flashCharges: this.flashCharges,
      maxFlashCharges: BALANCE.fuseAndPeek.flashChargesPerRun,
      usedPeekInRoom: this.usedPeekInRoom,
      peekFlashActive: state === 'PEEK_FLASH' && this.peekRemainingMs > 0,
      peekRemainingMs: this.peekRemainingMs,
      blackoutElapsedSec: this.blackoutElapsedSec,
      strokePoints: this.strokePoints,
      anchorPoint: this.anchorPoint,
      thiefPos,
      ghostPos: playbackSnap?.ghostPos ?? null,
      ghostPath: this.ghostPath,
      collectedDiamondIds: playbackSnap?.collectedDiamondIds ?? [],
      grazeEvents: playbackSnap?.grazeEvents ?? [],
      unlockedGroups: playbackSnap?.unlockedGroups ?? [],
      lastResult: this.lastResult,
      totalRunScore: this.totalRunScore,
      roomElapsedSec: this.roomElapsedSec,
      consecutiveFailsInRoom: this.consecutiveFailsInRoom,
      assistAvailable: this.isAssistAvailable(),
      assistActive: this.assistUsedInRoom && this.assistHintPath !== null,
      assistHintPath: this.assistHintPath,
    };
  }

  private beginPlayback(): void {
    const level = this.getCurrentLevel();
    this.anchorPoint = null;
    this.playback = new PlaybackStepper(
      level,
      this.strokePoints,
      {
        fuseMultiplier: this.lockedFuseMultiplier,
        usedPeek: this.usedPeekInRoom,
        startHazardTimeSec: this.blackoutStartHazardSec,
        ghostPath: this.ghostPath ?? undefined,
        assistUsed: this.assistUsedInRoom,
      },
      {
        onDiamondCollected: (id, pos, count) => {
          this.events.onDiamondCollected?.(id, pos, count);
        },
        onSwitchTriggered: (id, pos, groupId) => {
          this.events.onSwitchTriggered?.(id, pos, groupId);
        },
        onPortalWarp: (id, from, to) => {
          this.events.onPortalWarp?.(id, from, to);
        },
        onGraze: (event) => {
          this.events.onGraze?.(event);
        },
        onComplete: (result) => {
          this.lastResult = result;
          if (result.status === 'CLEARED') {
            this.consecutiveFailsInRoom = 0;
            this.totalRunScore += result.scoreBreakdown.total;
            this.transitionTo('ROOM_CLEAR');
          } else {
            this.consecutiveFailsInRoom += 1;
            if (Number.isFinite(this.livesRemaining) && this.livesRemaining > 0) {
              this.livesRemaining -= 1;
            }
            this.transitionTo('RUN_FAILED');
          }
          this.events.onSimulationComplete?.(result);
        },
      },
    );
    this.transitionTo('PLAYBACK');
  }

  private resetRoomState(): void {
    const level = this.getCurrentLevel();
    this.fuseRemainingMs = level.fuseDurationMs;
    this.lockedFuseMultiplier = BALANCE.fuseAndPeek.fuseMaxMultiplier;
    this.usedPeekInRoom = false;
    this.peekRemainingMs = 0;
    this.roomElapsedSec = 0;
    this.blackoutElapsedSec = 0;
    this.blackoutStartHazardSec = 0;
    this.strokePoints = [];
    this.anchorPoint = null;
    this.portalOffset = { x: 0, y: 0 };
    this.usedDrawPortalIds.clear();
    this.playback = null;
    this.lastResult = null;
    this.assistUsedInRoom = false;
    this.assistHintPath = null;
  }

  private computeCurrentFuseMultiplier(): number {
    const level = this.getCurrentLevel();
    const ratio = clamp(
      this.fuseRemainingMs / Math.max(1, level.fuseDurationMs),
      0,
      1,
    );
    const { fuseMinMultiplier, fuseMaxMultiplier } = BALANCE.fuseAndPeek;
    return Number(
      (fuseMinMultiplier + ratio * (fuseMaxMultiplier - fuseMinMultiplier)).toFixed(2),
    );
  }

  private clampToPlayfield(pos: Vec2): Vec2 {
    const m = BALANCE.playfield.wallMargin;
    return {
      x: clamp(pos.x, m, BALANCE.playfield.logicalWidth - m),
      y: clamp(pos.y, m, BALANCE.playfield.logicalHeight - m),
    };
  }

  private transitionTo(to: GameState, overrideFrom?: GameState): void {
    const from = overrideFrom ?? this.fsm.getState();
    this.fsm.transition(to);
    this.events.onStateChange?.(from, to);
  }
}
