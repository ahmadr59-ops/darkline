import { BALANCE } from '../../config/balance.config';
import { CHAPTER_1_HANDCRAFTED, CHAPTER_META } from '../../config/campaigns.data';
import { fnv1a32 } from '../prng/hash';
import { createRng, type SeededRng } from '../prng/mulberry32';
import type { DiamondLoot, HazardDefinition, LevelDefinition, Vec2 } from '../types';
import { validateLevelSolvability } from './solvability';

export interface GeneratorParams {
  readonly id: string;
  readonly chapter: number;
  readonly indexInChapter: number;
  readonly seed: number;
  readonly forceDynamicHazard?: boolean;
}

function makeGuaranteedFallback(params: GeneratorParams): LevelDefinition {
  const rng = createRng(params.seed ^ 0x9e3779b9);
  const flip = rng.next() > 0.5;
  const hazards: HazardDefinition[] = [
    {
      id: `${params.id}-fb-l1`,
      type: 'STATIC_LASER',
      a: flip ? { x: 145, y: 465 } : { x: 28, y: 465 },
      b: flip ? { x: 372, y: 465 } : { x: 255, y: 465 },
      thickness: 6,
    },
    {
      id: `${params.id}-fb-patrol`,
      type: 'PATROL_LASER',
      a: { x: 38, y: 345 },
      b: { x: 185, y: 345 },
      patrolDelta: { x: 175, y: 0 },
      speed: 0.42,
      phaseOffset: rng.nextRange(0, 0.8),
      thickness: 6,
    },
    {
      id: `${params.id}-fb-l2`,
      type: 'STATIC_LASER',
      a: flip ? { x: 28, y: 225 } : { x: 145, y: 225 },
      b: flip ? { x: 255, y: 225 } : { x: 372, y: 225 },
      thickness: 6,
    },
  ];
  const diamonds: DiamondLoot[] = [
    { id: `${params.id}-fb-d1`, pos: { x: flip ? 115 : 285, y: 465 }, pickupRadius: 20 },
    { id: `${params.id}-fb-d2`, pos: { x: flip ? 285 : 115, y: 225 }, pickupRadius: 20 },
  ];
  return {
    id: params.id,
    schemaVersion: 1,
    chapter: params.chapter,
    indexInChapter: params.indexInChapter,
    seed: params.seed,
    spawn: { x: 200, y: 615 },
    exit: { x: 200, y: 100 },
    exitRadius: 28,
    fuseDurationMs: 5000,
    parLength: 680,
    hazards,
    diamonds,
  };
}

