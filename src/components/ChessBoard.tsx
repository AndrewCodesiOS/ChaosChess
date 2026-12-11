import React, { useEffect, useRef, useState } from 'react';
import type { Chess, Color, PieceSymbol, Square } from 'chess.js';
import { EyeOff, Heart, Lock } from 'lucide-react';
import type {
  BoardTheme,
  BoardTrap,
  CardVisibility,
  ChaosLegalMove,
  ChosenOneBuff,
  LineBarrier,
  PieceKillEvent,
  PieceStyleId,
  PoisonCurse,
  ShadowCloak,
  StasisLock,
  TriggeredTileEvent,
  WardShield,
} from '../types/chess';
import {
  getPremoveTargets,
  isPremovePromotion,
  type QueuedPremove,
} from '../engine/premove';
import { getChaosLegalMoves, isSquareBlockedByBarrier, TILE_EFFECTS } from '../engine/traps';
import { ChessPiece } from './ChessPiece';
import { GameMasterDealerOverlay } from './GameMasterHand';
import { PieceKillAnimation } from './PieceKillAnimation';
import { TileArtwork } from './TileArtwork';
import { TileEffectAnimation } from './TileEffectAnimation';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
const RANKS = [8, 7, 6, 5, 4, 3, 2, 1] as const;

interface PendingPromotion {
  from: Square;
  to: Square;
  color: Color;
  isPremove?: boolean;
}

interface DragGhost {
  fromSq: Square;
  piece: PieceSymbol;
  color: Color;
  xPct: number;
  yPct: number;
}

interface ChessBoardProps {
  chess: Chess;
  orientation: Color;
  rotated180?: boolean;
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
  lineBarrier?: LineBarrier | null;
  shadowCloak?: ShadowCloak | null;
  chosenOne?: ChosenOneBuff | null;
  poisonedPieces?: PoisonCurse[];
  activeAnimation?: TriggeredTileEvent | null;
  activeKills?: PieceKillEvent[];
  dealingOverlay?: {
    tiles: BoardTrap[];
    activeIndex: number;
    placedInBatch: number;
    isStamping: boolean;
    isMidMatch: boolean;
  } | null;
  onAttemptMove: (from: Square, to: Square, promotion?: PieceSymbol) => boolean;
  onStatusHint?: (msg: string) => void;
  canPremove?: boolean;
  premoveColor?: Color | null;
  queuedPremove?: QueuedPremove | null;
  onSetPremove?: (premove: QueuedPremove) => void;
  onClearPremove?: () => void;
  isCheckmate?: boolean;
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
  rotated180 = false,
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
  lineBarrier = null,
  shadowCloak = null,
  chosenOne = null,
  poisonedPieces = [],
  activeAnimation = null,
  activeKills = [],
  dealingOverlay = null,
  onAttemptMove,
  onStatusHint,
  canPremove = false,
  premoveColor = null,
  queuedPremove = null,
  onSetPremove,
  onClearPremove,
  isCheckmate = false,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const pointerStateRef = useRef<{
    pointerId: number;
    fromSq: Square;
    piece: PieceSymbol;
    color: Color;
    startX: number;
    startY: number;
    wasAlreadySelected: boolean;
    moved: boolean;
  } | null>(null);

  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [dragGhost, setDragGhost] = useState<DragGhost | null>(null);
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

  const poisonMap = new Map<Square, PoisonCurse>();
  for (const p of poisonedPieces) {
    poisonMap.set(p.square, p);
  }

  const isPremoveMode = !interactive && canPremove && Boolean(premoveColor);

  // Clear local selection/promotion state whenever board leaves both interactive & premove modes
  useEffect(() => {
    if (!interactive && !isPremoveMode) {
      setSelectedSquare(null);
      setPendingPromotion(null);
      setDragGhost(null);
      pointerStateRef.current = null;
    }
  }, [interactive, isPremoveMode]);

  // Clear stale premove promotion picker if it becomes our turn
  useEffect(() => {
    if (interactive && pendingPromotion?.isPremove) {
      setPendingPromotion(null);
    }
  }, [interactive, pendingPromotion]);

  const allLegalMoves = interactive
    ? getChaosLegalMoves(chess, { stasisLock, lineBarrier, shadowCloak, chosenOne, wards })
    : [];

