import { BALANCE } from '../../config/balance.config';
import {
  classifyGraze,
  pointInCircle,
  segmentToCircle,
  segmentToSegmentMinDistance,
} from '../math/collision';
import { clamp, dist, lerpVec2 } from '../math/vec2';
import type {
  GrazeEvent,
  GrazeTier,
  HazardDefinition,
  LevelDefinition,
  PlaybackSnapshot,
  ScoreBreakdown,
  SimulationResult,
  Vec2,
} from '../types';
import { evaluateHazardAtTime } from './hazard-sim';

export interface PlaybackOptions {
  readonly fuseMultiplier: number;
  readonly usedPeek: boolean;
  readonly startHazardTimeSec?: number;
  readonly ghostPath?: readonly Vec2[];
  readonly assistUsed?: boolean;
}

export interface PlaybackCallbacks {
  readonly onDiamondCollected?: (diamondId: string, pos: Vec2, index: number) => void;
  readonly onGraze?: (event: GrazeEvent) => void;
  readonly onSwitchTriggered?: (hazardId: string, pos: Vec2, linkGroupId: string) => void;
  readonly onPortalWarp?: (portalId: string, from: Vec2, to: Vec2) => void;
  readonly onComplete?: (result: SimulationResult) => void;
}

interface PendingGraze {
  minClearance: number;
  point: Vec2;
  atProgress: number;
}

interface PathSegment {
  readonly a: Vec2;
  readonly b: Vec2;
  readonly length: number;
  readonly portalId: string | null;
}

function grazeTierPoints(tier: GrazeTier): number {
  return BALANCE.graze[tier].points;
}

export function isPortalJumpSegment(
  a: Vec2,
  b: Vec2,
  hazards: readonly HazardDefinition[],
): HazardDefinition | null {
  for (const h of hazards) {
    if (h.type !== 'ONE_WAY_PORTAL' || !h.b) continue;
    const r = (h.radius ?? 22) + 12;
    if (dist(a, h.a) <= r && dist(b, h.b) <= r) {
      return h;
    }
  }
  return null;
}

function buildSegments(
  points: readonly Vec2[],
  hazards: readonly HazardDefinition[],
): { segments: PathSegment[]; totalLength: number } {
  const segments: PathSegment[] = [];
  let totalLength = 0;

  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    if (!a || !b) continue;

    const portal = isPortalJumpSegment(a, b, hazards);
    if (portal) {
      segments.push({ a, b, length: 0, portalId: portal.id });
    } else {
      const length = dist(a, b);
      segments.push({ a, b, length, portalId: null });
      totalLength += length;
    }
  }

  return { segments, totalLength };
}

function sampleSegmentsAtDistance(
  segments: readonly PathSegment[],
  fallbackPos: Vec2,
  targetDist: number,
): Vec2 {
  if (segments.length === 0) return fallbackPos;
  let remaining = Math.max(0, targetDist);
  for (const seg of segments) {
    if (seg.portalId !== null || seg.length <= 1e-9) {
      continue;
    }
    if (remaining <= seg.length) {
      return lerpVec2(seg.a, seg.b, clamp(remaining / seg.length, 0, 1));
    }
    remaining -= seg.length;
  }
  const last = segments[segments.length - 1];
  return last ? last.b : fallbackPos;
}

export function buildScoreBreakdown(
  level: LevelDefinition,
  pathLength: number,
  collectedCount: number,
  grazeEvents: readonly GrazeEvent[],
  fuseMultiplier: number,
  usedPeek: boolean,
): ScoreBreakdown {
  const base = BALANCE.scoring.baseRoomScore * (1 + (level.chapter - 1) * 0.2);
  const diamonds = collectedCount * BALANCE.scoring.diamondPoints;
  let graze = 0;
  for (const g of grazeEvents) {
    graze += grazeTierPoints(g.tier);
  }

  const par = level.parLength ?? Math.max(1, dist(level.spawn, level.exit) * 1.15);
  const ratio = pathLength <= 1e-6 ? 2 : pathLength / par;
  const effNorm = clamp(1.35 - ratio, 0, 1);
  const efficiency = Math.round(effNorm * BALANCE.scoring.maxEfficiencyBonus);

  const noPeekMultiplier = usedPeek ? 1.0 : BALANCE.fuseAndPeek.noPeekMultiplier;
  const rawTotal = (base + diamonds + graze + efficiency) * fuseMultiplier * noPeekMultiplier;

  return {
    base: Math.round(base),
    diamonds,
    graze,
    efficiency,
    fuseMultiplier: Number(fuseMultiplier.toFixed(2)),
    noPeekMultiplier,
    total: Math.round(rawTotal),
  };
}

