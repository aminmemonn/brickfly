'use client';

import { useEffect, useState } from 'react';
import { bus } from '@/game/bus';
import { getGame } from '@/game/game';
import { CAMERA_NAMES, CameraMode } from '@/game/camera';
import { GearState } from '@/game/plane';
import { LandmarkDef } from '@/game/landmark-data';
import { RegionInfo } from '@/game/regions';
import { isFreshPress } from '@/game/util';
import Minimap from './Minimap';
import TouchStick from './TouchStick';

interface HudData {
  alt: number;
  speed: number;
  heading: number;
  throttle: number;
  dist: number;
  maxSpeed: number;
}

interface LandmarkEvent {
  def: LandmarkDef;
  isNew: boolean;
}

interface DiscoveryEvent {
  def: LandmarkDef;
  count: number;
  total: number;
}

const INITIAL_HUD: HudData = {
  alt: 0,
  speed: 0,
  heading: 0,
  throttle: 0.5,
  dist: 0,
  maxSpeed: 480
};

const CARDINALS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];

function cardinal(heading: number): string {
  return CARDINALS[Math.round(heading / 45) % 8];
}

const isTouchDevice = () => window.matchMedia('(pointer: coarse)').matches;

export default function HUD({ paused, onPause }: { paused: boolean; onPause: () => void }) {
  // The HUD unmounts on the main menu, so pick up where the game left off.
  const [hud, setHud] = useState<HudData>(() => bus.last('hud', INITIAL_HUD));
  const [landmark, setLandmark] = useState<LandmarkEvent | null>(() => bus.last('landmark', null));
  const [toast, setToast] = useState<DiscoveryEvent | null>(null);
  const [region, setRegion] = useState<RegionInfo | null>(() => bus.last('region', null));
  const [cameraMode, setCameraMode] = useState<CameraMode>(() => bus.last('camera', 0));
  const [crashed, setCrashed] = useState(() => getGame()?.crashed ?? false);
  const [showHelp, setShowHelp] = useState(false);
  const [station, setStation] = useState(() => bus.last('radio', 'Sunny Bricks'));
  const [photo, setPhoto] = useState(false);
  const [flash, setFlash] = useState(0);
  const [gear, setGear] = useState<GearState>(() => bus.last('gear', 'up'));
  const [touch] = useState(isTouchDevice);

  useEffect(() => {
    const offs = [
      bus.on('hud', (d) => setHud(d as HudData)),
      bus.on('landmark', (d) => setLandmark(d as LandmarkEvent | null)),
      bus.on('region', (d) => setRegion(d as RegionInfo)),
      bus.on('camera', (m) => setCameraMode(m as CameraMode)),
      bus.on('radio', (s) => setStation(s as string)),
      bus.on('photo', (on) => setPhoto(on as boolean)),
      bus.on('photo-saved', () => setFlash((n) => n + 1)),
      bus.on('gear', (g) => setGear(g as GearState)),
      bus.on('crash', () => setCrashed(true)),
      bus.on('respawn', () => setCrashed(false)),
      bus.on('discovered', (d) => setToast(d as DiscoveryEvent))
    ];
    return () => offs.forEach((off) => off());
  }, []);

  // Help is covered by the pause menu and hidden in photo mode, so H shouldn't
  // flip it there and have it pop up on the way back.
  useEffect(() => {
    if (paused || photo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'KeyH' && isFreshPress(e)) setShowHelp((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused, photo]);

  // Only count down while the toast is on screen.
  useEffect(() => {
    if (!toast || paused || photo) return;
    const t = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(t);
  }, [toast, paused, photo]);

  // Compass ribbon marks within ±52° of the current heading
  const marks: { deg: number; offset: number }[] = [];
  for (let deg = 0; deg < 360; deg += 15) {
    let delta = deg - hud.heading;
    while (delta > 180) delta -= 360;
    while (delta < -180) delta += 360;
    if (Math.abs(delta) <= 52) marks.push({ deg, offset: delta * 2.4 });
  }

  if (photo && !paused) {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 select-none">
        {flash > 0 && <div key={flash} className="animate-photo-flash absolute inset-0 bg-white" />}
        <div key={`hint-${flash}`} className="animate-photo-hint absolute bottom-6 left-1/2 -translate-x-1/2">
          <div className="glass rounded-full px-4 py-2 text-[11px] font-semibold text-white/80">
            {flash > 0 ? 'Saved to downloads' : 'Photo mode'} · <span className="kbd">Enter</span> capture ·{' '}
            <span className="kbd">P</span> exit
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 select-none">
      {/* Location */}
      {region && (
        <div key={region.primary} className="animate-toast-in absolute left-4 top-4">
          <div className="glass rounded-2xl px-4 py-2.5">
            <div className="text-[9px] font-bold uppercase tracking-[0.25em] text-white/45">Flying over</div>
            <div className="font-display text-lg font-bold leading-tight">{region.primary}</div>
            {region.secondary && <div className="text-[11px] text-white/55">{region.secondary}</div>}
          </div>
        </div>
      )}

      {/* Compass */}
      <div className="absolute left-1/2 top-4 -translate-x-1/2">
        <div className="glass relative h-12 w-72 overflow-hidden rounded-2xl">
          {marks.map((m) => {
            const label = m.deg % 90 === 0 ? 'NESW'[Math.floor(m.deg / 90) % 4] : null;
            return (
              <div
                key={m.deg}
                className="absolute top-0 flex h-full flex-col items-center justify-center"
                style={{ left: `calc(50% + ${m.offset}px)` }}
              >
                {label ? (
                  <span className="font-display text-sm font-bold text-white/90">{label}</span>
                ) : (
                  <span className="h-2 w-px bg-white/40" />
                )}
              </div>
            );
          })}
          <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-[#f7d354]" />
        </div>
        <div className="mt-1 text-center text-[11px] font-semibold tabular-nums text-white/70">
          {String(hud.heading).padStart(3, '0')}° {cardinal(hud.heading)}
        </div>
      </div>

      {/* Minimap */}
      <div className="absolute right-4 top-4">
        <Minimap />
      </div>

      {/* Speed + altitude + distance + throttle slider */}
      <div className="absolute bottom-5 left-4 flex flex-col gap-2">
        {gear !== 'up' && !crashed && (
          <div className="glass flex w-fit items-center gap-2 rounded-full px-3.5 py-1.5">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Gear</span>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className={`h-2 w-2 rounded-full ${
                  gear === 'down' ? 'bg-emerald-400' : 'animate-pulse-soft bg-[#f7d354]'
                }`}
              />
            ))}
            <span className="text-[10px] font-bold text-white/70">{gear === 'down' ? 'DOWN' : 'MOVING'}</span>
          </div>
        )}
        <div className="flex items-end gap-3">
          <div className="glass rounded-2xl px-5 py-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Speed</div>
            <div className="font-display text-3xl font-bold tabular-nums leading-none">{hud.speed}</div>
          </div>
          <div className="glass rounded-2xl px-5 py-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Altitude</div>
            <div className="font-display text-3xl font-bold tabular-nums leading-none">{hud.alt}</div>
          </div>
          <div className="glass rounded-2xl px-5 py-4">
            <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Flown</div>
            <div className="font-display text-3xl font-bold tabular-nums leading-none">
              {(hud.dist / 1000).toFixed(1)}
              <span className="ml-1 text-sm font-semibold text-white/50">km</span>
            </div>
          </div>
        </div>
        <div className="glass pointer-events-auto w-[19.5rem] rounded-2xl px-4 py-3">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-white/50">Throttle</span>
            <span className="font-display text-xs font-bold text-white/80">{Math.round(hud.throttle * 100)}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(hud.throttle * 100)}
            onChange={(e) => getGame()?.setThrottle(Number(e.target.value) / 100)}
            className="throttle-range w-full"
            aria-label="Throttle"
          />
        </div>
      </div>

      {/* Radio */}
      <div className="pointer-events-auto absolute bottom-5 right-4">
        <button
          onClick={() => getGame()?.cycleRadio()}
          className="spring glass flex items-center gap-2 rounded-2xl px-4 py-3 text-xs font-bold"
        >
          <span className="text-[#f7d354]">♪</span> {station}
        </button>
      </div>

      {/* Camera dock */}
      <div className="pointer-events-auto absolute bottom-5 left-1/2 flex -translate-x-1/2 items-center gap-1.5">
        <div className="glass flex gap-1 rounded-2xl p-1.5">
          {CAMERA_NAMES.map((name, i) => (
            <button
              key={name}
              onClick={() => getGame()?.setCameraMode(i as CameraMode)}
              className={`spring rounded-xl px-3 py-2 text-[11px] font-bold ${
                cameraMode === i ? 'bg-white text-black' : 'text-white/60 hover:text-white'
              }`}
            >
              <span className="mr-1 opacity-50">{i + 1}</span>
              {name}
            </button>
          ))}
        </div>
        {/* Help only lists keys, so touch gets a pause button in its place */}
        {!touch && (
          <button
            onClick={() => setShowHelp((v) => !v)}
            className="spring glass rounded-2xl px-3.5 py-3 text-[11px] font-bold text-white/60 hover:text-white"
          >
            H
          </button>
        )}
        {touch && !paused && (
          <button
            onClick={onPause}
            aria-label="Pause"
            className="spring glass rounded-2xl px-3.5 py-3 text-[11px] font-bold text-white/60 hover:text-white"
          >
            II
          </button>
        )}
      </div>

      {/* Touch stick: pitch and roll. Throttle uses the slider. */}
      {touch && !paused && !crashed && (
        <div className="absolute bottom-20 right-4 portrait:bottom-56">
          <TouchStick />
        </div>
      )}

      {/* Landmark card */}
      {landmark && (
        <div className="animate-card-in absolute left-4 top-1/2 w-80 -translate-y-1/2">
          <div className="glass-strong rounded-3xl p-5">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="font-display text-xl font-bold tracking-tight">{landmark.def.name}</h3>
                <p className="text-xs font-medium text-white/55">{landmark.def.location}</p>
              </div>
              {landmark.isNew && (
                <span className="rounded-full bg-[#f7d354] px-2.5 py-1 text-[10px] font-black text-black">NEW</span>
              )}
            </div>
            <p className="mt-3 text-[13px] leading-relaxed text-white/75">{landmark.def.fact}</p>
          </div>
        </div>
      )}

      {/* Discovery toast */}
      {toast && (
        <div key={toast.def.id} className="animate-toast-in absolute left-1/2 top-24 -translate-x-1/2">
          <div className="glass-strong flex items-center gap-3 rounded-2xl px-5 py-3">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#f7d354] text-sm font-black text-black">
              ★
            </span>
            <div>
              <div className="font-display text-sm font-bold">Landmark discovered — {toast.def.name}</div>
              <div className="text-[11px] text-white/55">
                {toast.count} of {toast.total} collected
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Crash overlay */}
      {crashed && (
        <>
          <div className="animate-crash-flash absolute inset-0 bg-red-500/40" />
          <div className="absolute left-1/2 top-1/3 -translate-x-1/2 text-center">
            <div className="glass-strong rounded-2xl px-6 py-4">
              <div className="font-display text-lg font-bold">Ouch — bricks everywhere!</div>
              <div className="animate-pulse-soft mt-1 text-xs text-white/60">Rebuilding your plane…</div>
            </div>
          </div>
        </>
      )}

      {/* Help */}
      {showHelp && (
        <div className="pointer-events-auto absolute bottom-24 left-1/2 -translate-x-1/2 animate-fade-in">
          <div className="glass-strong rounded-2xl px-6 py-4 text-xs leading-7 text-white/75">
            <div className="mb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-white/45">Controls</div>
            <div className="grid grid-cols-2 gap-x-10">
              <span>
                <span className="kbd">W</span> <span className="kbd">S</span> pitch
              </span>
              <span>
                <span className="kbd">A</span> <span className="kbd">D</span> roll
              </span>
              <span>
                <span className="kbd">Q</span> <span className="kbd">E</span> yaw
              </span>
              <span>
                <span className="kbd">Space</span> <span className="kbd">Shift</span> throttle
              </span>
              <span>
                <span className="kbd">1</span>–<span className="kbd">4</span> cameras
              </span>
              <span>drag to look around</span>
              <span>
                <span className="kbd">Esc</span> pause
              </span>
              <span>
                <span className="kbd">H</span> toggle help
              </span>
              <span>
                <span className="kbd">P</span> photo mode
              </span>
              <span>
                <span className="kbd">G</span> landing gear
              </span>
            </div>
          </div>
        </div>
      )}

      {paused && <div className="absolute inset-0 bg-black/20" />}
    </div>
  );
}