  const legalTargets = new Map<Square, ChaosLegalMove[]>();
  if (selectedSquare && interactive) {
    for (const m of allLegalMoves) {
      if (m.from !== selectedSquare) continue;
      const arr = legalTargets.get(m.to) ?? [];
      arr.push(m);
      legalTargets.set(m.to, arr);
    }
  }

  const premoveTargetSet = new Set<Square>();
  if (selectedSquare && isPremoveMode && premoveColor) {
    for (const sq of getPremoveTargets(chess, selectedSquare, premoveColor, chosenOne)) {
      premoveTargetSet.add(sq);
    }
  }

  const isPieceLocked = (sq: Square): boolean => {
    if (!stasisLock || stasisLock.square !== sq || stasisLock.color !== turn) return false;
    return !allLegalMoves.some((m) => m.from === sq);
  };

  const squareFromClientPoint = (clientX: number, clientY: number): Square | null => {
    const el = boardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;
    if (relX < 0 || relY < 0 || relX >= rect.width || relY >= rect.height) return null;
    const col = Math.min(7, Math.max(0, Math.floor((relX / rect.width) * 8)));
    const row = Math.min(7, Math.max(0, Math.floor((relY / rect.height) * 8)));
    return `${displayFiles[col]}${displayRanks[row]}` as Square;
  };

  const executeOrPromptPromotion = (from: Square, to: Square) => {
    const candidateMoves = allLegalMoves.filter((m) => m.from === from && m.to === to);

    if (candidateMoves.length === 0) {
      if (inCheck && wardSet.get(to) && wardSet.get(to) !== turn) {
        onStatusHint?.(
          'Extra Life would bounce that capture and leave your King in check.'
        );
      } else if (lineBarrier && isSquareBlockedByBarrier(to, lineBarrier, turn)) {
        onStatusHint?.(
          `Blocked by Line Barrier across ${lineBarrier.axis === 'file' ? `file ${lineBarrier.target.toUpperCase()}` : `rank ${lineBarrier.target}`} this turn.`
        );
      } else if (shadowCloak && shadowCloak.square === to && shadowCloak.color !== turn) {
        onStatusHint?.('That piece is hidden by Shadow Cloak and cannot be captured this turn.');
      }
      return false;
    }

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

  const queueOrPromptPremove = (from: Square, to: Square): boolean => {
    if (!isPremoveMode || !premoveColor) return false;
    const targets = getPremoveTargets(chess, from, premoveColor, chosenOne);
    if (!targets.includes(to)) {
      setSelectedSquare(null);
      onClearPremove?.();
      return false;
    }
    if (isPremovePromotion(chess, from, to, premoveColor)) {
      setPendingPromotion({ from, to, color: premoveColor, isPremove: true });
      setSelectedSquare(null);
      return true;
    }
    onSetPremove?.({ from, to });
    setSelectedSquare(null);
    return true;
  };

  /**
   * Unified Pointer Events for crisp instant tap-to-move (including 1-square moves!)
   * AND smooth touch/mouse drag-to-move without HTML5 drag hijacking quick taps.
   */
  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Right-click cancels a queued pre-move (just like chess.com)
    if (e.pointerType === 'mouse' && e.button === 2) {
      if (queuedPremove || selectedSquare) {
        e.preventDefault();
        setSelectedSquare(null);
        onClearPremove?.();
      }
      return;
    }
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (isReviewingHistory) {
      onStatusHint?.('Viewing past move — click Latest or press the right arrow to resume playing.');
      return;
    }
    if ((!interactive && !isPremoveMode) || pendingPromotion) return;

    const sq = squareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;

    // --- Pre-move interaction while waiting for opponent's turn ---
    if (isPremoveMode && premoveColor) {
      // 1. Tapping a valid premove destination executes queuing immediately
      if (selectedSquare && premoveTargetSet.has(sq)) {
        e.preventDefault();
        queueOrPromptPremove(selectedSquare, sq);
        return;
      }

      // 2. Tapping one of our own pieces selects it and arms drag-to-premove
      const piece = chess.get(sq);
      if (piece && piece.color === premoveColor) {
        e.preventDefault();
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
        } catch {
          // ignore pointer capture fallback
        }
        pointerStateRef.current = {
          pointerId: e.pointerId,
          fromSq: sq,
          piece: piece.type,
          color: piece.color,
          startX: e.clientX,
          startY: e.clientY,
          wasAlreadySelected: selectedSquare === sq,
          moved: false,
        };
        setSelectedSquare(sq);
        return;
      }

      // 3. Clicking any other square cancels selection & clears any queued premove
      setSelectedSquare(null);
      if (queuedPremove) {
        onClearPremove?.();
      }
      return;
    }

