import React, { useState } from 'react';
import type { Chess, Color, Move, PieceSymbol, Square } from 'chess.js';
import { Lock, Shield } from 'lucide-react';
import type {
  BoardTheme,
  BoardTrap,
  CardVisibility,
  PieceStyleId,
  StasisLock,
  TriggeredTileEvent,
  WardShield,
} from '../types/chess';
import { TILE_EFFECTS } from '../engine/traps';
import { ChessPiece } from './ChessPiece';
import { GameMasterDealerOverlay } from './GameMasterHand';
import { TileArtwork } from './TileArtwork';
import { TileEffectAnimation } from './TileEffectAnimation';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
}

interface ChessBoardProps {
  chess: Chess;
  orientation: Color;
  theme: BoardTheme;
  pieceStyle: PieceStyleId;
  interactive: boolean;
  isReviewingHistory?: boolean;
  lastMove: { from: Square; to: Square } | null;
  showLastMoveArrow?: boolean;
  traps: BoardTrap[];
  cardsEnabled: boolean;
  cardVisibility: CardVisibility;
  stasisLock: StasisLock | null;
  wards: WardShield[];
  activeAnimation?: TriggeredTileEvent | null;
  dealingOverlay?: {
    tiles: BoardTrap[];
    activeIndex: number;
    isStamping: boolean;
    onSkip: () => void;
  } | null;
  onAttemptMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
  onStatusHint?: (msg: string) => void;
}

