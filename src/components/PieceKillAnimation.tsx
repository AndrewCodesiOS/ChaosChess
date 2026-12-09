import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import type { PieceKillStyle, PieceStyleId } from '../types/chess';
import { ChessPiece } from './ChessPiece';

export const ALL_KILL_STYLES: readonly PieceKillStyle[] = [
  'topple_fade',
  'slice_horizontal',
  'slice_vertical',
  'explode',
  'shatter_glass',
] as const;

export function pickRandomKillStyle(): PieceKillStyle {
  return ALL_KILL_STYLES[Math.floor(Math.random() * ALL_KILL_STYLES.length)];
}

interface PieceKillAnimationProps {
  piece: PieceSymbol;
  color: Color;
  pieceStyle: PieceStyleId;
  style: PieceKillStyle;
}

const EXPLODE_DEBRIS: Array<{
  dx: string;
  dy: string;
  rot: string;
  size: number;
  fill: string;
}> = [
  { dx: '-58%', dy: '-48%', rot: '-160deg', size: 7, fill: '#F97316' },
  { dx: '54%', dy: '-52%', rot: '140deg', size: 6, fill: '#FACC15' },
  { dx: '-64%', dy: '12%', rot: '-120deg', size: 8, fill: '#EF4444' },
  { dx: '62%', dy: '16%', rot: '135deg', size: 7, fill: '#FB923C' },
  { dx: '-28%', dy: '-66%', rot: '-190deg', size: 5, fill: '#FDE047' },
  { dx: '26%', dy: '-64%', rot: '185deg', size: 6, fill: '#F87171' },
  { dx: '-42%', dy: '46%', rot: '-95deg', size: 6, fill: '#F59E0B' },
  { dx: '40%', dy: '48%', rot: '110deg', size: 5, fill: '#FCA5A5' },
];

const GLASS_SHARDS: Array<{
  clipPath: string;
  sx: string;
  sy: string;
  srot: string;
}> = [
  {
    clipPath: 'polygon(0% 0%, 54% 0%, 49% 49%, 0% 44%)',
    sx: '-22%',
    sy: '-16%',
    srot: '-34deg',
  },
  {
    clipPath: 'polygon(54% 0%, 100% 0%, 100% 47%, 49% 49%)',
    sx: '22%',
    sy: '-18%',
    srot: '36deg',
  },
  {
    clipPath: 'polygon(0% 44%, 49% 49%, 25% 100%, 0% 100%)',
    sx: '-28%',
    sy: '6%',
    srot: '-48deg',
  },
  {
    clipPath: 'polygon(49% 49%, 100% 47%, 100% 100%, 73% 100%)',
    sx: '28%',
    sy: '8%',
    srot: '52deg',
  },
  {
    clipPath: 'polygon(25% 100%, 49% 49%, 73% 100%)',
    sx: '2%',
    sy: '14%',
    srot: '24deg',
  },
];

export const PieceKillAnimation: React.FC<PieceKillAnimationProps> = ({
  piece,
  color,
  pieceStyle,
  style,
}) => {
  if (style === 'topple_fade') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <div
          aria-hidden="true"
          className="absolute bottom-[6%] left-[22%] right-[12%] h-[18%] rounded-full bg-slate-900/25 dark:bg-white/20 blur-[2px] animate-kill-dust"
        />
        <div className="w-[92%] h-[92%] animate-kill-topple">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>
      </div>
    );
  }

  if (style === 'slice_horizontal') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        {/* Top half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-h-top"
          style={{ clipPath: 'inset(0 0 49% 0)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Bottom half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-h-bottom"
          style={{ clipPath: 'inset(50% 0 0 0)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Razor-bright horizontal slash flash */}
        <div
          aria-hidden="true"
          className="absolute left-[-10%] right-[-10%] top-1/2 -translate-y-1/2 h-[4px] rounded-full bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_12px_rgba(251,191,36,0.95)] animate-kill-slash-h"
        />
      </div>
    );
  }

  if (style === 'slice_vertical') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        {/* Left half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-v-left"
          style={{ clipPath: 'inset(0 49% 0 0)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Right half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-v-right"
          style={{ clipPath: 'inset(0 0 0 50%)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Razor-bright vertical slash flash */}
        <div
          aria-hidden="true"
          className="absolute top-[-10%] bottom-[-10%] left-1/2 -translate-x-1/2 w-[4px] rounded-full bg-gradient-to-b from-transparent via-white to-transparent shadow-[0_0_12px_rgba(251,191,36,0.95)] animate-kill-slash-v"
        />
      </div>
    );
  }

  if (style === 'explode') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        {/* Swelling & blasting piece */}
        <div className="w-[92%] h-[92%] animate-kill-explode-piece">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>

        {/* Fiery explosion core & shockwave */}
        <svg
          viewBox="0 0 64 64"
          className="absolute -inset-[22%] w-[144%] h-[144%] overflow-visible"
          fill="none"
          aria-hidden="true"
        >
          <circle
            cx="32"
            cy="32"
            r="16"
            fill="#F97316"
            fillOpacity="0.72"
            className="animate-kill-explode-core"
            style={{ transformOrigin: '32px 32px' }}
          />
          <circle
            cx="32"
            cy="32"
            r="10"
            fill="#FEF08A"
            fillOpacity="0.92"
            className="animate-kill-explode-core"
            style={{ transformOrigin: '32px 32px' }}
          />
          <circle
            cx="32"
            cy="32"
            r="22"
            stroke="#FB923C"
            strokeWidth="3"
            className="animate-kill-explode-ring"
            style={{ transformOrigin: '32px 32px' }}
          />
        </svg>

        {/* Flying radial debris */}
        {EXPLODE_DEBRIS.map((d, idx) => (
          <span
            key={idx}
            aria-hidden="true"
            className="absolute rounded-[2px] animate-kill-debris"
            style={
              {
                width: `${d.size}px`,
                height: `${d.size}px`,
                backgroundColor: d.fill,
                '--dx': d.dx,
                '--dy': d.dy,
                '--rot': d.rot,
              } as React.CSSProperties
            }
          />
        ))}
      </div>
    );
  }

  // shatter_glass: fracture flash + 5 interlocking glass shards of the real piece
  return (
    <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
      {GLASS_SHARDS.map((shard, idx) => (
        <div
          key={idx}
          className="absolute inset-0 flex items-center justify-center animate-kill-glass-shard drop-shadow-[0_0_4px_rgba(224,242,254,0.85)]"
          style={
            {
              clipPath: shard.clipPath,
              '--sx': shard.sx,
              '--sy': shard.sy,
              '--srot': shard.srot,
            } as React.CSSProperties
          }
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>
      ))}

      {/* Crystalline fracture web flash */}
      <svg
        viewBox="0 0 64 64"
        className="absolute -inset-[10%] w-[120%] h-[120%] animate-kill-glass-cracks"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M32 32L10 10M32 32L56 12M32 32L6 40M32 32L58 42M32 32L20 58M32 32L46 58"
          stroke="#E0F2FE"
          strokeWidth="2.4"
          strokeLinecap="round"
        />
        <polygon
          points="20,18 32,12 46,20 48,38 32,50 16,38"
          stroke="#BAE6FD"
          strokeWidth="1.6"
          strokeOpacity="0.85"
        />
      </svg>
    </div>
  );
};
