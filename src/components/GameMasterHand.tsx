import React from 'react';
import type { Color, Square } from 'chess.js';
import gmGloveDealImg from '../assets/images/gm-glove-deal.png';
import gmGloveEmblemImg from '../assets/images/gm-glove-emblem.png';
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
  side?: 'right' | 'left';
  className?: string;
}

/**
 * Studio-lit 3D white-gloved Game Master hand.
 * Uses dedicated transparent 3D renders for the poised Bot Emblem icon
 * and the downward fingertip-dealing pose, mirrored accurately for Left & Right hands.
 */
export const MasterHandSvg: React.FC<MasterHandSvgProps> = ({
  pose = 'hover',
  side = 'right',
  className = 'w-full h-full',
}) => {
  const isEmblem = pose === 'emblem';
  const isPlacing = pose === 'place';

  // Emblem render is a right hand (flip for left); Deal render is a left hand (flip for right)
  const shouldFlip = isEmblem ? side === 'left' : side === 'right';
  const src = isEmblem ? gmGloveEmblemImg : gmGloveDealImg;

  const filter = isEmblem
    ? 'drop-shadow(0 3px 5px rgba(8, 12, 22, 0.42))'
    : isPlacing
      ? 'drop-shadow(0 5px 6px rgba(8, 12, 22, 0.45))'
      : 'drop-shadow(0 16px 14px rgba(8, 12, 22, 0.36))';

  return (
    <img
      src={src}
      alt=""
      aria-hidden="true"
      draggable={false}
      className={`${className} object-contain select-none pointer-events-none`}
      style={{
        transform: shouldFlip ? 'scaleX(-1)' : undefined,
        filter,
      }}
    />
  );
};

interface GameMasterDealerOverlayProps {
  tiles: BoardTrap[];
  orientation: Color;
  activeIndex: number; // -1 entering, 0..tiles.length-1 placing tile i, >= tiles.length exiting
  placedInBatch?: number;
  isStamping: boolean;
  isMidMatch?: boolean;
}

/**
 * Dual 3D floating white-gloved Game Master hands (Left & Right) sweeping over the board
 * in CSS 3D perspective to tap and seal mystery tiles cleanly onto target squares.
 */