export class PlaybackStepper {
  private readonly level: LevelDefinition;
  private readonly path: readonly Vec2[];
  private readonly segments: readonly PathSegment[];
  private readonly totalLength: number;
  private readonly ghostSegments: readonly PathSegment[] | null;
  private readonly options: PlaybackOptions;
  private readonly callbacks: PlaybackCallbacks;

  private segIndex = 0;
  private segOffset = 0;
  private distanceCovered = 0;
  private elapsedSec = 0;
  private currentPos: Vec2;
  private ghostPos: Vec2 | undefined;
  private readonly collectedDiamonds = new Set<string>();
  private readonly unlockedGroups = new Set<string>();
  private readonly usedPortalIds = new Set<string>();
  private readonly committedHazards = new Set<string>();
  private readonly pendingGrazes = new Map<string, PendingGraze>();
  private readonly grazeEvents: GrazeEvent[] = [];
  private done = false;
  private result: SimulationResult | null = null;

  constructor(
    level: LevelDefinition,
    path: readonly Vec2[],
    options: PlaybackOptions,
    callbacks: PlaybackCallbacks = {},
  ) {
    this.level = level;
    this.path = path.length > 0 ? path : [level.spawn];
    const built = buildSegments(this.path, level.hazards);
    this.segments = built.segments;
    this.totalLength = built.totalLength;
    this.options = options;
    this.callbacks = callbacks;
    this.currentPos = this.path[0] ?? level.spawn;

    if (options.ghostPath && options.ghostPath.length > 1) {
      this.ghostSegments = buildSegments(options.ghostPath, level.hazards).segments;
      this.ghostPos = options.ghostPath[0] ?? level.spawn;
    } else {
      this.ghostSegments = null;
      this.ghostPos = undefined;
    }
  }

  public isDone(): boolean {
    return this.done;
  }

  public getSnapshot(): PlaybackSnapshot {
    return {
      thiefPos: this.currentPos,
      ghostPos: this.ghostPos,
      progress: this.totalLength <= 1e-6 ? 1 : clamp(this.distanceCovered / this.totalLength, 0, 1),
      elapsedSec: this.elapsedSec,
      collectedDiamondIds: Array.from(this.collectedDiamonds),
      grazeEvents: [...this.grazeEvents],
      unlockedGroups: Array.from(this.unlockedGroups),
      usedPortalIds: Array.from(this.usedPortalIds),
      done: this.done,
      result: this.result,
    };
  }

  public step(dtSec: number): PlaybackSnapshot {
    if (this.done) {
      return this.getSnapshot();
    }

    if (this.path.length < 2 || this.totalLength < BALANCE.input.minTapCancelLength) {
      this.finishFailure('INCOMPLETE_PATH', this.currentPos);
      return this.getSnapshot();
    }

    this.elapsedSec += dtSec;
    const simTimeSec = (this.options.startHazardTimeSec ?? 0) + this.elapsedSec;

    if (this.ghostSegments && this.options.ghostPath) {
      const ghostDist = this.elapsedSec * BALANCE.playback.speedPxPerSec;
      this.ghostPos = sampleSegmentsAtDistance(
        this.ghostSegments,
        this.options.ghostPath[0] ?? this.level.spawn,
        ghostDist,
      );
    }

    let remainingMove = BALANCE.playback.speedPxPerSec * dtSec;

    while (remainingMove > 1e-7 && this.segIndex < this.segments.length && !this.done) {
      const seg = this.segments[this.segIndex];
      if (!seg) break;

      if (seg.portalId !== null) {
        this.usedPortalIds.add(seg.portalId);
        this.currentPos = seg.b;
        this.callbacks.onPortalWarp?.(seg.portalId, seg.a, seg.b);
        this.segIndex += 1;
        this.segOffset = 0;
        continue;
      }

      if (seg.length <= 1e-9) {
        this.segIndex += 1;
        this.segOffset = 0;
        continue;
      }

      const available = seg.length - this.segOffset;
      const advance = Math.min(remainingMove, available);
      const nextOffset = this.segOffset + advance;
      const t = clamp(nextOffset / seg.length, 0, 1);

      const prevPos = this.currentPos;
      const nextPos = lerpVec2(seg.a, seg.b, t);

      this.currentPos = nextPos;
      this.segOffset = nextOffset;
      this.distanceCovered += advance;
      remainingMove -= advance;

      if (this.segOffset >= seg.length - 1e-7) {
        this.segIndex += 1;
        this.segOffset = 0;
      }

      this.processSweptStep(prevPos, nextPos, simTimeSec);
      if (this.done) {
        return this.getSnapshot();
      }
    }

    // Consume trailing portal warps at exact end of path
    while (this.segIndex < this.segments.length && !this.done) {
      const seg = this.segments[this.segIndex];
      if (!seg || (seg.portalId === null && seg.length > 1e-7)) break;
      if (seg.portalId !== null) {
        this.usedPortalIds.add(seg.portalId);
        this.currentPos = seg.b;
        this.callbacks.onPortalWarp?.(seg.portalId, seg.a, seg.b);
      }
      this.segIndex += 1;
    }

    if (!this.done && this.segIndex >= this.segments.length) {
      for (const hazardId of Array.from(this.pendingGrazes.keys())) {
        this.commitPendingGraze(hazardId);
      }

      const reachedExit = pointInCircle(
        this.currentPos,
        this.level.exit,
        this.level.exitRadius + BALANCE.entities.thiefVisualRadius,
      );

      if (!reachedExit) {
        this.finishFailure('INCOMPLETE_PATH', this.currentPos);
      } else {
        this.finishSuccess();
      }
    }

    return this.getSnapshot();
  }