    // --- Active turn interaction ---
    // 1. If a piece is already selected and user taps ANY legal target (including 1 square away),
    // execute immediately on pointerDown so even tiny finger movements never swallow the tap!
    if (selectedSquare && legalTargets.has(sq)) {
      e.preventDefault();
      executeOrPromptPromotion(selectedSquare, sq);
      return;
    }

    // 2. Helpful feedback when tapping a blocked square while holding a piece
    if (selectedSquare && sq !== selectedSquare) {
      if (inCheck && wardSet.get(sq) && wardSet.get(sq) !== turn) {
        onStatusHint?.(
          'Extra Life would bounce that capture and leave your King in check.'
        );
        return;
      }
      if (lineBarrier && isSquareBlockedByBarrier(sq, lineBarrier, turn)) {
        onStatusHint?.(
          `Line Barrier blocks landings on ${lineBarrier.axis === 'file' ? `file ${lineBarrier.target.toUpperCase()}` : `rank ${lineBarrier.target}`} this turn.`
        );
        return;
      }
      if (shadowCloak && shadowCloak.square === sq && shadowCloak.color !== turn) {
        onStatusHint?.('Shadow Cloak prevents capturing that piece this turn.');
        return;
      }
    }

    // 3. Tapping own piece selects it immediately and arms drag-threshold tracking
    const piece = chess.get(sq);
    if (piece && piece.color === turn) {
      if (isPieceLocked(sq)) {
        onStatusHint?.('That piece is frozen by Stasis Snare for this turn.');
        setSelectedSquare(null);
        return;
      }

      e.preventDefault();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // ignore pointer capture fallback
      }

      pointerStateRef.current = {
        pointerId: e.pointerId,
        fromSq: sq,
        piece: piece.type,
        color: piece.color,
        startX: e.clientX,
        startY: e.clientY,
        wasAlreadySelected: selectedSquare === sq,
        moved: false,
      };
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;

    const dist = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
    if (!st.moved && dist >= 7) {
      st.moved = true;
    }

