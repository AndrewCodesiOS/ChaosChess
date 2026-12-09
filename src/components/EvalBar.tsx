import React from 'react';
import type { Color } from 'chess.js';
import type { EvalResult } from '../engine/chessEngine';

interface EvalBarProps {
  evaluation: EvalResult;
  orientation: Color;
}

/**
 * Live vertical evaluation bar matching Lichess/Chess.com logistic win-probability curve.
 * Automatically flips vertically when the board orientation switches to Black.
 */
export const EvalBar: React.FC<EvalBarProps> = ({ evaluation, orientation }) => {
  const { cp, mateIn } = evaluation;

  // Logistic curve converting centipawns to White's visual percentage (clamped 4%..96% unless forced mate)
  let whitePercent = 50;
  if (mateIn !== null) {
    whitePercent = mateIn > 0 || (mateIn === 0 && cp > 0) ? 100 : 0;
  } else {
    const clampedCp = Math.max(-1500, Math.min(1500, cp));
    const winProb = 1 / (1 + Math.pow(10, -clampedCp / 420));
    whitePercent = Math.max(4, Math.min(96, Math.round(winProb * 1000) / 10));
  }

  // Format concise numeric label
  let label = '0.0';
  if (mateIn !== null) {
    label = mateIn === 0 ? '#' : `M${Math.abs(mateIn)}`;
  } else {
    const pawns = Math.abs(cp) / 100;
    label = pawns >= 10 ? pawns.toFixed(0) : pawns.toFixed(1);
  }

  const whiteAhead = mateIn !== null ? whitePercent === 100 : cp >= 0;

  // When White is on bottom (normal orientation), White fills from the bottom up.
  // When Black is on bottom (flipped), White fills from the top down.
  const whiteAtBottom = orientation === 'w';
  const showLabelAtBottom = whiteAtBottom ? whiteAhead : !whiteAhead;

  return (
    <div
      className="relative w-5 sm:w-6 wide:w-7 self-stretch rounded-l-xl overflow-hidden bg-[#1E242E] select-none shrink-0 border-r border-slate-900/15 dark:border-white/10"
      aria-label={`Position evaluation ${whiteAhead ? 'White' : 'Black'} ${label}`}
      title={`Evaluation: ${whiteAhead ? '+' : '-'}${label}`}
    >
      {/* White evaluation fill */}
      <div
        className="absolute inset-x-0 bg-[#F1F5F9] transition-[height] duration-300 ease-out"
        style={{
          height: `${whitePercent}%`,
          bottom: whiteAtBottom ? 0 : 'auto',
          top: whiteAtBottom ? 'auto' : 0,
        }}
      />

      {/* Midpoint equilibrium hairline */}
      <span className="absolute inset-x-0 top-1/2 h-px bg-slate-500/45 pointer-events-none" />

      {/* Score readout pinned inside the favored side */}
      <span
        className={`absolute inset-x-0 text-center font-mono text-[9px] sm:text-[10px] font-bold leading-none px-0.5 pointer-events-none ${
          showLabelAtBottom ? 'bottom-1.5' : 'top-1.5'
        } ${whiteAhead ? 'text-[#111418]' : 'text-[#F1F5F9]'}`}
      >
        {label}
      </span>
    </div>
  );
};