export const GameMasterDealerOverlay: React.FC<GameMasterDealerOverlayProps> = ({
  tiles,
  orientation,
  activeIndex,
  placedInBatch = 0,
  isStamping,
  isMidMatch = false,
}) => {
  const isEntering = activeIndex < 0;
  const isExiting = activeIndex >= tiles.length;
  const currentTile = !isEntering && !isExiting ? tiles[activeIndex] : null;
  const isFast = !isMidMatch && tiles.length >= 8;

  const target = currentTile
    ? squareToPercent(currentTile.square, orientation)
    : isEntering
      ? { x: 50, y: -14 }
      : { x: 50, y: -18 };

  // Left hand deals left-half squares; Right hand deals right-half squares while the other hovers poised
  const activeIsLeft = currentTile ? target.x < 50 : false;

  const leftPos =
    isEntering || isExiting
      ? { x: 24, y: -16 }
      : activeIsLeft
        ? target
        : { x: Math.max(14, Math.min(34, target.x - 36)), y: Math.max(16, target.y - 10) };

  const rightPos =
    isEntering || isExiting
      ? { x: 76, y: -16 }
      : !activeIsLeft
        ? target
        : { x: Math.min(86, Math.max(66, target.x + 36)), y: Math.max(16, target.y - 10) };

  const leftStamping = !isEntering && !isExiting && activeIsLeft && isStamping;
  const rightStamping = !isEntering && !isExiting && !activeIsLeft && isStamping;

  const durationClass = isMidMatch
    ? 'duration-300'
    : isFast
      ? 'duration-135'
      : 'duration-190';

  const stampedSoFar = isMidMatch ? tiles.slice(0, placedInBatch) : [];

  return (
    <div
      className="absolute inset-0 z-30 pointer-events-none overflow-hidden"
      style={{ perspective: '760px' }}
      aria-hidden="true"
    >
      {/* Mid-match targeting frame while glove glides over the square before stamping */}
      {isMidMatch && currentTile && !isStamping && (
        <div
          key={`aim-${currentTile.square}-${activeIndex}`}
          className="absolute w-[12.5%] h-[12.5%] pointer-events-none p-1"
          style={{
            left: `${target.x - 6.25}%`,
            top: `${target.y - 6.25}%`,
          }}
        >
          <span className="block w-full h-full rounded-md border-2 border-dashed border-amber-400/90 bg-amber-400/15" />
        </div>
      )}

      {/* Persistent luminous marker on every mid-match tile stamped in this batch */}
      {stampedSoFar.map((t, idx) => {
        const pos = squareToPercent(t.square, orientation);
        return (
          <div
            key={`placed-${t.square}-${idx}`}
            className="absolute w-[12.5%] h-[12.5%] pointer-events-none p-0.5"
            style={{
              left: `${pos.x - 6.25}%`,
              top: `${pos.y - 6.25}%`,
            }}
          >
            <span className="block w-full h-full rounded-md ring-2 ring-inset ring-teal-400 bg-teal-400/20 shadow-[inset_0_0_14px_rgba(45,212,191,0.45)]" />
          </div>
        );
      })}

      {/* Crisp teal sealing ripple right on the stamped square */}
      {currentTile && isStamping && (
        <div
          key={`stamp-${currentTile.square}-${activeIndex}`}
          className="absolute w-[12.5%] h-[12.5%] pointer-events-none flex items-center justify-center"
          style={{
            left: `${target.x - 6.25}%`,
            top: `${target.y - 6.25}%`,
          }}
        >
          <span className="w-full h-full rounded-full border-2 border-teal-400/95 bg-teal-400/25 animate-tile-stamp" />
        </div>
      )}

      {/* === LEFT 3D GLOVE (fingertip anchored to x=44%, y=92% of sprite) === */}
      <div
        className={`absolute pointer-events-none transition-all ease-out ${durationClass}`}
        style={{
          left: `${leftPos.x}%`,
          top: `${leftPos.y}%`,
          width: '23%',
          height: '23%',
          transform:
            isEntering || isExiting
              ? 'translate(-44%, -138%) rotateX(20deg) rotateY(10deg) scale(0.92)'
              : leftStamping
                ? 'translate(-44%, -88%) rotateX(-12deg) rotateY(6deg) scale(0.92) rotate(4deg)'
                : 'translate(-44%, -108%) rotateX(16deg) rotateY(12deg) scale(1.04) rotate(-4deg)',
          opacity: isEntering || isExiting ? 0 : activeIsLeft ? 1 : 0.9,
        }}
      >
        <MasterHandSvg side="left" pose={leftStamping ? 'place' : 'hover'} />
      </div>

      {/* === RIGHT 3D GLOVE (mirrored; fingertip anchored to x=56%, y=92% of sprite) === */}
      <div
        className={`absolute pointer-events-none transition-all ease-out ${durationClass}`}
        style={{
          left: `${rightPos.x}%`,
          top: `${rightPos.y}%`,
          width: '23%',
          height: '23%',
          transform:
            isEntering || isExiting
              ? 'translate(-56%, -138%) rotateX(20deg) rotateY(-10deg) scale(0.92)'
              : rightStamping
                ? 'translate(-56%, -88%) rotateX(-12deg) rotateY(-6deg) scale(0.92) rotate(-4deg)'
                : 'translate(-56%, -108%) rotateX(16deg) rotateY(-12deg) scale(1.04) rotate(4deg)',
          opacity: isEntering || isExiting ? 0 : !activeIsLeft ? 1 : 0.9,
        }}
      >
        <MasterHandSvg side="right" pose={rightStamping ? 'place' : 'hover'} />
      </div>
    </div>
  );
};

interface GameMasterReactionOverlayProps {
  eventId: string;
}

/**
 * Brief dual 3D floating-hands reaction at the upper corners of the board
 * whenever a major Hazard triggers during a match.
 */
export const GameMasterReactionOverlay: React.FC<GameMasterReactionOverlayProps> = ({
  eventId,
}) => {
  return (
    <div
      key={`gm-react-${eventId}`}
      className="absolute inset-0 pointer-events-none z-30 overflow-hidden"
      style={{ perspective: '720px' }}
      aria-hidden="true"
    >
      <div
        className="absolute top-1.5 left-1.5 w-[17%] h-[17%] animate-gm-react"
        style={{ transform: 'rotateX(12deg) rotateY(14deg)' }}
      >
        <MasterHandSvg side="left" pose="emblem" />
      </div>
      <div
        className="absolute top-1.5 right-1.5 w-[17%] h-[17%] animate-gm-react"
        style={{ transform: 'rotateX(12deg) rotateY(-14deg)' }}
      >
        <MasterHandSvg side="right" pose="emblem" />
      </div>
    </div>
  );
};