    if (st.moved && boardRef.current) {
      const rect = boardRef.current.getBoundingClientRect();
      const xPct = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
      const yPct = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
      setDragGhost({
        fromSq: st.fromSq,
        piece: st.piece,
        color: st.color,
        xPct,
        yPct,
      });
    }
  };

  const handleBoardPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    pointerStateRef.current = null;
    setDragGhost(null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    if (st.moved) {
      const dropSq = squareFromClientPoint(e.clientX, e.clientY);
      if (dropSq && dropSq !== st.fromSq) {
        if (isPremoveMode) {
          queueOrPromptPremove(st.fromSq, dropSq);
        } else {
          executeOrPromptPromotion(st.fromSq, dropSq);
        }
      }
    } else if (st.wasAlreadySelected) {
      // Tapping an already-selected piece cleanly deselects it (and cancels if it was the premove origin)
      setSelectedSquare(null);
      if (isPremoveMode && queuedPremove?.from === st.fromSq) {
        onClearPremove?.();
      }
    }
  };

  const handleBoardPointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = pointerStateRef.current;
    if (!st || st.pointerId !== e.pointerId) return;
    pointerStateRef.current = null;
    setDragGhost(null);
  };

  // Keyboard accessibility for individual squares
  const handleSquareKeyDown = (e: React.KeyboardEvent, sq: Square) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    if (isReviewingHistory || (!interactive && !isPremoveMode) || pendingPromotion) return;
    if (isPremoveMode && premoveColor) {
      if (selectedSquare && premoveTargetSet.has(sq)) {
        queueOrPromptPremove(selectedSquare, sq);
        return;
      }
      if (selectedSquare === sq) {
        setSelectedSquare(null);
        return;
      }
      const piece = chess.get(sq);
      if (piece && piece.color === premoveColor) {
        setSelectedSquare(sq);
      } else {
        setSelectedSquare(null);
        onClearPremove?.();
      }
      return;
    }
    if (selectedSquare && legalTargets.has(sq)) {
      executeOrPromptPromotion(selectedSquare, sq);
      return;
    }
    if (selectedSquare === sq) {
      setSelectedSquare(null);
      return;
    }
    const piece = chess.get(sq);
    if (piece && piece.color === turn && !isPieceLocked(sq)) {
      setSelectedSquare(sq);
    } else {
      setSelectedSquare(null);
    }
  };

  const handlePromotionPick = (promo: PieceSymbol) => {
    if (!pendingPromotion) return;
    if (pendingPromotion.isPremove) {
      onSetPremove?.({
        from: pendingPromotion.from,
        to: pendingPromotion.to,
        promotion: promo,
      });
    } else {
      onAttemptMove(pendingPromotion.from, pendingPromotion.to, promo);
    }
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

  // Compute Line Barrier full-column or full-row overlay position
  const barrierOverlayStyle = (() => {
    if (!lineBarrier) return null;
    if (lineBarrier.axis === 'file') {
      const idx = displayFiles.indexOf(lineBarrier.target as (typeof FILES)[number]);
      if (idx < 0) return null;
      return {
        left: `${idx * 12.5}%`,
        top: '0%',
        width: '12.5%',
        height: '100%',
      };
    }
    const idx = displayRanks.indexOf(Number(lineBarrier.target) as (typeof RANKS)[number]);
    if (idx < 0) return null;
    return {
      left: '0%',
      top: `${idx * 12.5}%`,
      width: '100%',
      height: '12.5%',
    };
  })();

  // Compute queued pre-move arrow geometry
  const premoveArrowGeo = (() => {
    if (!queuedPremove) return null;
    const start = squareToPercentCenter(queuedPremove.from, orientation);
    const end = squareToPercentCenter(queuedPremove.to, orientation);
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return null;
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
      ref={boardRef}
      onPointerDown={handleBoardPointerDown}
      onPointerMove={handleBoardPointerMove}
      onPointerUp={handleBoardPointerUp}
      onPointerCancel={handleBoardPointerCancel}
      onContextMenu={(e) => {
        if (queuedPremove || isPremoveMode) {
          e.preventDefault();
          setSelectedSquare(null);
          onClearPremove?.();
        }
      }}
      className={`relative w-full aspect-square select-none touch-none overflow-hidden transition-all ${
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
            const isPremoveFrom = queuedPremove?.from === sq;
            const isPremoveTo = queuedPremove?.to === sq;
            const targetMoves = legalTargets.get(sq);
            const isLegalTarget = Boolean(targetMoves && targetMoves.length > 0);
            const isPremoveTarget = isPremoveMode && premoveTargetSet.has(sq);
            const isChosenTarget = Boolean(
              targetMoves && targetMoves.every((m) => m.isChosenOneMove)
            );
            const isKingInCheck = inCheck && piece?.type === 'k' && piece.color === turn;
            const isMatedKing = isCheckmate && isKingInCheck;
            const trap = trapMap.get(sq);
            const wardColor = wardSet.get(sq);
            const poisonHere = poisonMap.get(sq);
            const lockedHere =
              stasisLock?.square === sq && piece?.color === stasisLock.color;
            const cloakedHere =
              shadowCloak?.square === sq && piece?.color === shadowCloak.color;
            const chosenHere =
              chosenOne?.square === sq && piece?.color === chosenOne.color;
            const isBeingDragged = dragGhost?.fromSq === sq;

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
                onKeyDown={(e) => handleSquareKeyDown(e, sq)}
                aria-label={`Square ${sq}${piece ? `, ${piece.color === 'w' ? 'White' : 'Black'} ${piece.type}` : ''}${trap ? ', Tactical square' : ''}${poisonHere ? `, Poisoned (${poisonHere.turnsRemaining} turns left)` : ''}${isPremoveFrom || isPremoveTo ? ', Pre-move queued' : ''}`}
                className="relative flex items-center justify-center w-full h-full p-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-teal-500 transition-colors duration-150 cursor-pointer"
                style={{ backgroundColor: bg }}
              >
                {/* Last move crisp destination accent ring */}
                {isLastTo && (
                  <span className="absolute inset-0 pointer-events-none ring-2 ring-inset ring-amber-400/75 dark:ring-amber-300/70" />
                )}

                {/* Queued Pre-move chess.com crimson highlight */}
                {(isPremoveFrom || isPremoveTo) && (
                  <span
                    className={`absolute inset-0 pointer-events-none ${
                      isPremoveTo
                        ? 'bg-rose-500/40 ring-2 ring-inset ring-rose-500/85'
                        : 'bg-rose-500/30 ring-2 ring-inset ring-rose-400/70'
                    }`}
                  />
                )}

                {/* Selection tint */}
                {isSelected && (
                  <span
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      backgroundColor: isPremoveMode
                        ? 'rgba(244, 63, 94, 0.34)'
                        : theme.selected,
                    }}
                  />
                )}

                {/* Check / Checkmate highlight */}
                {isKingInCheck && (
                  <span
                    className={`absolute inset-0 pointer-events-none ${
                      isMatedKing ? 'ring-2 ring-inset ring-red-500 animate-pulse' : ''
                    }`}
                    style={{
                      background: isMatedKing
                        ? 'radial-gradient(circle, rgba(220,38,38,0.88) 0%, rgba(220,38,38,0.42) 68%, rgba(185,28,28,0.18) 100%)'
                        : 'radial-gradient(circle, rgba(220,38,38,0.68) 0%, rgba(220,38,38,0.22) 68%, transparent 100%)',
                    }}
                  />
                )}
                {isMatedKing && (
                  <span
                    aria-hidden="true"
                    className={`absolute top-0.5 right-0.5 z-20 w-4 h-4 rounded-full bg-red-600 text-white font-mono text-[10px] font-bold flex items-center justify-center shadow-md pointer-events-none ${
                      rotated180 ? 'rotate-180' : ''
                    }`}
                  >
                    #
                  </span>
                )}

                {/* Mystery / Revealed Tile Effect marker (SVG so dashed square & diamond stay crisp at every viewport size) */}
                {trap && (
                  <span
                    className="absolute inset-0 pointer-events-none flex items-center justify-center transition-opacity animate-tile-pop-in"
                    title={
                      cardVisibility === 'revealed'
                        ? `${TILE_EFFECTS[trap.cardId].name}: ${TILE_EFFECTS[trap.cardId].summary}`
                        : 'Mystery Tile Effect (Non-King pieces)'
                    }
                  >
                    <svg
                      viewBox="0 0 64 64"
                      className="absolute inset-0 w-full h-full pointer-events-none"
                      aria-hidden="true"
                    >
                      <rect
                        x="6.5"
                        y="6.5"
                        width="51"
                        height="51"
                        rx="6"
                        fill="none"
                        stroke={
                          cardVisibility === 'revealed'
                            ? TILE_EFFECTS[trap.cardId].accentHex
                            : isLight
                              ? '#0F172A'
                              : '#F8FAFC'
                        }
                        strokeOpacity={
                          cardVisibility === 'revealed'
                            ? 0.72
                            : isLight
                              ? 0.34
                              : 0.44
                        }
                        strokeWidth="1.45"
                        strokeDasharray="4.6 3.5"
                        strokeLinecap="round"
                      />
                      {!piece && cardVisibility !== 'revealed' && (
                        <polygon
                          points="32,24.5 39.5,32 32,39.5 24.5,32"
                          fill="none"
                          stroke={isLight ? '#1E293B' : '#F8FAFC'}
                          strokeOpacity={isLight ? 0.58 : 0.64}
                          strokeWidth="1.5"
                          strokeLinejoin="miter"
                        />
                      )}
                    </svg>
                    {!piece && cardVisibility === 'revealed' && (
                      <TileArtwork
                        id={trap.cardId}
                        className={`relative w-[62%] h-[62%] opacity-85 transition-transform duration-300 ${
                          rotated180 ? 'rotate-180' : ''
                        }`}
                      />
                    )}
                  </span>
                )}

                {/* Legal move indicator */}
                {isLegalTarget && !piece && (
                  <span
                    className={`relative z-10 w-[26%] h-[26%] rounded-full pointer-events-none ${
                      isChosenTarget
                        ? 'bg-amber-400/85 ring-2 ring-amber-200/80'
                        : 'bg-slate-900/25 dark:bg-slate-950/35'
                    }`}
                  />
                )}

                {isLegalTarget && piece && (
                  <span
                    className={`absolute inset-[6%] rounded-full border-[4px] pointer-events-none z-10 ${
                      isTargetWardedCapture
                        ? 'border-teal-500/85 border-dashed'
                        : isChosenTarget
                          ? 'border-amber-400/85'
                          : 'border-slate-900/35'
                    }`}
                  />
                )}

                {/* Pre-move pseudo-legal target indicator (subtle rose tint so it's distinct from live moves) */}
                {isPremoveTarget && !piece && (
                  <span className="relative z-10 w-[24%] h-[24%] rounded-full bg-rose-500/55 pointer-events-none" />
                )}
                {isPremoveTarget && piece && (
                  <span className="absolute inset-[7%] rounded-full border-[3.5px] border-rose-500/60 border-dashed pointer-events-none z-10" />
                )}

                {/* Extra Life Shield ring (centered under piece) */}
                {wardColor && piece && (
                  <span
                    className="absolute inset-0 pointer-events-none z-[5]"
                    title="Extra Life (absorbs next enemy capture or Tile Hazard; wears off if this piece gives check)"
                  >
                    <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="#14B8A6"
                        fillOpacity="0.12"
                        stroke="#2DD4BF"
                        strokeWidth="5"
                      />
                    </svg>
                    <span className="absolute top-0.5 right-0.5">
                      <Heart className="w-3 h-3 text-teal-600 dark:text-teal-300 fill-teal-500/45 drop-shadow-sm" />
                    </span>
                  </span>
                )}

                {/* Chosen One Queen-Power Golden Aura Circle (dead-center under piece) */}
                {chosenHere && piece && (
                  <span
                    className="absolute inset-0 pointer-events-none z-[5]"
                    title="Chosen One (moves like a Queen this turn)"
                  >
                    <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="#FACC15"
                        fillOpacity="0.18"
                        stroke="#F59E0B"
                        strokeWidth="5.5"
                      />
                      <circle
                        cx="50"
                        cy="50"
                        r="35"
                        stroke="#FDE047"
                        strokeWidth="2"
                        strokeOpacity="0.7"
                      />
                    </svg>
                  </span>
                )}

                {/* Shadow Cloak Untargetable ring (dead-center under piece) */}
                {cloakedHere && piece && (
                  <span
                    className="absolute inset-0 pointer-events-none z-[5]"
                    title="Shadow Cloak (cannot be captured this turn)"
                  >
                    <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="#4F46E5"
                        fillOpacity="0.16"
                        stroke="#818CF8"
                        strokeWidth="5"
                      />
                    </svg>
                    <span className="absolute bottom-0.5 left-0.5">
                      <EyeOff className="w-3 h-3 text-indigo-600 dark:text-indigo-300 drop-shadow-sm" />
                    </span>
                  </span>
                )}

                {/* Poison 3-section green ring under piece (lit green sections = turns left: 3, 2, or 1) */}
                {poisonHere && piece && (
                  <span
                    className="absolute inset-0 pointer-events-none z-[6]"
                    title={`Poisoned — ${poisonHere.turnsRemaining} ${poisonHere.turnsRemaining === 1 ? 'turn' : 'turns'} left`}
                  >
                    <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
                      <circle cx="50" cy="50" r="41" fill="#65A30D" fillOpacity="0.14" />
                      {[-80, 40, 160].map((angle, idx) => {
                        const isLit = idx < poisonHere.turnsRemaining;
                        return (
                          <circle
                            key={angle}
                            cx="50"
                            cy="50"
                            r="41"
                            stroke={isLit ? '#84CC16' : 'rgba(15, 23, 42, 0.24)'}
                            strokeWidth="6.5"
                            strokeLinecap="round"
                            strokeDasharray="68 190"
                            transform={`rotate(${angle} 50 50)`}
                          />
                        );
                      })}
                    </svg>
                  </span>
                )}

                {/* Stasis Snare Frozen ring (dead-center under piece) */}
                {lockedHere && piece && (
                  <span
                    className="absolute inset-0 pointer-events-none z-[7]"
                    title="Frozen by Stasis Snare for 1 turn"
                  >
                    <svg viewBox="0 0 100 100" className="w-full h-full" fill="none" aria-hidden="true">
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        fill="#38BDF8"
                        fillOpacity="0.18"
                        stroke="#38BDF8"
                        strokeWidth="5"
                      />
                    </svg>
                    <span className="absolute top-0.5 right-0.5">
                      <Lock className="w-3 h-3 text-sky-600 dark:text-sky-200 drop-shadow-sm" />
                    </span>
                  </span>
                )}

                {/* Piece */}
                {piece && (
                  <div
                    className={`relative z-10 w-[92%] h-[92%] pointer-events-none transition-transform duration-300 ${
                      rotated180 ? 'rotate-180' : ''
                    } ${
                      isSelected && !isBeingDragged ? 'scale-105 -translate-y-0.5' : ''
                    } ${isBeingDragged ? 'opacity-25 scale-90' : cloakedHere ? 'opacity-75' : ''}`}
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

      {/* Top-Level RNG Piece Kill Animations (renders cleanly over neighboring squares) */}
      {activeKills.length > 0 && (
        <div
          className="absolute inset-0 pointer-events-none z-30 overflow-visible"
          aria-hidden="true"
        >
          {activeKills.map((kill) => {
            const col = displayFiles.findIndex((f) => f === kill.square[0]);
            const row = displayRanks.findIndex((r) => r === Number(kill.square[1]));
            if (col < 0 || row < 0) return null;
            return (
              <div
                key={kill.id}
                className={`absolute w-[12.5%] h-[12.5%] overflow-visible ${rotated180 ? 'rotate-180' : ''}`}
                style={{
                  left: `${col * 12.5}%`,
                  top: `${row * 12.5}%`,
                }}
              >
                <PieceKillAnimation
                  piece={kill.piece}
                  color={kill.color}
                  pieceStyle={pieceStyle}
                  style={kill.style}
                />
              </div>
            );
          })}
        </div>
      )}

      {/* Smooth Floating Piece Ghost while Dragging */}
      {dragGhost && (
        <div
          className="absolute pointer-events-none z-30 w-[14.5%] h-[14.5%] -translate-x-1/2 -translate-y-1/2 drop-shadow-xl"
          style={{
            left: `${dragGhost.xPct}%`,
            top: `${dragGhost.yPct}%`,
          }}
        >
          <div className={`w-full h-full ${rotated180 ? 'rotate-180' : ''}`}>
            <ChessPiece type={dragGhost.piece} color={dragGhost.color} styleId={pieceStyle} />
          </div>
        </div>
      )}

      {/* Persistent Line Barrier Energy Wall Overlay (clean luminous lane, zero harsh slashes) */}
      {lineBarrier && barrierOverlayStyle && (
        <div
          className="absolute pointer-events-none z-15 ring-2 ring-inset ring-teal-400/85 bg-teal-400/18 shadow-[inset_0_0_16px_rgba(45,212,191,0.32)]"
          style={barrierOverlayStyle}
          aria-hidden="true"
        />
      )}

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

      {/* Queued Pre-Move Dashed Crimson Arrow Overlay */}
      {premoveArrowGeo && (
        <svg
          viewBox="0 0 100 100"
          className="absolute inset-0 w-full h-full pointer-events-none z-20"
          aria-hidden="true"
        >
          <defs>
            <marker
              id="premove-arrowhead"
              markerWidth="4.2"
              markerHeight="4.2"
              refX="2.8"
              refY="2.1"
              orient="auto"
            >
              <polygon points="0 0, 4.2 2.1, 0 4.2" fill="rgba(244, 63, 94, 0.85)" />
            </marker>
          </defs>
          <line
            x1={premoveArrowGeo.x1}
            y1={premoveArrowGeo.y1}
            x2={premoveArrowGeo.x2}
            y2={premoveArrowGeo.y2}
            stroke="rgba(244, 63, 94, 0.78)"
            strokeWidth="1.65"
            strokeDasharray="2.8 1.8"
            strokeLinecap="round"
            markerEnd="url(#premove-arrowhead)"
          />
        </svg>
      )}

      {/* Game Master Floating-Hand Tile-Placement Intro / Mid-Match Drop Overlay */}
      {dealingOverlay && dealingOverlay.tiles.length > 0 && (
        <GameMasterDealerOverlay
          tiles={dealingOverlay.tiles}
          orientation={orientation}
          activeIndex={dealingOverlay.activeIndex}
          isStamping={dealingOverlay.isStamping}
          isMidMatch={dealingOverlay.isMidMatch}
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
          <div
            className={`rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#151921] p-5 shadow-2xl animate-subtle-pop ${
              rotated180 ? 'rotate-180' : ''
            }`}
          >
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
