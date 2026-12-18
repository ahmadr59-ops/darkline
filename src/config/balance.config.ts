export const BALANCE = {
  playfield: {
    logicalWidth: 400,
    logicalHeight: 700,
    wallMargin: 16,
  },
  simulation: {
    fixedDtSec: 1 / 120,
    maxFrameDtSec: 0.05,
  },
  entities: {
    thiefVisualRadius: 9,
    thiefHitRadius: 4,
    startGrabRadius: 40,
    anchorGrabRadius: 42,
    defaultLaserThickness: 6,
    defaultPillarRadius: 28,
  },
  input: {
    touchCursorOffsetY: -42,
    minSampleDistance: 4,
    minTapCancelLength: 10,
    maxPathPoints: 1500,
  },
  playback: {
    speedPxPerSec: 540,
  },
  fuseAndPeek: {
    defaultFuseMs: 5000,
    fuseMaxMultiplier: 2.0,
    fuseMinMultiplier: 1.0,
    flashChargesPerRun: 2,
    peekFlashDurationMs: 800,
    noPeekMultiplier: 1.5,
  },
  graze: {
    PHANTOM: {
      maxClearance: 6,
      points: 900,
      hitstopMs: 48,
      shake: 7,
    },
    RAZOR: {
      maxClearance: 12,
      points: 400,
      hitstopMs: 28,
      shake: 4,
    },
    CLOSE: {
      maxClearance: 20,
      points: 150,
      hitstopMs: 0,
      shake: 1.5,
    },
  },
  scoring: {
    baseRoomScore: 1000,
    diamondPoints: 350,
    maxEfficiencyBonus: 300,
    threeStarGrazeThreshold: 400,
    instantRetryMs: 120,
  },
  onboarding: {
    guideFadeDurationMs: 550,
  },
  renderer: {
    maxDpr: 2,
    maxParticles: 240,
    maxPopups: 24,
    blackoutTransitionMs: 40,
  },
} as const;
