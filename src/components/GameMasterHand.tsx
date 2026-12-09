import React from 'react';
import type { Color, Square } from 'chess.js';
import type { BoardTrap } from '../types/chess';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function squareToPercent(sq: Square, orientation: Color): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankNum = Number(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return {
    x: col * 12.5 + 6.25,
    y: row * 12.5 + 6.25,
  };
}

interface MasterHandSvgProps {
  pose?: 'hover' | 'place' | 'emblem';
  className?: string;
}

/**
 * Sculpted floating white-gloved right hand modeled after classic arena boss Master Hand,
 * crafted in Omen's clean architectural SVG vector style.
 */
export const MasterHandSvg: React.FC<MasterHandSvgProps> = ({
  pose = 'hover',
  className = 'w-full h-full',
}) => {
  const uid = `gm-hand-${pose}`;
  const isPlacing = pose === 'place';

  return (
    <svg
      viewBox="0 0 80 88"
      fill="none"
      className={className}
      aria-hidden="true"
      style={{
        filter: isPlacing
          ? 'drop-shadow(0 4px 5px rgba(15, 23, 42, 0.48))'
          : 'drop-shadow(0 12px 12px rgba(15, 23, 42, 0.45))',
      }}
    >
      <defs>
        <linearGradient id={`${uid}-glove`} x1="18%" y1="6%" x2="86%" y2="94%">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#EFF3F8" />
          <stop offset="100%" stopColor="#CBD5E1" />
        </linearGradient>
        <linearGradient id={`${uid}-cuff`} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#E2E8F0" />
          <stop offset="100%" stopColor="#94A3B8" />
        </linearGradient>
        <linearGradient id={`${uid}-shadow`} x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#475569" stopOpacity="0.1" />
        </linearGradient>
      </defs>

      {/* Flared floating glove cuff (no arm attached — pure floating Master Hand) */}
      <path
        d="M27 10C34 7.5 46 7.5 53 10L57 22.5C48 25.5 32 25.5 23 22.5L27 10Z"
        fill={`url(#${uid}-cuff)`}
        stroke="#0F172A"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      {/* Hollow cuff opening ellipse */}
      <ellipse
        cx="40"
        cy="10.2"
        rx="13"
        ry="3.6"
        fill="#1E293B"
        stroke="#0F172A"
        strokeWidth="2"
      />

      {/* Sculpted palm + outstretched fingers pointing downward over the board */}
      {isPlacing ? (
        /* Snapping / planting pose: index & middle fingers pressing directly down onto the square */
        <g stroke="#0F172A" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M23 22.5C20 27 17.5 33 15 39C12.5 44.5 14 48.5 18 49C21.5 49.4 23.5 45 25.5 40.5
               L26 57C26 62 29 66 32.5 66C36 66 38 62.5 38.5 57.5
               L39 74C39 78.5 42 81.5 45 81.5C48.5 81.5 51 78.5 51 74
               L51 53.5C51 57.5 53.8 60.5 57 60.5C60.2 60.5 62.5 57.5 62 53
               L60.5 37.5C60 30.5 58.8 26 57 22.5
               C48 25.5 32 25.5 23 22.5Z"
            fill={`url(#${uid}-glove)`}
          />
          {/* Classic 3 glove back-seam lines */}
          <path d="M33 28.5L32 41" stroke="#64748B" strokeWidth="1.7" />
          <path d="M42.5 28.5L43 42.5" stroke="#64748B" strokeWidth="1.7" />
          <path d="M51.5 28L53 40" stroke="#64748B" strokeWidth="1.7" />
          {/* Knuckle ridge highlight */}
          <path d="M27.5 44.5C35 46.5 48 46 57.5 43" stroke="#94A3B8" strokeWidth="1.5" />
        </g>
      ) : (
        /* Menacing hovering Master Hand pose: floating upright/poised fingers splayed gracefully */
        <g stroke="#0F172A" strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M23 22.5C19.5 27.5 16.5 34.5 13.5 42C11.2 47.5 13 52 17.2 52.5C20.8 53 23.5 48.5 26 43
               L25.5 64C25.5 68.8 28.2 72 31.5 72C34.8 72 37 69 37.5 64
               L38.5 74.5C38.8 79 41.5 82 44.8 82C48 82 50.5 79 50.5 74.5
               L51 67C51.5 71 54.2 73.5 57.2 73.5C60.4 73.5 62.5 70.5 62.2 65.5
               L61.2 51.5C62.8 54 65.2 55 67.4 53.6C69.8 52 70.2 48 68.5 43.5
               L62.5 30C60.5 26.2 59 24 57 22.5
               C48 25.5 32 25.5 23 22.5Z"
            fill={`url(#${uid}-glove)`}
          />
          {/* Iconic 3 stitched glove dorsal lines */}
          <path d="M32.5 29L31.5 44.5" stroke="#64748B" strokeWidth="1.7" />
          <path d="M42 29L42.5 46" stroke="#64748B" strokeWidth="1.7" />
          <path d="M51 28.5L53 43.5" stroke="#64748B" strokeWidth="1.7" />
          {/* Subtle palm/knuckle contour */}
          <path d="M27.5 48.5C36 51 49.5 50.5 59.5 46.5" stroke={`url(#${uid}-shadow)`} strokeWidth="2.4" />
        </g>
      )}
    </svg>
  );
};

