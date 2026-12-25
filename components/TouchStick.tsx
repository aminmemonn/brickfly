'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getGame } from '@/game/game';

/** How far the knob can travel from centre, in px. */
const TRAVEL = 44;

export default function TouchStick() {
  const baseRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const release = useCallback(() => {
    pointer.current = null;
    setKnob({ x: 0, y: 0 });
    getGame()?.setStick(0, 0);
  }, []);

  // Never leave the plane holding a stick nobody is touching.
  useEffect(() => {
    window.addEventListener('blur', release);
    return () => {
      window.removeEventListener('blur', release);
      release();
    };
  }, [release]);

  const steer = (e: React.PointerEvent) => {
    const base = baseRef.current;
    if (!base) return;
    const r = base.getBoundingClientRect();
    let x = e.clientX - (r.left + r.width / 2);
    let y = e.clientY - (r.top + r.height / 2);
    const len = Math.hypot(x, y);
    if (len > TRAVEL) {
      x *= TRAVEL / len;
      y *= TRAVEL / len;
    }
    setKnob({ x, y });
    getGame()?.setStick(x / TRAVEL, y / TRAVEL);
  };

  return (
    <div
      ref={baseRef}
      onPointerDown={(e) => {
        if (pointer.current !== null) return;
        pointer.current = e.pointerId;
        e.currentTarget.setPointerCapture(e.pointerId);
        steer(e);
      }}
      onPointerMove={(e) => {
        if (e.pointerId === pointer.current) steer(e);
      }}
      onPointerUp={(e) => {
        if (e.pointerId === pointer.current) release();
      }}
      onLostPointerCapture={(e) => {
        if (e.pointerId === pointer.current) release();
      }}
      className="glass pointer-events-auto relative h-32 w-32 touch-none rounded-full"
    >
      <div className="absolute left-1/2 top-1/2 h-px w-16 -translate-x-1/2 bg-white/15" />
      <div className="absolute left-1/2 top-1/2 h-16 w-px -translate-y-1/2 bg-white/15" />
      <div
        className="absolute left-1/2 top-1/2 -ml-7 -mt-7 h-14 w-14 rounded-full border-2 border-black/30 bg-[#f7d354] shadow-lg"
        style={{ transform: `translate(${knob.x}px, ${knob.y}px)` }}
      />
    </div>
  );
}
