export type AtmosphereMotif =
  | 'monolith'
  | 'radar'
  | 'hex_pulse'
  | 'bulkhead'
  | 'prism_warp'
  | 'citadel';

export type SkinShapeStyle =
  | 'shadow_core'
  | 'violet_specter'
  | 'solar_flare'
  | 'obsidian_crown';

export type TrailVisualStyle =
  | 'glass_ribbon'
  | 'midas_dust'
  | 'plasma_braid'
  | 'crimson_wire'
  | 'emerald_pulse'
  | 'arctic_prism';

export interface ChapterAtmosphere {
  readonly chapter: number;
  readonly name: string;
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly gridColor: string;
  readonly gridGlowColor: string;
  readonly moteColor: string;
  readonly pillarFill: string;
  readonly pillarRim: string;
  readonly pillarCore: string;
  readonly motif: AtmosphereMotif;
}

export interface ThemeAtmosphereOverride {
  readonly bgTop: string;
  readonly bgMid: string;
  readonly bgBottom: string;
  readonly keyLightColor: string;
  readonly rimAccent: string;
  readonly gridColor: string;
  readonly gridGlowColor: string;
  readonly moteColor: string;
}

export const CHAPTER_ATMOSPHERES: Readonly<Record<number, ChapterAtmosphere>> = {
  1: {
    chapter: 1,
    name: 'Obsidian Entry',
    bgTop: '#08101d',
    bgMid: '#060b16',
    bgBottom: '#04070f',
    keyLightColor: 'rgba(56, 189, 248, 0.14)',
    rimAccent: '#00f5d4',
    gridColor: 'rgba(110, 175, 225, 0.065)',
    gridGlowColor: 'rgba(0, 245, 212, 0.34)',
    moteColor: '#7df9ff',
    pillarFill: '#121b2c',
    pillarRim: '#5c7ea3',
    pillarCore: '#00f5d4',
    motif: 'monolith',
  },
  2: {
    chapter: 2,
    name: 'Glacial Patrol District',
    bgTop: '#061124',
    bgMid: '#050c1b',
    bgBottom: '#030814',
    keyLightColor: 'rgba(56, 189, 248, 0.17)',
    rimAccent: '#38bdf8',
    gridColor: 'rgba(90, 175, 245, 0.07)',
    gridGlowColor: 'rgba(56, 189, 248, 0.38)',
    moteColor: '#bae6fd',
    pillarFill: '#101d32',
    pillarRim: '#5889b8',
    pillarCore: '#38bdf8',
    motif: 'radar',
  },
  3: {
    chapter: 3,
    name: 'Velvet Pulse Grid',
    bgTop: '#14091b',
    bgMid: '#0e0614',
    bgBottom: '#08040e',
    keyLightColor: 'rgba(244, 114, 182, 0.14)',
    rimAccent: '#f472b6',
    gridColor: 'rgba(235, 130, 195, 0.065)',
    gridGlowColor: 'rgba(244, 114, 182, 0.36)',
    moteColor: '#fbcfe8',
    pillarFill: '#1d1226',
    pillarRim: '#9b648b',
    pillarCore: '#f472b6',
    motif: 'hex_pulse',
  },
  4: {
    chapter: 4,
    name: 'Jade Lockdown Sector',
    bgTop: '#061513',
    bgMid: '#040f0e',
    bgBottom: '#030a09',
    keyLightColor: 'rgba(52, 211, 153, 0.14)',
    rimAccent: '#34d399',
    gridColor: 'rgba(85, 210, 170, 0.065)',
    gridGlowColor: 'rgba(52, 211, 153, 0.36)',
    moteColor: '#a7f3d0',
    pillarFill: '#0e1f1c',
    pillarRim: '#4a8b78',
    pillarCore: '#34d399',
    motif: 'bulkhead',
  },
  5: {
    chapter: 5,
    name: 'Astral Warp Vaults',
    bgTop: '#0e0a20',
    bgMid: '#090717',
    bgBottom: '#060410',
    keyLightColor: 'rgba(192, 132, 252, 0.16)',
    rimAccent: '#c084fc',
    gridColor: 'rgba(180, 140, 245, 0.07)',
    gridGlowColor: 'rgba(192, 132, 252, 0.38)',
    moteColor: '#e9d5ff',
    pillarFill: '#19142c',
    pillarRim: '#8367ad',
    pillarCore: '#c084fc',
    motif: 'prism_warp',
  },
  6: {
    chapter: 6,
    name: 'Gilded Phantom Citadel',
    bgTop: '#161008',
    bgMid: '#0f0b05',
    bgBottom: '#090603',
    keyLightColor: 'rgba(255, 209, 102, 0.15)',
    rimAccent: '#ffd166',
    gridColor: 'rgba(235, 190, 105, 0.07)',
    gridGlowColor: 'rgba(255, 209, 102, 0.38)',
    moteColor: '#fef08a',
    pillarFill: '#211910',
    pillarRim: '#a3824f',
    pillarCore: '#ffd166',
    motif: 'citadel',
  },
};

export function getChapterAtmosphere(chapter: number): ChapterAtmosphere {
  return CHAPTER_ATMOSPHERES[chapter] ?? CHAPTER_ATMOSPHERES[1]!;
}

export const THEME_ATMOSPHERE_OVERRIDES: Readonly<Record<string, ThemeAtmosphereOverride>> = {
  theme_cobalt: {
    bgTop: '#071329',
    bgMid: '#050e1f',
    bgBottom: '#040a17',
    keyLightColor: 'rgba(56, 189, 248, 0.17)',
    rimAccent: '#38bdf8',
    gridColor: 'rgba(96, 175, 250, 0.075)',
    gridGlowColor: 'rgba(56, 189, 248, 0.42)',
    moteColor: '#93c5fd',
  },
  theme_amber: {
    bgTop: '#181108',
    bgMid: '#110c05',
    bgBottom: '#0d0904',
    keyLightColor: 'rgba(251, 191, 36, 0.16)',
    rimAccent: '#fbbf24',
    gridColor: 'rgba(245, 185, 80, 0.075)',
    gridGlowColor: 'rgba(251, 191, 36, 0.4)',
    moteColor: '#fde68a',
  },
  theme_high_contrast: {
    bgTop: '#000000',
    bgMid: '#020203',
    bgBottom: '#050505',
    keyLightColor: 'rgba(56, 189, 248, 0.08)',
    rimAccent: '#38bdf8',
    gridColor: 'rgba(148, 163, 184, 0.1)',
    gridGlowColor: 'rgba(250, 204, 21, 0.45)',
    moteColor: '#facc15',
  },
};

export const SKIN_STYLE_MAP: Readonly<Record<string, SkinShapeStyle>> = {
  skin_runner: 'shadow_core',
  skin_specter: 'violet_specter',
  skin_solar: 'solar_flare',
  skin_obsidian: 'obsidian_crown',
};

export const TRAIL_STYLE_MAP: Readonly<Record<string, TrailVisualStyle>> = {
  trail_cyan: 'glass_ribbon',
  trail_gold: 'midas_dust',
  trail_plasma: 'plasma_braid',
  trail_crimson: 'crimson_wire',
  trail_emerald: 'emerald_pulse',
  trail_arctic: 'arctic_prism',
};
