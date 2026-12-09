import React, { useEffect, useState } from 'react';
import type { PieceStyleId } from '../types/chess';
import { ChessPiece } from './ChessPiece';

interface SplashScreenProps {
  pieceStyle: PieceStyleId;
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({ pieceStyle, onComplete }) => {
  const [fadingOut, setFadingOut] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReduced ? 600 : 2000;
    const fadeMs = prefersReduced ? 150 : 320;

    const fadeTimer = window.setTimeout(() => setFadingOut(true), holdMs);
    const doneTimer = window.setTimeout(() => onComplete(), holdMs + fadeMs);

    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  const handleSkip = () => {
    if (fadingOut) return;
    setFadingOut(true);
    window.setTimeout(() => onComplete(), 180);
  };

  return (
    <div
      role="status"
      aria-label="Loading Chaos Chess"
      onClick={handleSkip}
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#F4F5F7] dark:bg-[#0E1116] text-slate-900 dark:text-slate-50 px-6 select-none cursor-pointer transition-opacity duration-300 ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Architectural 2x2 Board Tile Emblem with King & Mystery Mark */}
      <div className="animate-splash-emblem relative w-24 h-24 rounded-2xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl overflow-hidden grid grid-cols-2 grid-rows-2">
        <div className="bg-[#EEF1F4] dark:bg-[#222936]" />
        <div className="bg-[#8CA0B3] dark:bg-[#141923] flex items-center justify-center">
          <span className="font-display text-sm font-semibold text-amber-300/90 dark:text-amber-400/85">
            ?
          </span>
        </div>
        <div className="bg-[#8CA0B3] dark:bg-[#141923] flex items-center justify-center">
          <span className="font-display text-sm font-semibold text-teal-100/90 dark:text-teal-400/85">
            ?
          </span>
        </div>
        <div className="bg-[#EEF1F4] dark:bg-[#222936]" />

        {/* Centered Chess King */}
        <div className="absolute inset-0 flex items-center justify-center drop-shadow-[0_6px_14px_rgba(0,0,0,0.35)]">
          <ChessPiece type="k" color="w" styleId={pieceStyle} className="w-16 h-16" />
        </div>

        {/* Crisp inner corner framing */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-1.5 rounded-xl border border-white/30 dark:border-white/10"
        />
      </div>

      {/* Wordmark */}
      <h1 className="animate-splash-title mt-6 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
        Chaos Chess
      </h1>

      {/* Quiet Unboxed Tagline */}
      <p className="animate-splash-sub mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
        <span>Classic strategy</span>
        <span aria-hidden="true">·</span>
        <span>Hidden mystery tiles</span>
      </p>

      {/* Hairline Progress Reveal */}
      <div className="mt-7 w-36 h-[2px] rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
        <div className="animate-splash-bar h-full w-full bg-[#0F766E] dark:bg-teal-400" />
      </div>
    </div>
  );
};
