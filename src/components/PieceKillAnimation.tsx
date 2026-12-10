import React, { useId } from 'react';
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

// 6 interlocking blasted fragments of the actual chess piece
const EXPLODE_CHUNKS: Array<{
  clipPath: string;
  dx: string;
  dy: string;
  rot: string;
}> = [
  {
    clipPath: 'polygon(0% 0%, 52% 0%, 48% 42%, 14% 48%, 0% 34%)',
    dx: '-78%',
    dy: '-72%',
    rot: '-195deg',
  },
  {
    clipPath: 'polygon(52% 0%, 100% 0%, 100% 38%, 74% 48%, 48% 42%)',
    dx: '82%',
    dy: '-68%',
    rot: '185deg',
  },
  {
    clipPath: 'polygon(0% 34%, 14% 48%, 46% 58%, 22% 100%, 0% 100%)',
    dx: '-92%',
    dy: '28%',
    rot: '-145deg',
  },
  {
    clipPath: 'polygon(74% 48%, 100% 38%, 100% 100%, 76% 100%, 54% 58%)',
    dx: '94%',
    dy: '32%',
    rot: '155deg',
  },
  {
    clipPath: 'polygon(14% 48%, 48% 42%, 74% 48%, 54% 58%, 46% 58%)',
    dx: '-8%',
    dy: '-95%',
    rot: '-230deg',
  },
  {
    clipPath: 'polygon(46% 58%, 54% 58%, 76% 100%, 22% 100%)',
    dx: '14%',
    dy: '62%',
    rot: '118deg',
  },
];

// 12 directional incandescent sparks & embers (translated on full-square wrappers so % = full square)
const EXPLODE_SPARKS: Array<{
  dx: string;
  dy: string;
  ang: string;
  len: number;
  thick: number;
  fill: string;
  glow: string;
  delay: string;
}> = [
  { dx: '-118%', dy: '-76%', ang: '-148deg', len: 13, thick: 2.5, fill: '#FEF9C3', glow: '#F97316', delay: '0ms' },
  { dx: '115%', dy: '-82%', ang: '-35deg', len: 14, thick: 2.5, fill: '#FEF08A', glow: '#FB923C', delay: '10ms' },
  { dx: '-128%', dy: '14%', ang: '174deg', len: 12, thick: 2.5, fill: '#FDE047', glow: '#EF4444', delay: '20ms' },
  { dx: '126%', dy: '18%', ang: '8deg', len: 13, thick: 2.5, fill: '#FEF9C3', glow: '#F97316', delay: '15ms' },
  { dx: '-46%', dy: '-124%', ang: '-110deg', len: 11, thick: 2, fill: '#FFFBEB', glow: '#F59E0B', delay: '5ms' },
  { dx: '42%', dy: '-122%', ang: '-70deg', len: 12, thick: 2, fill: '#FEF08A', glow: '#F97316', delay: '15ms' },
  { dx: '-94%', dy: '78%', ang: '140deg', len: 10, thick: 2.5, fill: '#FB923C', glow: '#DC2626', delay: '25ms' },
  { dx: '96%', dy: '74%', ang: '38deg', len: 10, thick: 2.5, fill: '#FDBA74', glow: '#EF4444', delay: '20ms' },
  { dx: '-78%', dy: '-24%', ang: '-162deg', len: 8, thick: 3, fill: '#F97316', glow: '#EA580C', delay: '35ms' },
  { dx: '80%', dy: '-26%', ang: '-18deg', len: 8, thick: 3, fill: '#FACC15', glow: '#F97316', delay: '30ms' },
  { dx: '-24%', dy: '96%', ang: '104deg', len: 9, thick: 2, fill: '#FCA5A5', glow: '#EF4444', delay: '35ms' },
  { dx: '28%', dy: '94%', ang: '74deg', len: 9, thick: 2, fill: '#FDE047', glow: '#EA580C', delay: '25ms' },
];

