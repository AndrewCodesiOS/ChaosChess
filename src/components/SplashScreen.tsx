import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { PieceStyleId } from '../types/chess';
import { ChessPiece } from './ChessPiece';

interface SplashScreenProps {
  pieceStyle: PieceStyleId;
  onRevealApp: () => void;
  onComplete: () => void;
}

export const SplashScreen: React.FC<SplashScreenProps> = ({
  pieceStyle,
  onRevealApp,
  onComplete,
}) => {
  const [fadingOut, setFadingOut] = useState(false);
  const startedFadeRef = useRef(false);
  const finishedRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const rafsRef = useRef<number[]>([]);

  const clearScheduled = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    for (const id of rafsRef.current) window.cancelAnimationFrame(id);
    rafsRef.current = [];
  }, []);

  const beginFadeOut = useCallback(
    (fadeMs: number) => {
      if (startedFadeRef.current) return;
      startedFadeRef.current = true;
      clearScheduled();

      // Mount the main app behind this still-opaque curtain first, then wait 2 frames
      // so the board & header complete initial layout/paint before cross-fading smoothly.
      onRevealApp();

      const raf1 = window.requestAnimationFrame(() => {
        const raf2 = window.requestAnimationFrame(() => {
          setFadingOut(true);
          const doneTimer = window.setTimeout(() => {
            if (finishedRef.current) return;
            finishedRef.current = true;
            onComplete();
          }, fadeMs);
          timersRef.current.push(doneTimer);
        });
        rafsRef.current.push(raf2);
      });
      rafsRef.current.push(raf1);
    },
    [clearScheduled, onComplete, onRevealApp]
  );

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const holdMs = prefersReduced ? 450 : 1350;
    const fadeMs = prefersReduced ? 160 : 320;

    const holdTimer = window.setTimeout(() => beginFadeOut(fadeMs), holdMs);
    timersRef.current.push(holdTimer);

    return () => {
      clearScheduled();
    };
  }, [beginFadeOut, clearScheduled]);

  const handleSkip = () => {
    beginFadeOut(220);
  };

  return (
    <div
      role="status"
      aria-label="Loading Chaos Chess"
      onClick={handleSkip}
      className={`fixed inset-0 z-50 h-dvh w-screen overflow-hidden flex flex-col items-center justify-center bg-[#F4F5F7] dark:bg-[#0E1116] text-slate-900 dark:text-slate-50 px-6 select-none touch-none cursor-pointer transition-opacity duration-300 ease-out [transform:translate3d(0,0,0)] will-change-[opacity] ${
        fadingOut ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      <div className="animate-splash-content flex flex-col items-center">
        {/* Architectural 2x2 Board Tile Emblem with King & Mystery Mark */}
        <div className="relative w-24 h-24 rounded-2xl border border-slate-300/80 dark:border-slate-700/80 shadow-xl overflow-hidden grid grid-cols-2 grid-rows-2">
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
        <h1 className="mt-6 font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
          Chaos Chess
        </h1>

        {/* Quiet Unboxed Tagline */}
        <p className="mt-2 text-xs sm:text-sm text-slate-500 dark:text-slate-400 flex items-center gap-2">
          <span>Classic strategy</span>
          <span aria-hidden="true">·</span>
          <span>Hidden mystery tiles</span>
        </p>

        {/* Hairline Progress Reveal */}
        <div className="mt-7 w-36 h-[2px] rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div className="animate-splash-bar h-full w-full bg-[#0F766E] dark:bg-teal-400" />
        </div>
      </div>
    </div>
  );
};
