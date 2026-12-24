import { CEILING, START } from './constants';
import { clamp } from './util';

export interface Spawn {
  lat: number;
  lon: number;
  heading: number;
  /** Height above the local ground. */
  alt: number;
}

const MIN_ALT = 60;

const wrap = (v: number, range: number) => ((v % range) + range) % range;

function num(params: URLSearchParams, key: string): number | null {
  const raw = params.get(key);
  if (raw === null || raw.trim() === '') return null;
  const v = Number(raw);
  return Number.isFinite(v) ? v : null;
}

/** Reads a spawn from ?lat=&lon=&hdg=&alt=. Heading and altitude are optional. */
export function spawnFromParams(params: URLSearchParams): Spawn | null {
  const lat = num(params, 'lat');
  const lon = num(params, 'lon');
  if (lat === null || lon === null || Math.abs(lat) > 90) return null;
  return {
    // Exactly on a pole there's no north to take a heading from.
    lat: clamp(lat, -89.9, 89.9),
    lon: wrap(lon + 180, 360) - 180,
    heading: wrap(num(params, 'hdg') ?? START.heading, 360),
    alt: clamp(num(params, 'alt') ?? START.alt, MIN_ALT, CEILING)
  };
}

export function shareUrl(base: string, s: Spawn): string {
  const params = new URLSearchParams({
    lat: s.lat.toFixed(3),
    lon: s.lon.toFixed(3),
    hdg: String(Math.round(s.heading) % 360),
    alt: String(Math.round(Math.max(MIN_ALT, s.alt)))
  });
  return `${base}?${params}`;
}