// 5 billowing warm-charcoal smoke plumes that blossom after the flash
const EXPLODE_SMOKE: Array<{
  sx: string;
  sy: string;
  size: string;
  delay: string;
}> = [
  { sx: '-28%', sy: '-36%', size: '56%', delay: '20ms' },
  { sx: '30%', sy: '-32%', size: '52%', delay: '55ms' },
  { sx: '2%', sy: '-48%', size: '62%', delay: '0ms' },
  { sx: '-34%', sy: '10%', size: '44%', delay: '70ms' },
  { sx: '32%', sy: '14%', size: '46%', delay: '45ms' },
];

// Crisp blade impact sparks for horizontal & vertical slices
const SLICE_H_SPARKS = [
  { dx: '-64%', dy: '-34%', ang: '-152deg', delay: '10ms' },
  { dx: '-36%', dy: '38%', ang: '132deg', delay: '30ms' },
  { dx: '44%', dy: '-42%', ang: '-44deg', delay: '20ms' },
  { dx: '72%', dy: '26%', ang: '20deg', delay: '40ms' },
  { dx: '12%', dy: '-54%', ang: '-78deg', delay: '15ms' },
];

const SLICE_V_SPARKS = [
  { dx: '-48%', dy: '-38%', ang: '-142deg', delay: '25ms' },
  { dx: '50%', dy: '-36%', ang: '-36deg', delay: '20ms' },
  { dx: '-62%', dy: '18%', ang: '164deg', delay: '35ms' },
  { dx: '64%', dy: '16%', ang: '14deg', delay: '30ms' },
];

// 7 interlocking Voronoi crystal shards of the real chess piece
const GLASS_SHARDS: Array<{
  clipPath: string;
  sx: string;
  sy: string;
  srot: string;
  delay: string;
}> = [
  {
    clipPath: 'polygon(0% 0%, 48% 0%, 44% 38%, 18% 42%, 0% 30%)',
    sx: '-36%',
    sy: '-24%',
    srot: '-48deg',
    delay: '0ms',
  },
  {
    clipPath: 'polygon(48% 0%, 100% 0%, 100% 32%, 78% 42%, 44% 38%)',
    sx: '38%',
    sy: '-26%',
    srot: '52deg',
    delay: '12ms',
  },
  {
    clipPath: 'polygon(0% 30%, 18% 42%, 42% 62%, 18% 76%, 0% 68%)',
    sx: '-48%',
    sy: '2%',
    srot: '-68deg',
    delay: '18ms',
  },
  {
    clipPath: 'polygon(78% 42%, 100% 32%, 100% 70%, 80% 76%, 58% 62%)',
    sx: '50%',
    sy: '4%',
    srot: '70deg',
    delay: '8ms',
  },
  {
    clipPath: 'polygon(18% 42%, 44% 38%, 78% 42%, 58% 62%, 42% 62%)',
    sx: '2%',
    sy: '-16%',
    srot: '34deg',
    delay: '0ms',
  },
  {
    clipPath: 'polygon(0% 68%, 18% 76%, 42% 62%, 50% 100%, 0% 100%)',
    sx: '-30%',
    sy: '24%',
    srot: '-56deg',
    delay: '24ms',
  },
  {
    clipPath: 'polygon(42% 62%, 58% 62%, 80% 76%, 100% 70%, 100% 100%, 50% 100%)',
    sx: '32%',
    sy: '24%',
    srot: '58deg',
    delay: '16ms',
  },
];

const GLASS_SPARKLES = [
  { dx: '-58%', dy: '-44%', delay: '0ms' },
  { dx: '60%', dy: '-40%', delay: '30ms' },
  { dx: '-68%', dy: '18%', delay: '55ms' },
  { dx: '66%', dy: '22%', delay: '20ms' },
  { dx: '-18%', dy: '-62%', delay: '40ms' },
  { dx: '22%', dy: '48%', delay: '65ms' },
];