function buildCandidateLevel(params: GeneratorParams, attemptSeed: number): LevelDefinition {
  const rng: SeededRng = createRng(attemptSeed);
  const { id, chapter, indexInChapter, forceDynamicHazard } = params;
  const isBreather = indexInChapter % 5 === 4 && !forceDynamicHazard;
  const isBoss = indexInChapter % 5 === 0 || (chapter === 6 && indexInChapter === 15);

  const spawnX = rng.pick([100, 150, 200, 250, 300] as const);
  const exitX = rng.pick([100, 150, 200, 250, 300] as const);
  const spawn: Vec2 = { x: spawnX, y: 615 };
  const exit: Vec2 = { x: exitX, y: 100 };

  const hazards: HazardDefinition[] = [];
  const diamonds: DiamondLoot[] = [];

  if (isBreather) {
    // High-dopamine graze showcase corridor
    const y1 = 445;
    const y2 = 275;
    const gap1 = rng.nextInt(135, 265);
    const gap2 = rng.nextInt(135, 265);
    hazards.push(
      { id: `${id}-br1`, type: 'STATIC_LASER', a: { x: 32, y: y1 }, b: { x: gap1 - 40, y: y1 }, thickness: 6 },
      { id: `${id}-br2`, type: 'STATIC_LASER', a: { x: gap1 + 40, y: y1 }, b: { x: 368, y: y1 }, thickness: 6 },
      { id: `${id}-br3`, type: 'STATIC_LASER', a: { x: 32, y: y2 }, b: { x: gap2 - 40, y: y2 }, thickness: 6 },
      { id: `${id}-br4`, type: 'STATIC_LASER', a: { x: gap2 + 40, y: y2 }, b: { x: 368, y: y2 }, thickness: 6 },
    );
    diamonds.push(
      { id: `${id}-d1`, pos: { x: gap1, y: y1 }, pickupRadius: 20 },
      { id: `${id}-d2`, pos: { x: gap2, y: y2 }, pickupRadius: 20 },
      { id: `${id}-d3`, pos: { x: Math.round((gap1 + gap2) * 0.5), y: 360 }, pickupRadius: 20 },
    );
    return {
      id,
      schemaVersion: 1,
      chapter,
      indexInChapter,
      seed: attemptSeed,
      spawn,
      exit,
      exitRadius: 30,
      fuseDurationMs: 5000,
      hazards,
      diamonds,
      isBoss: false,
    };
  }

  // Chapter-specific primary archetype
  if (chapter === 5 || (chapter === 6 && rng.next() < 0.35)) {
    // Portal Warp Vault across sealed laser barrier
    const barrierY = rng.nextInt(325, 385);
    const entryX = rng.nextInt(80, 320);
    const exitPortalX = rng.nextInt(80, 320);
    hazards.push(
      { id: `${id}-seal`, type: 'STATIC_LASER', a: { x: 24, y: barrierY }, b: { x: 376, y: barrierY }, thickness: 6 },
      {
        id: `${id}-portal`,
        type: 'ONE_WAY_PORTAL',
        a: { x: entryX, y: barrierY + 115 },
        b: { x: exitPortalX, y: barrierY - 115 },
        radius: 24,
      },
    );

    if (forceDynamicHazard || isBoss || rng.next() < 0.65) {
      hazards.push({
        id: `${id}-patrol-top`,
        type: 'PATROL_LASER',
        a: { x: 36, y: barrierY - 58 },
        b: { x: 185, y: barrierY - 58 },
        patrolDelta: { x: 175, y: 0 },
        speed: 0.4 + chapter * 0.03,
        phaseOffset: rng.nextRange(0, 0.9),
        thickness: 6,
      });
    }
    diamonds.push(
      { id: `${id}-d1`, pos: { x: entryX < 200 ? 315 : 85, y: barrierY + 80 }, pickupRadius: 20 },
      { id: `${id}-d2`, pos: { x: exitPortalX < 200 ? 305 : 95, y: barrierY - 140 }, pickupRadius: 20 },
    );
  } else if (chapter === 4 || (chapter === 6 && rng.next() < 0.5)) {
    // Lock Switch Sector: switch unlocks exit barrier laser
    const switchSideLeft = rng.next() > 0.5;
    const switchPos: Vec2 = {
      x: switchSideLeft ? rng.nextInt(72, 145) : rng.nextInt(255, 328),
      y: rng.nextInt(330, 410),
    };
    const barrierY = 205;
    hazards.push(
      {
        id: `${id}-lock-barrier`,
        type: 'STATIC_LASER',
        a: { x: 24, y: barrierY },
        b: { x: 376, y: barrierY },
        thickness: 6,
        linkGroupId: 'gate-a',
      },
      {
        id: `${id}-switch`,
        type: 'LOCK_SWITCH',
        a: switchPos,
        radius: 22,
        linkGroupId: 'gate-a',
      },
      {
        id: `${id}-mid`,
        type: 'STATIC_LASER',
        a: switchSideLeft ? { x: 185, y: 485 } : { x: 28, y: 485 },
        b: switchSideLeft ? { x: 372, y: 485 } : { x: 215, y: 485 },
        thickness: 6,
      },
    );
    if (forceDynamicHazard || isBoss || rng.next() < 0.7) {
      hazards.push({
        id: `${id}-patrol`,
        type: 'PATROL_LASER',
        a: { x: 40, y: 275 },
        b: { x: 190, y: 275 },
        patrolDelta: { x: 170, y: 0 },
        speed: 0.42 + chapter * 0.03,
        phaseOffset: rng.nextRange(0, 0.9),
        thickness: 6,
      });
    }
    diamonds.push(
      { id: `${id}-d1`, pos: { x: switchSideLeft ? 162 : 238, y: 485 }, pickupRadius: 20 },
      { id: `${id}-d2`, pos: { x: 200, y: 275 }, pickupRadius: 20 },
    );
  } else {
    // Chapters 2, 3 & 6 Patrol / Blink / Pillar corridors
    const rowCount = isBoss ? 4 : 3;
    const ySlots = rowCount === 4 ? [500, 405, 305, 210] : [480, 355, 230];
    let addedDynamic = false;

    for (let i = 0; i < ySlots.length; i++) {
      const y = ySlots[i] ?? 350;
      const roll = rng.next();
      const shouldMakeDynamic =
        (forceDynamicHazard && !addedDynamic && i === 1) ||
        (chapter >= 2 && roll < 0.45) ||
        (chapter >= 3 && roll >= 0.45 && roll < 0.75);

      if (shouldMakeDynamic) {
        addedDynamic = true;
        const useBlink = chapter >= 3 && rng.next() < 0.45 && (!forceDynamicHazard || i > 0);
        if (useBlink) {
          hazards.push({
            id: `${id}-blink-${i}`,
            type: 'BLINK_LASER',
            a: { x: 34, y },
            b: { x: 366, y },
            activeMs: Math.max(950, 1250 - chapter * 45),
            inactiveMs: Math.max(850, 1050 - chapter * 30),
            phaseOffset: rng.nextRange(0, 0.9),
            thickness: 6,
          });
        } else {
          const width = rng.nextInt(135, 175);
          const travel = Math.max(120, 330 - width);
          hazards.push({
            id: `${id}-patrol-${i}`,
            type: 'PATROL_LASER',
            a: { x: 34, y },
            b: { x: 34 + width, y },
            patrolDelta: { x: travel, y: 0 },
            speed: Math.min(0.68, 0.36 + chapter * 0.045 + indexInChapter * 0.006),
            phaseOffset: rng.nextRange(0, 0.95),
            thickness: 6,
          });
        }
      } else {
        const leftAnchored = i % 2 === 0 ? rng.next() > 0.35 : rng.next() <= 0.35;
        const len = rng.nextInt(195, 245);
        const ax = leftAnchored ? 28 : 372 - len;
        const bx = leftAnchored ? 28 + len : 372;
        hazards.push({
          id: `${id}-static-${i}`,
          type: 'STATIC_LASER',
          a: { x: ax, y },
          b: { x: bx, y },
          thickness: 6,
        });

        const tipX = leftAnchored ? bx + 26 : ax - 26;
        if (diamonds.length < 3 && tipX >= 45 && tipX <= 355) {
          diamonds.push({
            id: `${id}-d-${i}`,
            pos: { x: tipX, y },
            pickupRadius: 20,
          });
        }
      }
    }

    if (chapter >= 2 && rng.next() < 0.65) {
      const py = rowCount === 4 ? 355 : 292;
      const px = rng.nextInt(95, 305);
      hazards.push({
        id: `${id}-pillar`,
        type: 'WALL_PILLAR',
        a: { x: px, y: py },
        radius: rng.nextInt(22, 28),
      });
    }

    if (diamonds.length === 0) {
      diamonds.push({ id: `${id}-d-mid`, pos: { x: 200, y: 355 }, pickupRadius: 20 });
    }
  }

  return {
    id,
    schemaVersion: 1,
    chapter,
    indexInChapter,
    seed: attemptSeed,
    spawn,
    exit,
    exitRadius: isBoss ? 26 : 28,
    fuseDurationMs: Math.max(4000, BALANCE.fuseAndPeek.defaultFuseMs - (chapter - 1) * 150),
    hazards,
    diamonds,
    isBoss,
  };
}

