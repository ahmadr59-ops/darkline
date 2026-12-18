import type { CosmeticItem } from '../core/types';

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

export function findCosmeticById(id: string): CosmeticItem | undefined {
  return COSMETICS.find((c) => c.id === id);
}