  private processSweptStep(prevPos: Vec2, nextPos: Vec2, simTimeSec: number): void {
    const progress = this.totalLength <= 1e-6 ? 1 : clamp(this.distanceCovered / this.totalLength, 0, 1);

    // 1. Collect diamonds along swept step
    for (const diamond of this.level.diamonds) {
      if (this.collectedDiamonds.has(diamond.id)) continue;
      const hit = segmentToCircle(
        prevPos,
        nextPos,
        diamond.pos,
        diamond.pickupRadius + BALANCE.entities.thiefHitRadius,
      );
      if (hit.hit) {
        this.collectedDiamonds.add(diamond.id);
        this.callbacks.onDiamondCollected?.(
          diamond.id,
          diamond.pos,
          this.collectedDiamonds.size,
        );
      }
    }

    // 2. Trigger any LOCK_SWITCH BEFORE checking laser collisions in this step
    for (const hazard of this.level.hazards) {
      if (hazard.type !== 'LOCK_SWITCH' || !hazard.linkGroupId) continue;
      if (this.unlockedGroups.has(hazard.linkGroupId)) continue;
      const radius = (hazard.radius ?? 20) + BALANCE.entities.thiefHitRadius;
      const hit = segmentToCircle(prevPos, nextPos, hazard.a, radius);
      if (hit.hit) {
        this.unlockedGroups.add(hazard.linkGroupId);
        this.callbacks.onSwitchTriggered?.(hazard.id, hazard.a, hazard.linkGroupId);
      }
    }

    // 3. Evaluate hazards and graze proximity
    for (const hazard of this.level.hazards) {
      const active = evaluateHazardAtTime(hazard, simTimeSec, this.unlockedGroups);
      if (!active.isActive) continue;

      if (active.type === 'WALL_PILLAR') {
        const pillarRadius = active.radius ?? BALANCE.entities.defaultPillarRadius;
        const hit = segmentToCircle(
          prevPos,
          nextPos,
          active.a,
          pillarRadius + BALANCE.entities.thiefHitRadius,
        );
        if (hit.hit) {
          this.currentPos = hit.closestPoint;
          this.finishFailure('HIT_WALL', hit.closestPoint, active.id);
          return;
        }
        continue;
      }

      if (
        (active.type === 'STATIC_LASER' ||
          active.type === 'PATROL_LASER' ||
          active.type === 'BLINK_LASER') &&
        active.b !== undefined
      ) {
        const hitRadius = active.thickness * 0.5 + BALANCE.entities.thiefHitRadius;
        const segDist = segmentToSegmentMinDistance(prevPos, nextPos, active.a, active.b);
        const clearance = segDist.distance - hitRadius;

        if (clearance <= 0) {
          this.currentPos = segDist.closestOnA;
          this.finishFailure('HIT_LASER', segDist.closestOnA, active.id);
          return;
        }

        if (!this.committedHazards.has(active.id)) {
          const tier = classifyGraze(clearance);
          if (tier !== null) {
            const existing = this.pendingGrazes.get(active.id);
            if (!existing || clearance < existing.minClearance) {
              this.pendingGrazes.set(active.id, {
                minClearance: clearance,
                point: segDist.closestOnA,
                atProgress: progress,
              });
            }
          } else if (this.pendingGrazes.has(active.id)) {
            this.commitPendingGraze(active.id);
          }
        }
      }
    }
  }

