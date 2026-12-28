'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { bus } from '@/game/bus';
import { createGame, getGame } from '@/game/game';
import { DEFAULT_SETTINGS, Settings, loadSettings, saveSettings } from '@/game/settings';
import LoadingScreen from './LoadingScreen';
import MainMenu from './MainMenu';
import HUD from './HUD';
import SettingsPanel from './SettingsPanel';
import AccountButton from './AccountButton';
import CloudSync from './CloudSync';

type Phase = 'boot' | 'menu' | 'playing' | 'paused';

export default function GameApp() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [phase, setPhase] = useState<Phase>('boot');
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [showSettings, setShowSettings] = useState(false);
  const [discovered, setDiscovered] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);
  // Shown when the clipboard is unavailable so the link can be copied by hand.
  const [manualUrl, setManualUrl] = useState<string | null>(null);

  useEffect(() => {
    setSettings(loadSettings());
    if (canvasRef.current) createGame(canvasRef.current);
    const offReady = bus.on('ready', () => setPhase((p) => (p === 'boot' ? 'menu' : p)));
    const offCollection = bus.on('collection', (ids) => setDiscovered(ids as string[]));
    return () => {
      offReady();
      offCollection();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape' || e.repeat) return;
      // Back out of Settings first, so Esc never resumes the flight behind it.
      if (showSettings) {
        setShowSettings(false);
        return;
      }
      setPhase((p) => {
        if (p === 'playing') {
          getGame()?.pause();
          return 'paused';
        }
        if (p === 'paused') {
          getGame()?.resume();
          return 'playing';
        }
        return p;
      });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [showSettings]);

  const play = useCallback(() => {
    getGame()?.start();
    setPhase('playing');
  }, []);

  const pause = useCallback(() => {
    getGame()?.pause();
    setPhase((p) => (p === 'playing' ? 'paused' : p));
  }, []);

  // A hidden tab freezes the flight mid-air, so come back to the pause menu
  // rather than a plane that's already moving again.
  useEffect(() => {
    const onVisibility = () => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, [pause]);

  const resume = useCallback(() => {
    getGame()?.resume();
    setPhase('playing');
  }, []);

  const quitToMenu = useCallback(() => {
    getGame()?.toMenu();
    setPhase('menu');
  }, []);

  const updateSettings = useCallback((next: Settings) => {
    setSettings(next);
    saveSettings(next);
    getGame()?.applySettings(next);
  }, []);

  const click = useCallback(() => getGame()?.uiClick(), []);

  // Bumped on each copy and phase change so a copy that settles late is ignored.
  const shareReq = useRef(0);

  useEffect(() => {
    shareReq.current++;
    setCopied(false);
    setManualUrl(null);
  }, [phase]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(t);
  }, [copied]);

  const copyShareLink = useCallback(() => {
    const url = getGame()?.shareLink();
    if (!url) return;
    const req = ++shareReq.current;
    const fallback = () => {
      if (req === shareReq.current) setManualUrl(url);
    };
    if (!navigator.clipboard) {
      fallback();
      return;
    }
    navigator.clipboard.writeText(url).then(() => {
      if (req !== shareReq.current) return;
      setManualUrl(null);
      setCopied(true);
    }, fallback);
  }, []);

  // The flight sim doesn't advance while paused, so this snapshot can't go stale.
  const stats = phase === 'paused' ? getGame()?.sessionStats() : null;
  // Paused mid-crash, the plane is sitting in the wreck: nothing worth sharing.
  const canShare = phase === 'paused' && !getGame()?.crashed;
  const km = (stats?.distance ?? 0) / 1000;

  return (
    <div className="fixed inset-0 overflow-hidden bg-[#06090f]">
      <canvas ref={canvasRef} className="fixed inset-0 h-full w-full" />

      {(phase === 'playing' || phase === 'paused') && <HUD paused={phase === 'paused'} onPause={pause} />}

      {phase === 'menu' && (
        <MainMenu
          discovered={discovered}
          onPlay={() => {
            click();
            play();
          }}
          onSettings={() => {
            click();
            setShowSettings(true);
          }}
        />
      )}

      {phase === 'paused' && !showSettings && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-black/45 backdrop-blur-sm animate-fade-in">
          <div className="glass-strong mx-4 w-full max-w-sm rounded-3xl p-8 text-center">
            <div className="mb-1 text-xs font-semibold uppercase tracking-[0.3em] text-white/50">Paused</div>
            <h2 className="font-display mb-2 text-3xl font-extrabold tracking-tight">BRICKFLY</h2>
            <p className="mb-3 text-xs text-white/50">This session</p>
            {stats && (
              <div className="mb-6 grid grid-cols-3 gap-2">
                <PauseStat label="Flown" value={km.toFixed(km < 999.95 ? 1 : 0)} unit="km" />
                <PauseStat label="Top speed" value={String(Math.round(stats.topSpeed))} />
                <PauseStat
                  label="Landmarks"
                  value={String(stats.landmarks)}
                  note={stats.newLandmarks > 0 ? `${stats.newLandmarks} new` : undefined}
                />
              </div>
            )}
            <div className="flex flex-col gap-3">
              <button
                onClick={() => {
                  click();
                  resume();
                }}
                className="spring rounded-2xl bg-white px-6 py-3.5 text-sm font-bold text-black hover:scale-[1.03] active:scale-95"
              >
                Resume Flight
              </button>
              <button
                onClick={() => {
                  click();
                  setShowSettings(true);
                }}
                className="spring glass rounded-2xl px-6 py-3.5 text-sm font-semibold hover:scale-[1.03] active:scale-95"
              >
                Settings
              </button>
              {canShare && (
                <button
                  onClick={() => {
                    click();
                    copyShareLink();
                  }}
                  className="spring glass rounded-2xl px-6 py-3.5 text-sm font-semibold hover:scale-[1.03] active:scale-95"
                >
                  {copied ? 'Link copied' : manualUrl ? 'Copy the link below' : 'Share Location'}
                </button>
              )}
              {canShare && manualUrl && (
                <input
                  readOnly
                  value={manualUrl}
                  autoFocus
                  onFocus={(e) => e.target.select()}
                  aria-label="Share link"
                  className="glass w-full rounded-xl px-3 py-2 text-[11px] text-white/80 outline-none"
                />
              )}
              <button
                onClick={() => {
                  click();
                  quitToMenu();
                }}
                className="spring rounded-2xl px-6 py-3.5 text-sm font-semibold text-white/60 hover:text-white"
              >
                Main Menu
              </button>
            </div>
            <p className="mt-5 text-[11px] text-white/35">Press Esc to resume</p>
          </div>
        </div>
      )}

      {showSettings && (
        <SettingsPanel
          settings={settings}
          onChange={updateSettings}
          onClose={() => {
            click();
            setShowSettings(false);
          }}
        />
      )}

      {phase === 'boot' && <LoadingScreen />}

      {/* Cloud save runs in every phase; the account chip shows only in the menu
          so it never overlaps the in-flight minimap. Both no-op until accounts
          are configured. */}
      <CloudSync />
      {phase === 'menu' && <AccountButton />}
    </div>
  );
}

function PauseStat({ label, value, unit, note }: { label: string; value: string; unit?: string; note?: string }) {
  return (
    <div className="glass min-w-0 rounded-2xl px-1.5 py-3">
      <div className="whitespace-nowrap text-[9px] font-bold uppercase tracking-[0.15em] text-white/45">{label}</div>
      <div className="font-display mt-1 text-xl font-bold tabular-nums leading-none">
        {value}
        {unit && <span className="ml-0.5 text-[10px] font-semibold text-white/50">{unit}</span>}
      </div>
      <div className="mt-1 h-3 text-[10px] font-semibold leading-3 text-[#f7d354]">{note}</div>
    </div>
  );
}