interface GameMasterDealerOverlayProps {
  tiles: BoardTrap[];
  orientation: Color;
  activeIndex: number; // -1 entering, 0..tiles.length-1 placing tile i, >= tiles.length exiting
  isStamping: boolean;
  onSkip: () => void;
}

/**
 * Full-board choreography overlay showing the Game Master's floating white-gloved hand
 * sweeping across the chessboard and stamping mystery tiles into place before the match begins.
 */
export const GameMasterDealerOverlay: React.FC<GameMasterDealerOverlayProps> = ({
  tiles,
  orientation,
  activeIndex,
  isStamping,
  onSkip,
}) => {
  const isEntering = activeIndex < 0;
  const isExiting = activeIndex >= tiles.length;
  const currentTile = !isEntering && !isExiting ? tiles[activeIndex] : null;

  const target = currentTile
    ? squareToPercent(currentTile.square, orientation)
    : isEntering
      ? { x: 50, y: -14 }
      : { x: 50, y: -18 };

  return (
    <div
      className="absolute inset-0 z-30 pointer-events-auto overflow-hidden"
      aria-live="polite"
      aria-label="Game Master placing mystery tiles"
    >
      {/* Subtle theatrical vignette while the Game Master arms the board */}
      <div className="absolute inset-0 bg-slate-950/12 pointer-events-none transition-opacity duration-300" />

      {/* Radial sealing ripple on the currently stamped square */}
      {currentTile && isStamping && (
        <div
          key={`stamp-${currentTile.square}-${activeIndex}`}
          className="absolute w-[12.5%] h-[12.5%] pointer-events-none flex items-center justify-center"
          style={{
            left: `${target.x - 6.25}%`,
            top: `${target.y - 6.25}%`,
          }}
        >
          <span className="w-full h-full rounded-full border-2 border-teal-400/90 bg-teal-400/20 animate-tile-stamp" />
        </div>
      )}

      {/* Ground shadow tracking beneath the floating Master Hand */}
      <div
        className="absolute pointer-events-none transition-all duration-220 ease-out"
        style={{
          left: `${target.x}%`,
          top: `${target.y}%`,
          width: isStamping ? '14%' : '18%',
          height: isStamping ? '5%' : '6.5%',
          transform: `translate(-50%, ${isStamping ? '10%' : '45%'})`,
          opacity: isEntering || isExiting ? 0 : isStamping ? 0.55 : 0.34,
        }}
      >
        <div className="w-full h-full rounded-full bg-slate-950 blur-[4px]" />
      </div>

      {/* The Floating White-Gloved Master Hand */}
      <div
        className="absolute pointer-events-none transition-all duration-220 ease-out"
        style={{
          left: `${target.x}%`,
          top: `${target.y}%`,
          width: '21%',
          height: '23%',
          transform: isEntering || isExiting
            ? 'translate(-52%, -130%) scale(0.95)'
            : isStamping
              ? 'translate(-52%, -86%) scale(0.88) rotate(-7deg)'
              : 'translate(-52%, -106%) scale(1.02) rotate(3deg)',
          opacity: isEntering || isExiting ? 0 : 1,
        }}
      >
        <MasterHandSvg pose={isStamping ? 'place' : 'hover'} />
      </div>

      {/* Unobtrusive status bar + instant Skip button */}
      <div className="absolute bottom-2.5 inset-x-0 flex justify-center pointer-events-none">
        <div className="pointer-events-auto inline-flex items-center gap-2.5 rounded-lg border border-slate-700/80 bg-[#111418]/90 backdrop-blur-md px-3 py-1.5 text-xs text-slate-100 shadow-lg">
          <span className="font-medium">
            Game Master arming tiles ({Math.min(Math.max(activeIndex + 1, 0), tiles.length)}/{tiles.length})
          </span>
          <button
            type="button"
            onClick={onSkip}
            className="text-teal-400 hover:text-teal-300 font-semibold cursor-pointer pl-1 border-l border-slate-700"
          >
            Skip
          </button>
        </div>
      </div>
    </div>
  );
};
