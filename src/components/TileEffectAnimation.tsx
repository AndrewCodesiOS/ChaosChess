import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import type { PieceStyleId, TileEffectId } from '../types/chess';
import { ChessPiece } from './ChessPiece';

interface TileEffectAnimationProps {
  effectId: TileEffectId;
  role: 'primary' | 'secondary';
  piece: PieceSymbol;
  color: Color;
  pieceStyle: PieceStyleId;
  wardBroken?: boolean;
}

/**
 * Square-scoped vector animation overlay rendered directly on the chessboard
 * (and inside Tile Effects configuration previews) whenever a tile triggers.
 */
export const TileEffectAnimation: React.FC<TileEffectAnimationProps> = ({
  effectId,
  role,
  piece,
  color,
  pieceStyle,
  wardBroken = false,
}) => {
  // Secondary square arrival animation (Phantom Warp destination / Reinforce spawn)
  if (role === 'secondary') {
    const stroke = effectId === 'reinforce' ? '#10B981' : '#8B5CF6';
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-full h-full animate-warp-arrive" fill="none">
          <circle cx="32" cy="32" r="24" stroke={stroke} strokeWidth="3" strokeDasharray="6 4" />
          <polygon
            points="32,12 52,32 32,52 12,32"
            stroke={stroke}
            strokeWidth="2.2"
            fill={stroke}
            fillOpacity="0.16"
          />
        </svg>
      </div>
    );
  }

  // Ward broken on capture interception
  if (wardBroken) {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[125%] h-[125%] animate-shatter-burst" fill="none">
          <polygon points="32,8 48,18 42,26 32,20" fill="#2DD4BF" fillOpacity="0.85" />
          <polygon points="52,26 52,42 40,38 44,28" fill="#14B8A6" fillOpacity="0.85" />
          <polygon points="32,56 16,44 26,38 32,44" fill="#2DD4BF" fillOpacity="0.85" />
          <polygon points="12,34 12,18 24,22 20,32" fill="#0F766E" fillOpacity="0.85" />
          <circle cx="32" cy="32" r="20" stroke="#5EEAD4" strokeWidth="2.5" strokeDasharray="5 5" />
        </svg>
      </div>
    );
  }

  if (effectId === 'false_floor') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-hidden">
        {/* Dark abyssal pit beneath the square */}
        <div className="absolute inset-[7%] rounded-md bg-slate-950/95 ring-2 ring-red-500/75 shadow-inner animate-trapdoor-pit" />

        {/* Swinging split trapdoor panels */}
        <div className="absolute inset-y-[7%] left-[7%] w-[43%] bg-slate-700/85 border-r border-red-400/60 rounded-l-sm animate-trapdoor-left" />
        <div className="absolute inset-y-[7%] right-[7%] w-[43%] bg-slate-700/85 border-l border-red-400/60 rounded-r-sm animate-trapdoor-right" />

        {/* The actual piece falling through the open floor */}
        <div className="relative z-10 w-[84%] h-[84%] animate-piece-fall">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>
      </div>
    );
  }

  if (effectId === 'stasis_snare') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[115%] h-[115%] animate-stasis-snap" fill="none">
          <polygon
            points="32,6 52,16 58,32 52,48 32,58 12,48 6,32 12,16"
            fill="#38BDF8"
            fillOpacity="0.22"
            stroke="#38BDF8"
            strokeWidth="3"
          />
          <path d="M12 12L24 24M52 12L40 24M12 52L24 40M52 52L40 40" stroke="#E0F2FE" strokeWidth="2.6" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (effectId === 'phantom_warp') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[120%] h-[120%] animate-warp-vortex" fill="none">
          <circle cx="32" cy="32" r="24" stroke="#8B5CF6" strokeWidth="3" strokeDasharray="10 6" />
          <circle cx="32" cy="32" r="15" stroke="#C4B5FD" strokeWidth="2.5" strokeDasharray="6 5" />
          <circle cx="32" cy="32" r="7" fill="#7C3AED" fillOpacity="0.55" />
        </svg>
        <div className="absolute w-[82%] h-[82%] animate-warp-vanish">
          <ChessPiece type={piece} color={color} styleId={pieceStyle} />
        </div>
      </div>
    );
  }

  if (effectId === 'shatter_hex') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[125%] h-[125%] animate-shatter-burst" fill="none">
          <path d="M32 6L26 26L38 34L28 58" stroke="#FB7185" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
          <polygon points="14,16 22,12 20,22" fill="#F43F5E" />
          <polygon points="50,18 42,14 44,24" fill="#FB7185" />
          <polygon points="12,44 20,40 18,50" fill="#FB7185" />
          <polygon points="52,44 44,40 46,50" fill="#F43F5E" />
          <circle cx="32" cy="32" r="22" stroke="#F43F5E" strokeWidth="2" strokeOpacity="0.7" />
        </svg>
      </div>
    );
  }

  if (effectId === 'tempo_surge') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[125%] h-[125%] animate-tempo-wave" fill="none">
          <circle cx="32" cy="32" r="22" stroke="#F59E0B" strokeWidth="3.2" />
          <circle cx="32" cy="32" r="14" stroke="#FCD34D" strokeWidth="2" />
        </svg>
        <svg viewBox="0 0 64 64" className="absolute w-full h-full animate-tempo-chevrons" fill="none">
          <path d="M20 36L32 24L44 36" stroke="#F59E0B" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M20 46L32 34L44 46" stroke="#FDE68A" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
    );
  }

  if (effectId === 'aegis_ward') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[116%] h-[116%] animate-aegis-lock" fill="none">
          <polygon
            points="32,6 54,18 54,44 32,58 10,44 10,18"
            fill="#14B8A6"
            fillOpacity="0.22"
            stroke="#2DD4BF"
            strokeWidth="3.2"
          />
          <polygon
            points="32,14 46,22 46,40 32,50 18,40 18,22"
            stroke="#99F6E4"
            strokeWidth="1.8"
          />
        </svg>
      </div>
    );
  }

  if (effectId === 'pawn_ascension') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[115%] h-[115%] animate-ascend-beam" fill="none">
          <rect x="20" y="10" width="24" height="44" rx="4" fill="#FACC15" fillOpacity="0.24" />
          <path d="M22 52V14M32 54V8M42 52V14" stroke="#FDE047" strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="32,10 38,18 32,26 26,18" fill="#FEF08A" stroke="#CA8A04" strokeWidth="1.6" />
        </svg>
      </div>
    );
  }

  if (effectId === 'line_barrier') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[125%] h-[125%] animate-barrier-sweep" fill="none">
          <rect x="26" y="4" width="12" height="56" rx="4" fill="#14B8A6" fillOpacity="0.28" stroke="#2DD4BF" strokeWidth="2.5" />
          <rect x="4" y="26" width="56" height="12" rx="4" fill="#14B8A6" fillOpacity="0.28" stroke="#2DD4BF" strokeWidth="2.5" />
          <circle cx="32" cy="32" r="10" fill="#5EEAD4" fillOpacity="0.45" stroke="#0F766E" strokeWidth="2" />
        </svg>
      </div>
    );
  }

  if (effectId === 'chosen_one') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[122%] h-[122%] animate-chosen-crown" fill="none">
          <circle cx="32" cy="32" r="24" fill="#FACC15" fillOpacity="0.22" stroke="#FDE047" strokeWidth="2.8" />
          <path
            d="M15 44L12 24L23 31L32 16L41 31L52 24L49 44H15Z"
            fill="#FACC15"
            fillOpacity="0.88"
            stroke="#854D0E"
            strokeWidth="2.2"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    );
  }

  if (effectId === 'shadow_cloak') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[118%] h-[118%] animate-shadow-veil" fill="none">
          <circle cx="32" cy="32" r="24" fill="#312E81" fillOpacity="0.34" stroke="#818CF8" strokeWidth="3" strokeDasharray="8 5" />
          <circle cx="32" cy="32" r="15" stroke="#C7D2FE" strokeWidth="2" strokeOpacity="0.85" />
        </svg>
      </div>
    );
  }

  if (effectId === 'poison_curse') {
    return (
      <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
        <svg viewBox="0 0 64 64" className="w-[122%] h-[122%] animate-poison-cloud" fill="none">
          <circle cx="32" cy="34" r="21" fill="#65A30D" fillOpacity="0.28" stroke="#A3E635" strokeWidth="2.8" strokeDasharray="7 4" />
          <circle cx="22" cy="24" r="5" fill="#84CC16" fillOpacity="0.82" />
          <circle cx="42" cy="22" r="4" fill="#BEF264" fillOpacity="0.88" />
          <circle cx="33" cy="14" r="3.2" fill="#A3E635" fillOpacity="0.9" />
          <circle cx="44" cy="39" r="3.5" fill="#84CC16" fillOpacity="0.75" />
        </svg>
      </div>
    );
  }

  // Reinforce primary square summoning diamond
  return (
    <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center overflow-visible">
      <svg viewBox="0 0 64 64" className="w-[118%] h-[118%] animate-reinforce-sigil" fill="none">
        <polygon
          points="32,6 58,32 32,58 6,32"
          fill="#10B981"
          fillOpacity="0.2"
          stroke="#34D399"
          strokeWidth="3"
        />
        <circle cx="32" cy="32" r="14" stroke="#6EE7B7" strokeWidth="2" />
      </svg>
    </div>
  );
};