  private commitPendingGraze(hazardId: string): void {
    const pending = this.pendingGrazes.get(hazardId);
    if (!pending) return;
    this.pendingGrazes.delete(hazardId);
    this.committedHazards.add(hazardId);

    const tier = classifyGraze(pending.minClearance);
    if (!tier) return;

    const event: GrazeEvent = {
      hazardId,
      tier,
      minDistance: Number(pending.minClearance.toFixed(2)),
      point: pending.point,
      atProgress: pending.atProgress,
    };
    this.grazeEvents.push(event);
    this.callbacks.onGraze?.(event);
  }

  private finishFailure(
    status: 'HIT_LASER' | 'HIT_WALL' | 'INCOMPLETE_PATH',
    failPoint: Vec2,
    failHazardId?: string,
  ): void {
    this.done = true;
    this.result = {
      status,
      scoreBreakdown: {
        base: 0,
        diamonds: 0,
        graze: 0,
        efficiency: 0,
        fuseMultiplier: this.options.fuseMultiplier,
        noPeekMultiplier: this.options.usedPeek ? 1.0 : BALANCE.fuseAndPeek.noPeekMultiplier,
        total: 0,
      },
      stars: 0,
      isPhantomRank: false,
      collectedDiamondIds: Array.from(this.collectedDiamonds),
      grazeEvents: [...this.grazeEvents],
      unlockedGroups: Array.from(this.unlockedGroups),
      usedPortalIds: Array.from(this.usedPortalIds),
      failPoint,
      failHazardId,
    };
    this.callbacks.onComplete?.(this.result);
  }

  private finishSuccess(): void {
    this.done = true;
    const scoreBreakdown = buildScoreBreakdown(
      this.level,
      this.totalLength,
      this.collectedDiamonds.size,
      this.grazeEvents,
      this.options.fuseMultiplier,
      this.options.usedPeek,
    );

    const allDiamonds = this.collectedDiamonds.size >= this.level.diamonds.length;
    const hasEnoughGraze =
      scoreBreakdown.graze >= BALANCE.scoring.threeStarGrazeThreshold ||
      (this.level.diamonds.length === 0 &&
        (!this.options.usedPeek || this.grazeEvents.length > 0));

    let stars: 1 | 2 | 3 = 1;
    if (allDiamonds) {
      stars = hasEnoughGraze ? 3 : 2;
    }

    if (this.options.assistUsed) {
      stars = 1;
    }

    const hasPhantomGraze = this.grazeEvents.some((g) => g.tier === 'PHANTOM');
    const isPhantomRank =
      !this.options.assistUsed && stars === 3 && !this.options.usedPeek && hasPhantomGraze;

    this.result = {
      status: 'CLEARED',
      scoreBreakdown,
      stars,
      isPhantomRank,
      collectedDiamondIds: Array.from(this.collectedDiamonds),
      grazeEvents: [...this.grazeEvents],
      unlockedGroups: Array.from(this.unlockedGroups),
      usedPortalIds: Array.from(this.usedPortalIds),
    };
    this.callbacks.onComplete?.(this.result);
  }
}

export function simulatePathExecution(
  level: LevelDefinition,
  path: readonly Vec2[],
  options: PlaybackOptions,
): SimulationResult {
  const stepper = new PlaybackStepper(level, path, options);
  const dt = BALANCE.simulation.fixedDtSec;
  let guard = 0;
  while (!stepper.isDone() && guard < 12000) {
    stepper.step(dt);
    guard++;
  }
  const finalResult = stepper.getSnapshot().result;
  if (!finalResult) {
    return {
      status: 'INCOMPLETE_PATH',
      scoreBreakdown: {
        base: 0,
        diamonds: 0,
        graze: 0,
        efficiency: 0,
        fuseMultiplier: options.fuseMultiplier,
        noPeekMultiplier: 1,
        total: 0,
      },
      stars: 0,
      isPhantomRank: false,
      collectedDiamondIds: [],
      grazeEvents: [],
      unlockedGroups: [],
      usedPortalIds: [],
    };
  }
  return finalResult;
}
