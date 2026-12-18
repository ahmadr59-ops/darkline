export type HazardType =
  | 'STATIC_LASER'
  | 'PATROL_LASER'
  | 'BLINK_LASER'
  | 'WALL_PILLAR'
  | 'LOCK_SWITCH'
  | 'ONE_WAY_PORTAL';

export interface Vec2 {
  readonly x: number;
  readonly y: number;
}

export interface HazardDefinition {
  readonly id: string;
  readonly type: HazardType;
  readonly a: Vec2;
  readonly b?: Vec2;
  readonly radius?: number;
  readonly thickness?: number;
  readonly patrolDelta?: Vec2;
  readonly speed?: number;
  readonly phaseOffset?: number;
  readonly activeMs?: number;
  readonly inactiveMs?: number;
  readonly linkGroupId?: string;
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
  readonly fuseDurationMs: number;
  readonly hazards: readonly HazardDefinition[];
  readonly diamonds: readonly DiamondLoot[];
  readonly onboardingGuidePath?: readonly Vec2[];
  readonly parLength?: number;
  readonly isBoss?: boolean;
}

export interface PathSample {
  readonly x: number;
  readonly y: number;
  readonly tMs: number;
}

export type GrazeTier = 'CLOSE' | 'RAZOR' | 'PHANTOM';

export interface GrazeEvent {
  readonly hazardId: string;
  readonly tier: GrazeTier;
  readonly minDistance: number;
  readonly point: Vec2;
  readonly atProgress: number;
}

export interface ScoreBreakdown {
  readonly base: number;
  readonly diamonds: number;
  readonly graze: number;
  readonly efficiency: number;
  readonly fuseMultiplier: number;
  readonly noPeekMultiplier: number;
  readonly total: number;
}

export type SimulationStatus =
  | 'CLEARED'
  | 'HIT_LASER'
  | 'HIT_WALL'
  | 'INCOMPLETE_PATH';

export interface SimulationResult {
  readonly status: SimulationStatus;
  readonly scoreBreakdown: ScoreBreakdown;
  readonly stars: 0 | 1 | 2 | 3;
  readonly isPhantomRank: boolean;
  readonly collectedDiamondIds: readonly string[];
  readonly grazeEvents: readonly GrazeEvent[];
  readonly unlockedGroups: readonly string[];
  readonly usedPortalIds: readonly string[];
  readonly failPoint?: Vec2;
  readonly failHazardId?: string;
}

export type GameState =
  | 'MENU'
  | 'READY'
  | 'SCAN'
  | 'BLACKOUT_DRAW'
  | 'PEEK_FLASH'
  | 'PLAYBACK'
  | 'PAUSED'
  | 'ROOM_CLEAR'
  | 'RUN_FAILED'
  | 'RUN_VICTORY'
  | 'REPLAY';

export type PlayMode = 'CAMPAIGN' | 'DAILY' | 'ENDLESS' | 'CHALLENGE';

export interface ActiveHazardState {
  readonly id: string;
  readonly type: HazardType;
  readonly isActive: boolean;
  readonly a: Vec2;
  readonly b?: Vec2;
  readonly radius?: number;
  readonly thickness: number;
  readonly blinkProgress?: number;
  readonly linkGroupId?: string;
  readonly unlocked?: boolean;
}

export interface PlaybackSnapshot {
  readonly thiefPos: Vec2;
  readonly ghostPos?: Vec2;
  readonly progress: number;
  readonly elapsedSec: number;
  readonly collectedDiamondIds: readonly string[];
  readonly grazeEvents: readonly GrazeEvent[];
  readonly unlockedGroups: readonly string[];
  readonly usedPortalIds: readonly string[];
  readonly done: boolean;
  readonly result: SimulationResult | null;
}

export interface RoomRecord {
  readonly bestScore: number;
  readonly stars: 0 | 1 | 2 | 3;
  readonly phantom: boolean;
  readonly attempts: number;
}

export interface DailyState {
  readonly lastPlayedUtcDate: string | null;
  readonly completedUtcDates: readonly string[];
  readonly currentStreak: number;
  readonly bestStreak: number;
  readonly streakShields: number;
  readonly maxObservedUtcMs: number;
}

export interface SaveDataV1 {
  readonly playerId: string;
  readonly settings: {
    readonly language: 'fa' | 'en';
    readonly sfxEnabled: boolean;
    readonly musicEnabled: boolean;
    readonly hapticsEnabled: boolean;
    readonly reducedMotion: boolean;
    readonly highContrastColorblind: boolean;
    readonly analyticsConsent: boolean;
  };
  readonly progression: {
    readonly highestUnlockedRoomIndex: number;
    readonly totalScore: number;
    readonly diamondsBalance: number;
    readonly xp: number;
    readonly roomRecords: Record<string, RoomRecord>;
    readonly endlessBestRooms: number;
    readonly endlessBestScore: number;
  };
  readonly daily: DailyState;
  readonly cosmetics: {
    readonly unlockedIds: readonly string[];
    readonly equippedTrailId: string;
    readonly equippedSkinId: string;
    readonly equippedThemeId: string;
  };
  readonly achievements: Record<string, number>;
  readonly stats: {
    readonly totalRuns: number;
    readonly totalRoomsCleared: number;
    readonly totalGrazes: number;
    readonly phantomGrazes: number;
    readonly totalPeeksUsed: number;
    readonly consecutivePhantomGrazes: number;
    readonly maxConsecutivePhantomGrazes: number;
    readonly dailyCompletions: number;
  };
  readonly syncMeta: {
    readonly revision: number;
    readonly lastSyncedRevision: number;
    readonly lastSyncedAtUtc: number | null;
  };
}

export interface SaveEnvelope {
  readonly schemaVersion: 1;
  readonly checksum: string;
  readonly savedAtUtc: number;
  readonly payload: SaveDataV1;
}

export interface AchievementDefinition {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly rewardDiamonds: number;
}

export interface SessionGoal {
  readonly id: string;
  readonly type: 'CLEAR_ROOMS' | 'COLLECT_DIAMONDS' | 'SCORE_GRAZE' | 'PHANTOM_RANK';
  readonly label: string;
  readonly target: number;
  readonly progress: number;
  readonly rewardDiamonds: number;
  readonly claimed: boolean;
}

export type CosmeticCategory = 'TRAIL' | 'SKIN' | 'THEME';

export interface CosmeticItem {
  readonly id: string;
  readonly category: CosmeticCategory;
  readonly name: string;
  readonly priceDiamonds: number;
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly bgTop?: string;
  readonly bgBottom?: string;
  readonly laserColor?: string;
}

export interface ChallengeParams {
  readonly mode: 'daily' | 'campaign';
  readonly date?: string;
  readonly room?: number;
  readonly ghostPath: readonly Vec2[];
}

export interface MasteryRankInfo {
  readonly level: number;
  readonly title: string;
  readonly currentXp: number;
  readonly nextLevelXp: number;
  readonly progress: number;
}
