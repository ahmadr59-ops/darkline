import type { LevelDefinition } from '../core/types';
import type { AtmosphereMotif } from './art-direction.config';
import { BALANCE } from './balance.config';
import { ONBOARDING_LEVELS } from './onboarding.levels';

export interface ChapterMeta {
  readonly chapter: number;
  readonly id: string;
  readonly roomCount: number;
  readonly accentColor: string;
  readonly atmosphereMotif: AtmosphereMotif;
  readonly moodTag: string;
}

export const CHAPTER_META: readonly ChapterMeta[] = [
  {
    chapter: 1,
    id: 'vault-entry',
    roomCount: 10,
    accentColor: '#00f5d4',
    atmosphereMotif: 'monolith',
    moodTag: 'Tactile Obsidian & Cyan Glass',
  },
  {
    chapter: 2,
    id: 'patrol-district',
    roomCount: 15,
    accentColor: '#38bdf8',
    atmosphereMotif: 'radar',
    moodTag: 'Glacial Cobalt & Sweep Optics',
  },
  {
    chapter: 3,
    id: 'pulse-grid',
    roomCount: 15,
    accentColor: '#f472b6',
    atmosphereMotif: 'hex_pulse',
    moodTag: 'Velvet Plum & Resonator Lattice',
  },
  {
    chapter: 4,
    id: 'lockdown-sector',
    roomCount: 15,
    accentColor: '#34d399',
    atmosphereMotif: 'bulkhead',
    moodTag: 'Deep Jade & Vault Bulkheads',
  },
  {
    chapter: 5,
    id: 'warp-vaults',
    roomCount: 15,
    accentColor: '#c084fc',
    atmosphereMotif: 'prism_warp',
    moodTag: 'Astral Indigo & Refracted Prisms',
  },
  {
    chapter: 6,
    id: 'phantom-citadel',
    roomCount: 15,
    accentColor: '#ffd166',
    atmosphereMotif: 'citadel',
    moodTag: 'Burnished Obsidian & Gilded Amber',
  },
];

