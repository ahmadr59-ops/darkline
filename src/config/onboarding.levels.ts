import type { LevelDefinition } from '../core/types';
import { BALANCE } from './balance.config';

export const ONBOARDING_LEVELS: readonly LevelDefinition[] = [
  {
    id: 'ch1-01',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 1,
    spawn: { x: 200, y: 600 },
    exit: { x: 200, y: 110 },
    exitRadius: 32,
    fuseDurationMs: BALANCE.fuseAndPeek.defaultFuseMs,
    parLength: 560,
    hazards: [
      {
        id: 'h-01-laser',
        type: 'STATIC_LASER',
        a: { x: 110, y: 350 },
        b: { x: 290, y: 350 },
        thickness: 6,
      },
    ],
    diamonds: [],
    onboardingGuidePath: [
      { x: 200, y: 600 },
      { x: 280, y: 500 },
      { x: 330, y: 350 },
      { x: 280, y: 205 },
      { x: 200, y: 110 },
    ],
  },
  {
    id: 'ch1-02',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 2,
    spawn: { x: 200, y: 605 },
    exit: { x: 200, y: 105 },
    exitRadius: 30,
    fuseDurationMs: BALANCE.fuseAndPeek.defaultFuseMs,
    parLength: 650,
    hazards: [
      {
        id: 'h-02-laser-low',
        type: 'STATIC_LASER',
        a: { x: 28, y: 460 },
        b: { x: 255, y: 460 },
        thickness: 6,
      },
      {
        id: 'h-02-laser-high',
        type: 'STATIC_LASER',
        a: { x: 145, y: 250 },
        b: { x: 372, y: 250 },
        thickness: 6,
      },
    ],
    diamonds: [
      {
        id: 'd-02-1',
        pos: { x: 274, y: 460 },
        pickupRadius: 20,
      },
      {
        id: 'd-02-2',
        pos: { x: 126, y: 250 },
        pickupRadius: 20,
      },
    ],
  },
  {
    id: 'ch1-03',
    schemaVersion: 1,
    chapter: 1,
    indexInChapter: 3,
    spawn: { x: 200, y: 615 },
    exit: { x: 200, y: 98 },
    exitRadius: 28,
    fuseDurationMs: 5500,
    parLength: 740,
    hazards: [
      {
        id: 'h-03-pillar',
        type: 'WALL_PILLAR',
        a: { x: 200, y: 355 },
        radius: 34,
      },
      {
        id: 'h-03-laser-bot',
        type: 'STATIC_LASER',
        a: { x: 28, y: 495 },
        b: { x: 235, y: 470 },
        thickness: 6,
      },
      {
        id: 'h-03-laser-mid-right',
        type: 'STATIC_LASER',
        a: { x: 234, y: 355 },
        b: { x: 372, y: 355 },
        thickness: 6,
      },
      {
        id: 'h-03-laser-top',
        type: 'STATIC_LASER',
        a: { x: 165, y: 215 },
        b: { x: 372, y: 240 },
        thickness: 6,
      },
    ],
    diamonds: [
      {
        id: 'd-03-1',
        pos: { x: 262, y: 474 },
        pickupRadius: 20,
      },
      {
        id: 'd-03-2',
        pos: { x: 118, y: 355 },
        pickupRadius: 20,
      },
      {
        id: 'd-03-3',
        pos: { x: 138, y: 212 },
        pickupRadius: 20,
      },
    ],
  },
];
