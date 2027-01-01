export type Quality = 'low' | 'medium' | 'high';
export type TimeOfDay = 'cycle' | 'dawn' | 'noon' | 'dusk' | 'night';

export const TIMES_OF_DAY: readonly TimeOfDay[] = ['cycle', 'dawn', 'noon', 'dusk', 'night'];

export interface Settings {
  quality: Quality;
  music: boolean;
  sfx: boolean;
  timeOfDay: TimeOfDay;
  reduceMotion: boolean;
}

export interface QualityPreset {
  /** Half-extent of the near-field brick grid, in cells. */
  fieldN: number;
  /** Half-extent of the coarse far-field slab grid, in far cells (4 bricks each). */
  farN: number;
  /** Enables the 200-unit cylinder-to-normal stud LOD. */
  studs: boolean;
  shadows: boolean;
  maxDpr: number;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  low: { fieldN: 20, farN: 34, studs: false, shadows: false, maxDpr: 1 },
  medium: { fieldN: 30, farN: 42, studs: true, shadows: false, maxDpr: 1.5 },
  high: { fieldN: 44, farN: 50, studs: true, shadows: true, maxDpr: 2 }
};

const QUALITIES = Object.keys(QUALITY_PRESETS) as Quality[];

const KEY = 'brickfly.settings';

export const DEFAULT_SETTINGS: Settings = {
  quality: 'high',
  music: true,
  sfx: true,
  timeOfDay: 'cycle',
  reduceMotion: false
};

/** Defaults for this device: reduce motion starts on if the OS asks for it. */
function deviceDefaults(): Settings {
  let reduceMotion = DEFAULT_SETTINGS.reduceMotion;
  try {
    reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    /* no window during SSR */
  }
  return { ...DEFAULT_SETTINGS, reduceMotion };
}

export function loadSettings(): Settings {
  const defaults = deviceDefaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s: Settings = { ...defaults, ...JSON.parse(raw) };
      // An unknown quality has no preset and would hang the loader.
      if (!QUALITIES.includes(s.quality)) s.quality = defaults.quality;
      if (!TIMES_OF_DAY.includes(s.timeOfDay)) s.timeOfDay = defaults.timeOfDay;
      if (typeof s.music !== 'boolean') s.music = defaults.music;
      if (typeof s.sfx !== 'boolean') s.sfx = defaults.sfx;
      if (typeof s.reduceMotion !== 'boolean') s.reduceMotion = defaults.reduceMotion;
      return s;
    }
  } catch {
    /* corrupted or unavailable storage falls back to defaults */
  }
  return defaults;
}

export function saveSettings(s: Settings): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage may be unavailable in private browsing */
  }
}