export const PieceKillAnimation: React.FC<PieceKillAnimationProps> = ({
  piece,
  color,
  pieceStyle,
  style,
}) => {
  const uid = useId();

  // 1. TOPPLE & FADE — Impact recoil, gravity slam, double bounce & directional dust cloud
  if (style === 'topple_fade') {
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-visible">
        {/* Strike impact ripple on left flank */}
        <span
          aria-hidden="true"
          className="absolute left-[10%] top-[36%] w-[36%] h-[36%] rounded-full border-2 border-amber-200/90 shadow-[0_0_10px_rgba(251,191,36,0.75)] animate-kill-topple-impact"
        />

        {/* Elongating grounding shadow */}
        <div
          aria-hidden="true"
          className="absolute bottom-[6%] left-[18%] right-[-8%] h-[16%] rounded-full bg-slate-950/35 dark:bg-black/55 blur-[2.5px] animate-kill-topple-shadow"
        />

        {/* 3 directional dust puffs bursting out when the piece slams down */}
        <div
          aria-hidden="true"
          className="absolute bottom-[6%] left-[38%] w-[34%] h-[22%] rounded-full bg-slate-300/65 dark:bg-slate-200/35 blur-[2px] animate-kill-dust"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-[10%] left-[60%] w-[28%] h-[18%] rounded-full bg-slate-300/55 dark:bg-slate-200/30 blur-[2px] animate-kill-dust-far"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-[4%] left-[22%] w-[24%] h-[15%] rounded-full bg-slate-400/45 dark:bg-slate-300/25 blur-[1.5px] animate-kill-dust-near"
        />

        {/* Knocked-down piece */}
        <div className="w-[92%] h-[92%] animate-kill-topple">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>
      </div>
    );
  }

  // 2. HORIZONTAL SLICE — 7° diagonal katana cut, luminous crescent flash, seam sparks, dramatic slip & tumble
  if (style === 'slice_horizontal') {
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-visible">
        {/* Landing dust puff when top half hits the board */}
        <div
          aria-hidden="true"
          className="absolute bottom-[4%] right-[-14%] w-[36%] h-[18%] rounded-full bg-slate-300/55 dark:bg-slate-200/30 blur-[2px] animate-kill-slice-dust"
        />

        {/* Top sliced half (7° diagonal plane) */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-h-top"
          style={{ clipPath: 'polygon(0% 0%, 100% 0%, 100% 43%, 0% 54%)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Bottom sliced half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-h-bottom"
          style={{ clipPath: 'polygon(0% 54%, 100% 43%, 100% 100%, 0% 100%)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Tapered katana crescent slash flash */}
        <div
          aria-hidden="true"
          className="absolute -left-[22%] w-[144%] top-1/2 -translate-y-1/2 -rotate-[6deg] overflow-visible"
        >
          <svg
            viewBox="0 0 120 24"
            className="w-full h-auto overflow-visible animate-kill-slash-h"
            fill="none"
          >
            <defs>
              <linearGradient id={`katanaH-${uid}`} x1="0" y1="0.5" x2="1" y2="0.5">
                <stop offset="0%" stopColor="#F59E0B" stopOpacity="0" />
                <stop offset="28%" stopColor="#FEF08A" stopOpacity="0.95" />
                <stop offset="55%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="82%" stopColor="#BAE6FD" stopOpacity="0.9" />
                <stop offset="100%" stopColor="#38BDF8" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M2 12 Q60 4 118 12 Q60 20 2 12 Z"
              fill={`url(#katanaH-${uid})`}
              style={{ filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.9))' }}
            />
            <path d="M12 12 Q60 9.5 108 12 Q60 14.5 12 12 Z" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Seam impact sparks (full-square wrappers for accurate travel) */}
        {SLICE_H_SPARKS.map((sp, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center animate-kill-slice-spark"
            style={
              {
                '--dx': sp.dx,
                '--dy': sp.dy,
                animationDelay: sp.delay,
              } as React.CSSProperties
            }
          >
            <span
              className="block rounded-full bg-amber-100 shadow-[0_0_6px_#F59E0B]"
              style={{
                width: '9px',
                height: '2px',
                transform: `rotate(${sp.ang})`,
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  // 3. VERTICAL SLICE — Overhead cleave, downward beam, ground sparks, symmetrical split & bounce
  if (style === 'slice_vertical') {
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-visible">
        {/* Twin side dust puffs when halves hit the board */}
        <div
          aria-hidden="true"
          className="absolute bottom-[4%] left-[-16%] w-[32%] h-[16%] rounded-full bg-slate-300/55 dark:bg-slate-200/30 blur-[2px] animate-kill-slice-dust"
        />
        <div
          aria-hidden="true"
          className="absolute bottom-[4%] right-[-16%] w-[32%] h-[16%] rounded-full bg-slate-300/55 dark:bg-slate-200/30 blur-[2px] animate-kill-slice-dust"
        />

        {/* Left cleaved half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-v-left"
          style={{ clipPath: 'polygon(0% 0%, 53% 0%, 47% 100%, 0% 100%)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Right cleaved half */}
        <div
          className="absolute inset-0 flex items-center justify-center animate-kill-slice-v-right"
          style={{ clipPath: 'polygon(53% 0%, 100% 0%, 100% 100%, 47% 100%)' }}
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>

        {/* Downward tapered cleave blade beam */}
        <div
          aria-hidden="true"
          className="absolute -top-[22%] h-[144%] left-1/2 -translate-x-1/2 rotate-[3.5deg] overflow-visible"
        >
          <svg
            viewBox="0 0 24 120"
            className="h-full w-auto overflow-visible animate-kill-slash-v"
            fill="none"
          >
            <defs>
              <linearGradient id={`katanaV-${uid}`} x1="0.5" y1="0" x2="0.5" y2="1">
                <stop offset="0%" stopColor="#38BDF8" stopOpacity="0" />
                <stop offset="22%" stopColor="#BAE6FD" stopOpacity="0.9" />
                <stop offset="52%" stopColor="#FFFFFF" stopOpacity="1" />
                <stop offset="82%" stopColor="#FEF08A" stopOpacity="0.95" />
                <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M12 2 Q4 60 12 118 Q20 60 12 2 Z"
              fill={`url(#katanaV-${uid})`}
              style={{ filter: 'drop-shadow(0 0 6px rgba(251, 191, 36, 0.9))' }}
            />
            <path d="M12 12 Q9.5 60 12 108 Q14.5 60 12 12 Z" fill="#FFFFFF" />
          </svg>
        </div>

        {/* Cleave sparks */}
        {SLICE_V_SPARKS.map((sp, idx) => (
          <div
            key={idx}
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center animate-kill-slice-spark"
            style={
              {
                '--dx': sp.dx,
                '--dy': sp.dy,
                animationDelay: sp.delay,
              } as React.CSSProperties
            }
          >
            <span
              className="block rounded-full bg-amber-100 shadow-[0_0_6px_#F59E0B]"
              style={{
                width: '9px',
                height: '2px',
                transform: `rotate(${sp.ang})`,
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  // 4. EXPLODE — Overcharge shake, scorch mark, starburst detonation, layered fireball,
  //    dual shockwaves, 6 real charred piece chunks, 12 streaking radial sparks, & 5 rising smoke plumes
  if (style === 'explode') {
    return (
      <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-visible">
        {/* Charred scorch crater left on the square */}
        <div
          aria-hidden="true"
          className="absolute inset-[2%] rounded-full animate-kill-explode-scorch"
          style={{
            background:
              'radial-gradient(circle, rgba(15,23,42,0.78) 0%, rgba(30,27,24,0.52) 44%, rgba(234,88,12,0.22) 64%, transparent 78%)',
          }}
        />

        {/* Billowing post-detonation smoke plumes (behind fireball, rising gently) */}
        {EXPLODE_SMOKE.map((sm, idx) => (
          <div
            key={`smoke-${idx}`}
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center animate-kill-explode-smoke"
            style={
              {
                '--sx': sm.sx,
                '--sy': sm.sy,
                animationDelay: sm.delay,
              } as React.CSSProperties
            }
          >
            <span
              className="block rounded-full blur-[2px]"
              style={{
                width: sm.size,
                height: sm.size,
                background:
                  'radial-gradient(circle, rgba(51,65,85,0.72) 0%, rgba(30,41,59,0.45) 55%, transparent 100%)',
              }}
            />
          </div>
        ))}

        {/* Phase 1: Overcharging, trembling, incandescent piece (vanishes right at detonation) */}
        <div className="w-[92%] h-[92%] animate-kill-explode-piece">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>

        {/* Phase 2: 6 actual blasted & charred chunks of the chess piece flying radially */}
        {EXPLODE_CHUNKS.map((chunk, idx) => (
          <div
            key={`chunk-${idx}`}
            className="absolute inset-0 flex items-center justify-center animate-kill-explode-chunk"
            style={
              {
                clipPath: chunk.clipPath,
                '--dx': chunk.dx,
                '--dy': chunk.dy,
                '--rot': chunk.rot,
              } as React.CSSProperties
            }
          >
            <div className="w-[92%] h-[92%]">
              <ChessPiece type={piece} color={color} styleId={pieceStyle} />
            </div>
          </div>
        ))}

        {/* Layered fireball, jagged starburst flash, & dual expanding shockwaves */}
        <svg
          viewBox="0 0 100 100"
          className="absolute -inset-[40%] w-[180%] h-[180%] overflow-visible"
          fill="none"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id={`killFireball-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="28%" stopColor="#FEF08A" stopOpacity="0.98" />
              <stop offset="60%" stopColor="#F97316" stopOpacity="0.9" />
              <stop offset="86%" stopColor="#DC2626" stopOpacity="0.55" />
              <stop offset="100%" stopColor="#7C2D12" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={`killFlash-${uid}`} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#FFFFFF" stopOpacity="1" />
              <stop offset="55%" stopColor="#FEF9C3" stopOpacity="0.9" />
              <stop offset="100%" stopColor="#F59E0B" stopOpacity="0" />
            </radialGradient>
          </defs>

          {/* Primary sharp shockwave ring */}
          <circle
            cx="50"
            cy="50"
            r="26"
            stroke="#FEF08A"
            strokeWidth="3"
            className="animate-kill-explode-ring"
            style={{ transformOrigin: '50px 50px' }}
          />
          {/* Secondary heat pressure ring */}
          <circle
            cx="50"
            cy="50"
            r="24"
            stroke="#FB923C"
            strokeWidth="2.2"
            strokeOpacity="0.85"
            className="animate-kill-explode-ring-2"
            style={{ transformOrigin: '50px 50px' }}
          />

          {/* Organic multi-lobe detonation fireball */}
          <g className="animate-kill-explode-fireball" style={{ transformOrigin: '50px 50px' }}>
            <circle cx="50" cy="50" r="24" fill={`url(#killFireball-${uid})`} />
            <circle cx="38" cy="43" r="13" fill={`url(#killFireball-${uid})`} opacity="0.85" />
            <circle cx="62" cy="44" r="12" fill={`url(#killFireball-${uid})`} opacity="0.85" />
            <circle cx="48" cy="61" r="13" fill={`url(#killFireball-${uid})`} opacity="0.8" />
          </g>

          {/* Jagged 10-point white-hot detonation starburst */}
          <polygon
            points="50,12 56,37 80,22 63,44 88,50 63,56 80,78 56,63 50,88 44,63 20,78 37,56 12,50 37,44 20,22 44,37"
            fill={`url(#killFlash-${uid})`}
            className="animate-kill-explode-flash"
            style={{ transformOrigin: '50px 50px' }}
          />
        </svg>

        {/* 12 streaking incandescent sparks & embers (translated on full-square wrappers!) */}
        {EXPLODE_SPARKS.map((sp, idx) => (
          <div
            key={`spark-${idx}`}
            aria-hidden="true"
            className="absolute inset-0 flex items-center justify-center animate-kill-debris"
            style={
              {
                '--dx': sp.dx,
                '--dy': sp.dy,
                animationDelay: sp.delay,
              } as React.CSSProperties
            }
          >
            <span
              className="block rounded-full"
              style={{
                width: `${sp.len}px`,
                height: `${sp.thick}px`,
                backgroundColor: sp.fill,
                boxShadow: `0 0 6px ${sp.glow}`,
                transform: `rotate(${sp.ang})`,
              }}
            />
          </div>
        ))}
      </div>
    );
  }

  // 5. SHATTER GLASS — Crystalline flash, branching Voronoi fracture web, 7 tumbling glass shards, & ice glints
  return (
    <div className="absolute inset-0 pointer-events-none flex items-center justify-center overflow-visible">
      {/* Subtle crystalline flash ring */}
      <span
        aria-hidden="true"
        className="absolute inset-[8%] rounded-full bg-sky-200/45 blur-[4px] animate-kill-glass-flash"
      />

      {/* 7 interlocking Voronoi crystal shards of the real chess piece */}
      {GLASS_SHARDS.map((shard, idx) => (
        <div
          key={idx}
          className="absolute inset-0 flex items-center justify-center animate-kill-glass-shard drop-shadow-[0_0_5px_rgba(186,230,253,0.92)]"
          style={
            {
              clipPath: shard.clipPath,
              '--sx': shard.sx,
              '--sy': shard.sy,
              '--srot': shard.srot,
              animationDelay: shard.delay,
            } as React.CSSProperties
          }
        >
          <div className="w-[92%] h-[92%]">
            <ChessPiece type={piece} color={color} styleId={pieceStyle} />
          </div>
        </div>
      ))}

      {/* Branching Voronoi spiderweb fracture flash */}
      <svg
        viewBox="0 0 64 64"
        className="absolute -inset-[12%] w-[124%] h-[124%] animate-kill-glass-cracks overflow-visible"
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M32 30L10 8M32 30L56 10M32 30L4 36M32 30L60 38M32 30L16 58M32 30L48 58M32 30L30 4"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          style={{ filter: 'drop-shadow(0 0 4px rgba(125,211,252,0.95))' }}
        />
        <path
          d="M21 19L31 14L44 19L50 34L41 48L22 47L14 33Z"
          stroke="#BAE6FD"
          strokeWidth="1.5"
          strokeOpacity="0.9"
        />
        <path
          d="M15 26L8 22M49 25L57 22M24 47L26 56M41 48L52 52"
          stroke="#E0F2FE"
          strokeWidth="1.2"
          strokeLinecap="round"
        />
      </svg>

      {/* 6 sparkling 4-point crystal glints */}
      {GLASS_SPARKLES.map((glint, idx) => (
        <div
          key={`glint-${idx}`}
          aria-hidden="true"
          className="absolute inset-0 flex items-center justify-center animate-kill-glass-sparkle"
          style={
            {
              '--dx': glint.dx,
              '--dy': glint.dy,
              animationDelay: glint.delay,
            } as React.CSSProperties
          }
        >
          <svg viewBox="0 0 16 16" className="w-3 h-3" fill="#E0F2FE">
            <path d="M8 0L9.8 6.2L16 8L9.8 9.8L8 16L6.2 9.8L0 8L6.2 6.2Z" />
          </svg>
        </div>
      ))}
    </div>
  );
};