function squareToPercentCenter(sq: Square, orientation: Color): { x: number; y: number } {
  const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
  const rankNum = Number(sq[1]);
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? 8 - rankNum : rankNum - 1;
  return {
    x: col * 12.5 + 6.25,
    y: row * 12.5 + 6.25,
  };
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  chess,
  orientation,
  theme,
  pieceStyle,
  interactive,
  isReviewingHistory = false,
  lastMove,
  showLastMoveArrow = true,
  traps,
  cardsEnabled,
  cardVisibility,
  stasisLock,
  wards,
  activeAnimation = null,
  dealingOverlay = null,
  onAttemptMove,
  onStatusHint,
}) => {
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragFrom, setDragFrom] = useState<Square | null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<PendingPromotion | null>(null);

  const displayFiles = orientation === 'w' ? FILES : [...FILES].reverse();
  const displayRanks = orientation === 'w' ? RANKS : [...RANKS].reverse();

  const turn = chess.turn();
  const inCheck = chess.inCheck();

  const trapMap = new Map<Square, BoardTrap>();
  if (cardsEnabled) {
    for (const trap of traps) {
      if (!trap.triggered) {
        trapMap.set(trap.square, trap);
      }
    }
  }

  const wardSet = new Map<Square, Color>();
  for (const w of wards) {
    wardSet.set(w.square, w.color);
  }

  const legalTargets = new Map<Square, Move[]>();
  if (selectedSquare && interactive) {
    const moves = chess.moves({ square: selectedSquare, verbose: true });
    for (const m of moves) {
      const arr = legalTargets.get(m.to) ?? [];
      arr.push(m);
      legalTargets.set(m.to, arr);
    }
  }

  const isPieceLocked = (sq: Square): boolean => {
    if (!stasisLock || stasisLock.square !== sq || stasisLock.color !== turn) return false;
    const allMoves = chess.moves({ verbose: true });
    const otherMoves = allMoves.filter((m) => m.from !== sq);
    return otherMoves.length > 0;
  };

  const executeOrPromptPromotion = (from: Square, to: Square) => {
    const candidateMoves = chess
      .moves({ square: from, verbose: true })
      .filter((m) => m.to === to);

    if (candidateMoves.length === 0) return false;

    const needsPromotion = candidateMoves.some((m) => Boolean(m.promotion));
    if (needsPromotion) {
      const piece = chess.get(from);
      setPendingPromotion({ from, to, color: piece?.color ?? turn });
      setSelectedSquare(null);
      return true;
    }

    const ok = onAttemptMove(from, to);
    setSelectedSquare(null);
    return ok;
  };

  const handleSquareClick = (sq: Square) => {
    if (isReviewingHistory) {
      onStatusHint?.('Viewing past move — click Latest or press the right arrow to resume playing.');
      return;
    }
    if (!interactive || pendingPromotion) return;

    if (selectedSquare && legalTargets.has(sq)) {
      executeOrPromptPromotion(selectedSquare, sq);
      return;
    }

    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }

    const piece = chess.get(sq);
    if (piece && piece.color === turn) {
      if (isPieceLocked(sq)) {
        onStatusHint?.('That piece is frozen by Stasis Snare for this turn.');
        setSelectedSquare(null);
        return;
      }
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleDragStart = (e: React.DragEvent, sq: Square) => {
    if (!interactive || isReviewingHistory) {
      e.preventDefault();
      return;
    }
    const piece = chess.get(sq);
    if (!piece || piece.color !== turn) {
      e.preventDefault();
      return;
    }
    if (isPieceLocked(sq)) {
      e.preventDefault();
      onStatusHint?.('That piece is frozen by Stasis Snare for this turn.');
      return;
    }
    setDragFrom(sq);
    setSelectedSquare(sq);
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', sq);
  };

  const handleDrop = (e: React.DragEvent, targetSq: Square) => {
    e.preventDefault();
    const fromSq = (dragFrom || e.dataTransfer.getData('text/plain')) as Square;
    setDragFrom(null);
    if (!fromSq || fromSq === targetSq || !interactive || isReviewingHistory) return;
    executeOrPromptPromotion(fromSq, targetSq);
  };

  const handlePromotionPick = (promo: PieceSymbol) => {
    if (!pendingPromotion) return;
    onAttemptMove(pendingPromotion.from, pendingPromotion.to, promo);
    setPendingPromotion(null);
  };

  // Compute crisp last-move arrow geometry
  const arrowGeo = (() => {
    if (!lastMove || !showLastMoveArrow) return null;
    const start = squareToPercentCenter(lastMove.from, orientation);
    const end = squareToPercentCenter(lastMove.to, orientation);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
    // Trim slightly at start and end so piece silhouettes stay legible
    const startTrim = 2.6;
    const endTrim = 3.2;
    const ux = dx / len;
    const uy = dy / len;
    return {
      x1: start.x + ux * startTrim,
      y1: start.y + uy * startTrim,
      x2: end.x - ux * endTrim,
      y2: end.y - uy * endTrim,
    };
  })();

  return (
    <div
      className={`relative w-full aspect-square select-none overflow-hidden transition-all ${
        isReviewingHistory
          ? 'ring-2 ring-inset ring-amber-500/80 dark:ring-amber-400/75'
          : ''
      }`}
    >
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {displayRanks.map((rank) =>
          displayFiles.map((file) => {
            const sq = `${file}${rank}` as Square;
            const fileIndex = FILES.indexOf(file);
            const isLight = (fileIndex + rank) % 2 === 1;
            const piece = chess.get(sq);
            const isSelected = selectedSquare === sq;
            const isLastFrom = lastMove?.from === sq;
            const isLastTo = lastMove?.to === sq;
            const isLegalTarget = legalTargets.has(sq);
            const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
            const trap = trapMap.get(sq);
            const wardColor = wardSet.get(sq);
            const lockedHere =
              stasisLock?.square === sq && piece?.color === stasisLock.color;

            let bg = isLight ? theme.lightSquare : theme.darkSquare;
            if (isLastFrom || isLastTo) {
              bg = isLight ? theme.lastMoveLight : theme.lastMoveDark;
            }

            const isTargetWardedCapture =
              isLegalTarget && Boolean(piece) && wardColor && wardColor !== turn;

            return (
              <button
                key={sq}
                type="button"
                onClick={() => handleSquareClick(sq)}
                onDragOver={(e) => {
                  if (interactive && !isReviewingHistory) e.preventDefault();
                }}
                onDrop={(e) => handleDrop(e, sq)}
                aria-label={`Square ${sq}${piece ? `, ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}${trap ? ', Tactical square' : ''}`}
                className="relative flex items-center justify-center w-full h-full p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 transition-colors duration-150 cursor-pointer"
                style={{ backgroundColor: bg }}
              >
                {/* Last move crisp destination accent ring */}
                {isLastTo && (
                  <span className="absolute inset-0 pointer-events-none ring-2 ring-inset ring-amber-400/75 dark:ring-amber-300/70" />
                )}

                {/* Selection tint */}
                {isSelected && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{ backgroundColor: theme.selected }}
                  />
                )}

                {/* Check highlight */}
                {isKingInCheck && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(circle, rgba(220,38,38,0.68) 0%, rgba(220,38,38,0.22) 68%, transparent 100%)',
                    }}
                  />
                )}

                {/* Mystery / Revealed Tile Effect marker */}
                {trap && (
                  <span
                    className="absolute inset-1.5 rounded-md pointer-events-none flex items-center justify-center border border-dashed transition-opacity animate-tile-pop-in"
                    style={{
                      borderColor:
                        cardVisibility === 'revealed'
                          ? `${TILE_EFFECTS[trap.cardId].accentHex}AA`
                          : isLight
                            ? 'rgba(15, 23, 42, 0.28)'
                            : 'rgba(248, 250, 252, 0.35)',
                    }}
                    title={
                      cardVisibility === 'revealed'
                        ? `${TILE_EFFECTS[trap.cardId].name}: ${TILE_EFFECTS[trap.cardId].summary}`
                        : 'Mystery Tile Effect (Non-King pieces)'
                    }
                  >
                    {!piece &&
                      (cardVisibility === 'revealed' ? (
                        <TileArtwork id={trap.cardId} className="w-[70%] h-[70%] opacity-85" />
                      ) : (
                        <span
                          className="w-2.5 h-2.5 rotate-45 border opacity-55"
                          style={{
                            borderColor: isLight ? '#1E293B' : '#F8FAFC',
                          }}
                        />
                      ))}
                  </span>
                )}

                {/* Legal move indicator */}
                {isLegalTarget && !piece && (
                  <span className="relative z-10 w-[26%] h-[26%] rounded-full bg-slate-900/25 dark:bg-slate-950/35 pointer-events-none" />
                )}

                {isLegalTarget && piece && (
                  <span
                    className={`absolute inset-[6%] rounded-full border-[4px] pointer-events-none z-10 ${
                      isTargetWardedCapture
                        ? 'border-teal-500/85 border-dashed'
                        : 'border-slate-900/35'
                    }`}
                  />
                )}

                {/* Aegis Ward Shield ring */}
                {wardColor && piece && (
                  <span
                    className="absolute inset-1 rounded-lg border-2 border-teal-400/90 pointer-events-none z-10 flex items-start justify-end p-0.5"
                    title="Protected by Aegis Ward (absorbs next capture)"
                  >
                    <Shield className="w-3 h-3 text-teal-600 dark:text-teal-300 fill-teal-500/25" />
                  </span>
                )}

                {/* Stasis Snare Frozen ring */}
                {lockedHere && piece && (
                  <span
                    className="absolute inset-1 rounded-lg border-2 border-sky-400/90 bg-sky-400/15 pointer-events-none z-20 flex items-start justify-end p-0.5"
                    title="Frozen by Stasis Snare for 1 turn"
                  >
                    <Lock className="w-3 h-3 text-sky-600 dark:text-sky-200" />
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    draggable={interactive && !isReviewingHistory && piece.color === turn && !lockedHere}
                    onDragStart={(e) => handleDragStart(e, sq)}
                    className={`relative z-10 w-[86%] h-[86%] transition-transform duration-150 ${
                      isSelected ? 'scale-105 -translate-y-0.5' : ''
                    } ${
                      interactive && !isReviewingHistory && piece.color === turn && !lockedHere
                        ? 'cursor-grab active:cursor-grabbing'
                        : ''
                    }`}
                  >
                    <ChessPiece type={piece.type} color={piece.color} styleId={pieceStyle} />
                  </div>
                )}

                {/* Active Tile Effect Trigger Animation (Primary Square) */}
                {activeAnimation && activeAnimation.square === sq && (
                  <TileEffectAnimation
                    key={`${activeAnimation.id}-primary`}
                    effectId={activeAnimation.cardId}
                    role="primary"
                    piece={activeAnimation.piece}
                    color={activeAnimation.byColor}
                    pieceStyle={pieceStyle}
                    wardBroken={activeAnimation.wardBroken}
                  />
                )}

                {/* Active Tile Effect Trigger Animation (Secondary Destination/Spawn Square) */}
                {activeAnimation && activeAnimation.secondarySquare === sq && (
                  <TileEffectAnimation
                    key={`${activeAnimation.id}-secondary`}
                    effectId={activeAnimation.cardId}
                    role="secondary"
                    piece={activeAnimation.piece}
                    color={activeAnimation.byColor}
                    pieceStyle={pieceStyle}
                  />
                )}
              </button>
            );
          })
        )}
      </div>

      {/* Subtle Last-Move Directional Arrow Overlay */}
      {arrowGeo && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="last-move-arrowhead"
              markerWidth="4.2"
              markerHeight="4.2"
              refX="2.8"
              refY="2.1"
              orient="auto"
            >
              <polygon points="0 0, 4.2 2.1, 0 4.2" fill="rgba(217, 119, 6, 0.72)" />
            </marker>
          </defs>
          <line
            x1={arrowGeo.x1}
            y1={arrowGeo.y1}
            x2={arrowGeo.x2}
            y2={arrowGeo.y2}
            stroke="rgba(217, 119, 6, 0.62)"
            strokeWidth="1.55"
            strokeLinecap="round"
            markerEnd="url(#last-move-arrowhead)"
          />
        </svg>
      )}

      {/* Game Master Floating-Hand Tile-Placement Intro Overlay */}
      {dealingOverlay && dealingOverlay.tiles.length > 0 && (
        <GameMasterDealerOverlay
          tiles={dealingOverlay.tiles}
          orientation={orientation}
          activeIndex={dealingOverlay.activeIndex}
          isStamping={dealingOverlay.isStamping}
          onSkip={dealingOverlay.onSkip}
        />
      )}

      {/* Inline Pawn Promotion Picker */}
      {pendingPromotion && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Choose pawn promotion piece"
        >
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151921] p-5 shadow-2xl animate-subtle-pop">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 text-center mb-3">
              Promote pawn to
            </p>
            <div className="flex items-center gap-2">
              {(['q', 'r', 'b', 'n'] as PieceSymbol[]).map((promo) => (
                <button
                  key={promo}
                  type="button"
                  onClick={() => handlePromotionPick(promo)}
                  className="w-14 h-14 sm:w-16 sm:h-16 p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/80 hover:border-[#0F766E] hover:bg-teal-50/50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer"
                  aria-label={`Promote to ${promo}`}
                >
                  <ChessPiece
                    type={promo}
                    color={pendingPromotion.color}
                    styleId={pieceStyle}
                  />
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setPendingPromotion(null)}
              className="mt-3 w-full text-xs text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 py-1 cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