export const CHAPTER_1_HANDCRAFTED: readonly LevelDefinition[] = [
  ...ONBOARDING_LEVELS,
  {
    id: 'ch1-04',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 4,
    spawn: { x: 88, y: 605 },
    exit: { x: 312, y: 105 },
    exitRadius: 28,
    fuseDurationMs: 5200,
    parLength: 710,
    hazards: [
      { id: 'h-04-l1', type: 'STATIC_LASER', a: { x: 26, y: 470 }, b: { x: 260, y: 430 }, thickness: 6 },
      { id: 'h-04-l2', type: 'STATIC_LASER', a: { x: 140, y: 270 }, b: { x: 374, y: 310 }, thickness: 6 },
      { id: 'h-04-p1', type: 'WALL_PILLAR', a: { x: 200, y: 350 }, radius: 26 },
    ],
    diamonds: [
      { id: 'd-04-1', pos: { x: 284, y: 426 }, pickupRadius: 20 },
      { id: 'd-04-2', pos: { x: 118, y: 266 }, pickupRadius: 20 },
    ],
  },
  {
    // Sawtooth Breather: Graze Showcase
    id: 'ch1-05',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 5,
    spawn: { x: 200, y: 615 },
    exit: { x: 200, y: 100 },
    exitRadius: 30,
    fuseDurationMs: 5000,
    parLength: 560,
    hazards: [
      { id: 'h-05-l1', type: 'STATIC_LASER', a: { x: 40, y: 440 }, b: { x: 162, y: 440 }, thickness: 6 },
      { id: 'h-05-l2', type: 'STATIC_LASER', a: { x: 238, y: 440 }, b: { x: 360, y: 440 }, thickness: 6 },
      { id: 'h-05-l3', type: 'STATIC_LASER', a: { x: 40, y: 270 }, b: { x: 166, y: 270 }, thickness: 6 },
      { id: 'h-05-l4', type: 'STATIC_LASER', a: { x: 234, y: 270 }, b: { x: 360, y: 270 }, thickness: 6 },
    ],
    diamonds: [
      { id: 'd-05-1', pos: { x: 200, y: 440 }, pickupRadius: 20 },
      { id: 'd-05-2', pos: { x: 200, y: 355 }, pickupRadius: 20 },
      { id: 'd-05-3', pos: { x: 200, y: 270 }, pickupRadius: 20 },
    ],
  },
  {
    id: 'ch1-06',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 6,
    spawn: { x: 200, y: 615 },
    exit: { x: 200, y: 100 },
    exitRadius: 28,
    fuseDurationMs: 5200,
    parLength: 740,
    hazards: [
      { id: 'h-06-p1', type: 'WALL_PILLAR', a: { x: 120, y: 465 }, radius: 30 },
      { id: 'h-06-p2', type: 'WALL_PILLAR', a: { x: 280, y: 255 }, radius: 30 },
      { id: 'h-06-l1', type: 'STATIC_LASER', a: { x: 150, y: 465 }, b: { x: 372, y: 465 }, thickness: 6 },
      { id: 'h-06-l2', type: 'STATIC_LASER', a: { x: 28, y: 360 }, b: { x: 250, y: 360 }, thickness: 6 },
      { id: 'h-06-l3', type: 'STATIC_LASER', a: { x: 28, y: 255 }, b: { x: 250, y: 255 }, thickness: 6 },
    ],
    diamonds: [
      { id: 'd-06-1', pos: { x: 64, y: 465 }, pickupRadius: 20 },
      { id: 'd-06-2', pos: { x: 276, y: 360 }, pickupRadius: 20 },
      { id: 'd-06-3', pos: { x: 342, y: 255 }, pickupRadius: 20 },
    ],
  },
  {
    id: 'ch1-07',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 7,
    spawn: { x: 310, y: 610 },
    exit: { x: 90, y: 102 },
    exitRadius: 28,
    fuseDurationMs: 5400,
    parLength: 760,
    hazards: [
      { id: 'h-07-l1', type: 'STATIC_LASER', a: { x: 150, y: 500 }, b: { x: 372, y: 465 }, thickness: 6 },
      { id: 'h-07-l2', type: 'STATIC_LASER', a: { x: 28, y: 360 }, b: { x: 250, y: 395 }, thickness: 6 },
      { id: 'h-07-l3', type: 'STATIC_LASER', a: { x: 145, y: 225 }, b: { x: 372, y: 255 }, thickness: 6 },
      { id: 'h-07-p1', type: 'WALL_PILLAR', a: { x: 200, y: 300 }, radius: 24 },
    ],
    diamonds: [
      { id: 'd-07-1', pos: { x: 120, y: 500 }, pickupRadius: 20 },
      { id: 'd-07-2', pos: { x: 278, y: 395 }, pickupRadius: 20 },
      { id: 'd-07-3', pos: { x: 118, y: 225 }, pickupRadius: 20 },
    ],
  },
  {
    // Preview of moving PATROL_LASER in late Ch1
    id: 'ch1-08',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 8,
    spawn: { x: 200, y: 615 },
    exit: { x: 200, y: 102 },
    exitRadius: 28,
    fuseDurationMs: BALANCE.fuseAndPeek.defaultFuseMs,
    parLength: 620,
    hazards: [
      {
        id: 'h-08-patrol',
        type: 'PATROL_LASER',
        a: { x: 40, y: 360 },
        b: { x: 200, y: 360 },
        patrolDelta: { x: 160, y: 0 },
        speed: 0.38,
        phaseOffset: 0,
        thickness: 6,
      },
      { id: 'h-08-p1', type: 'WALL_PILLAR', a: { x: 96, y: 230 }, radius: 24 },
      { id: 'h-08-p2', type: 'WALL_PILLAR', a: { x: 304, y: 230 }, radius: 24 },
    ],
    diamonds: [
      { id: 'd-08-1', pos: { x: 200, y: 360 }, pickupRadius: 20 },
      { id: 'd-08-2', pos: { x: 200, y: 230 }, pickupRadius: 20 },
    ],
  },
  {
    id: 'ch1-09',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 9,
    spawn: { x: 90, y: 615 },
    exit: { x: 310, y: 102 },
    exitRadius: 28,
    fuseDurationMs: 5400,
    parLength: 780,
    hazards: [
      { id: 'h-09-l1', type: 'STATIC_LASER', a: { x: 28, y: 495 }, b: { x: 240, y: 495 }, thickness: 6 },
      { id: 'h-09-l2', type: 'STATIC_LASER', a: { x: 160, y: 365 }, b: { x: 372, y: 365 }, thickness: 6 },
      { id: 'h-09-l3', type: 'STATIC_LASER', a: { x: 28, y: 235 }, b: { x: 240, y: 235 }, thickness: 6 },
      { id: 'h-09-l4', type: 'STATIC_LASER', a: { x: 200, y: 165 }, b: { x: 200, y: 235 }, thickness: 6 },
    ],
    diamonds: [
      { id: 'd-09-1', pos: { x: 266, y: 495 }, pickupRadius: 20 },
      { id: 'd-09-2', pos: { x: 132, y: 365 }, pickupRadius: 20 },
      { id: 'd-09-3', pos: { x: 266, y: 235 }, pickupRadius: 20 },
    ],
  },
  {
    // Chapter 1 Boss Vault
    id: 'ch1-10',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 10,
    isBoss: true,
    spawn: { x: 200, y: 620 },
    exit: { x: 200, y: 98 },
    exitRadius: 28,
    fuseDurationMs: 5800,
    parLength: 820,
    hazards: [
      { id: 'h-10-p1', type: 'WALL_PILLAR', a: { x: 200, y: 455 }, radius: 28 },
      { id: 'h-10-l1', type: 'STATIC_LASER', a: { x: 28, y: 455 }, b: { x: 172, y: 455 }, thickness: 6 },
      {
        id: 'h-10-patrol',
        type: 'PATROL_LASER',
        a: { x: 36, y: 335 },
        b: { x: 196, y: 335 },
        patrolDelta: { x: 168, y: 0 },
        speed: 0.44,
        phaseOffset: 0.25,
        thickness: 6,
      },
      { id: 'h-10-l2', type: 'STATIC_LASER', a: { x: 155, y: 215 }, b: { x: 372, y: 215 }, thickness: 6 },
    ],
    diamonds: [
      { id: 'd-10-1', pos: { x: 295, y: 455 }, pickupRadius: 20 },
      { id: 'd-10-2', pos: { x: 200, y: 335 }, pickupRadius: 20 },
      { id: 'd-10-3', pos: { x: 122, y: 215 }, pickupRadius: 20 },
    ],
  },
];
