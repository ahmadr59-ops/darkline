import type { CosmeticItem } from '../core/types';
import {
  SKIN_STYLE_MAP,
  TRAIL_STYLE_MAP,
  type SkinShapeStyle,
  type TrailVisualStyle,
} from './art-direction.config';

export interface CosmeticVisualMeta {
  readonly id: string;
  readonly shapeStyle?: SkinShapeStyle;
  readonly trailStyle?: TrailVisualStyle;
  readonly sparkColor: string;
  readonly finishLabel: string;
}

export const COSMETICS: readonly CosmeticItem[] = [
  // Trails (6)
  { id: 'trail_cyan', category: 'TRAIL', name: 'Neon Cyan', priceDiamonds: 0, primaryColor: '#00f5d4', secondaryColor: '#7df9ff' },
  { id: 'trail_gold', category: 'TRAIL', name: 'Midas Gold', priceDiamonds: 15, primaryColor: '#ffd166', secondaryColor: '#fff3b0' },
  { id: 'trail_plasma', category: 'TRAIL', name: 'Plasma Violet', priceDiamonds: 25, primaryColor: '#c084fc', secondaryColor: '#f0abfc' },
  { id: 'trail_crimson', category: 'TRAIL', name: 'Crimson Wire', priceDiamonds: 30, primaryColor: '#ff4d6d', secondaryColor: '#ff99ac' },
  { id: 'trail_emerald', category: 'TRAIL', name: 'Emerald Pulse', priceDiamonds: 40, primaryColor: '#34d399', secondaryColor: '#a7f3d0' },
  { id: 'trail_arctic', category: 'TRAIL', name: 'Arctic White', priceDiamonds: 55, primaryColor: '#f8fafc', secondaryColor: '#93c5fd' },

  // Thief Skins (4)
  { id: 'skin_runner', category: 'SKIN', name: 'Shadow Core', priceDiamonds: 0, primaryColor: '#00f5d4', secondaryColor: '#ffffff' },
  { id: 'skin_specter', category: 'SKIN', name: 'Violet Specter', priceDiamonds: 20, primaryColor: '#c084fc', secondaryColor: '#f5d0fe' },
  { id: 'skin_solar', category: 'SKIN', name: 'Solar Flare', priceDiamonds: 35, primaryColor: '#f59e0b', secondaryColor: '#fef3c7' },
  { id: 'skin_obsidian', category: 'SKIN', name: 'Obsidian Crown', priceDiamonds: 60, primaryColor: '#f43f5e', secondaryColor: '#ffd166' },

  // Vault Themes (4 — includes High Contrast Colorblind)
  { id: 'theme_obsidian', category: 'THEME', name: 'Obsidian Vault', priceDiamonds: 0, primaryColor: '#00f5d4', secondaryColor: '#ffd166', bgTop: '#0a0f1c', bgBottom: '#070a12', laserColor: '#ff295d' },
  { id: 'theme_cobalt', category: 'THEME', name: 'Cobalt Grid', priceDiamonds: 25, primaryColor: '#38bdf8', secondaryColor: '#fde047', bgTop: '#071329', bgBottom: '#040a17', laserColor: '#fb7185' },
  { id: 'theme_amber', category: 'THEME', name: 'Amber Bunker', priceDiamonds: 40, primaryColor: '#fbbf24', secondaryColor: '#34d399', bgTop: '#181108', bgBottom: '#0d0904', laserColor: '#ef4444' },
  { id: 'theme_high_contrast', category: 'THEME', name: 'High Contrast Safe', priceDiamonds: 0, primaryColor: '#38bdf8', secondaryColor: '#facc15', bgTop: '#000000', bgBottom: '#050505', laserColor: '#ff6b00' },
];

export const COSMETIC_VISUAL_META: Readonly<Record<string, CosmeticVisualMeta>> = {
  trail_cyan: { id: 'trail_cyan', trailStyle: TRAIL_STYLE_MAP.trail_cyan, sparkColor: '#7df9ff', finishLabel: 'Bioluminescent Glass Ribbon' },
  trail_gold: { id: 'trail_gold', trailStyle: TRAIL_STYLE_MAP.trail_gold, sparkColor: '#fff3b0', finishLabel: 'Gilded Stardust Nodes' },
  trail_plasma: { id: 'trail_plasma', trailStyle: TRAIL_STYLE_MAP.trail_plasma, sparkColor: '#f0abfc', finishLabel: 'Harmonic Dual-Braid Arc' },
  trail_crimson: { id: 'trail_crimson', trailStyle: TRAIL_STYLE_MAP.trail_crimson, sparkColor: '#ff99ac', finishLabel: 'Tension Chevron Wire' },
  trail_emerald: { id: 'trail_emerald', trailStyle: TRAIL_STYLE_MAP.trail_emerald, sparkColor: '#a7f3d0', finishLabel: 'Pulse Bead Conduit' },
  trail_arctic: { id: 'trail_arctic', trailStyle: TRAIL_STYLE_MAP.trail_arctic, sparkColor: '#e0f2fe', finishLabel: 'Refractive Frost Prism' },
  skin_runner: { id: 'skin_runner', shapeStyle: SKIN_STYLE_MAP.skin_runner, sparkColor: '#7df9ff', finishLabel: 'Faceted Obsidian Shard' },
  skin_specter: { id: 'skin_specter', shapeStyle: SKIN_STYLE_MAP.skin_specter, sparkColor: '#f5d0fe', finishLabel: 'Tri-Petal Crescent Crystal' },
  skin_solar: { id: 'skin_solar', shapeStyle: SKIN_STYLE_MAP.skin_solar, sparkColor: '#fef3c7', finishLabel: 'Astrolabe Gyroscope Core' },
  skin_obsidian: { id: 'skin_obsidian', shapeStyle: SKIN_STYLE_MAP.skin_obsidian, sparkColor: '#ffd166', finishLabel: 'Gilded 4-Point Crown' },
  theme_obsidian: { id: 'theme_obsidian', sparkColor: '#00f5d4', finishLabel: 'Chapter-Adaptive Obsidian' },
  theme_cobalt: { id: 'theme_cobalt', sparkColor: '#38bdf8', finishLabel: 'Deep Glacial Cobalt' },
  theme_amber: { id: 'theme_amber', sparkColor: '#fbbf24', finishLabel: 'Burnished Amber Bunker' },
  theme_high_contrast: { id: 'theme_high_contrast', sparkColor: '#facc15', finishLabel: 'High-Contrast Accessible' },
};

export function findCosmeticById(id: string): CosmeticItem | undefined {
  return COSMETICS.find((c) => c.id === id);
}