export function generateProceduralLevel(params: GeneratorParams): LevelDefinition {
  for (let attempt = 0; attempt < 24; attempt++) {
    const attemptSeed = (params.seed + attempt * 0x9e3779b1) >>> 0;
    const candidate = buildCandidateLevel(params, attemptSeed);
    const report = validateLevelSolvability(candidate);
    if (report.solvable) {
      return {
        ...candidate,
        parLength: Math.round(report.shortestPathLength * 1.12),
      };
    }
  }
  return makeGuaranteedFallback(params);
}

let cachedCampaignLevels: readonly LevelDefinition[] | null = null;

export function getCampaignLevels(): readonly LevelDefinition[] {
  if (cachedCampaignLevels !== null) {
    return cachedCampaignLevels;
  }

  const all: LevelDefinition[] = [...CHAPTER_1_HANDCRAFTED];

  for (const meta of CHAPTER_META) {
    if (meta.chapter === 1) continue;
    for (let idx = 1; idx <= meta.roomCount; idx++) {
      const id = `ch${meta.chapter}-${String(idx).padStart(2, '0')}`;
      const seed = fnv1a32(`darkline:campaign:${id}`);
      all.push(
        generateProceduralLevel({
          id,
          chapter: meta.chapter,
          indexInChapter: idx,
          seed,
        }),
      );
    }
  }

  cachedCampaignLevels = all;
  return cachedCampaignLevels;
}

export function generateEndlessVault(depthIndex: number, runSeed: number): LevelDefinition {
  const chapter = Math.min(6, 2 + Math.floor(depthIndex / 4));
  const seed = fnv1a32(`darkline:endless:${runSeed}:${depthIndex}`);
  return generateProceduralLevel({
    id: `endless-${depthIndex + 1}`,
    chapter,
    indexInChapter: (depthIndex % 15) + 1,
    seed,
    forceDynamicHazard: true,
  });
}
