import type { Chess, Color, PieceSymbol, Square } from 'chess.js';
import type {
  ChosenOneBuff,
  LineBarrier,
  ShadowCloak,
  StasisLock,
  WardShield,
} from '../types/chess';
import { getChaosLegalMoves } from './traps';

export interface QueuedPremove {
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

function toSquare(fileIdx: number, rankNum: number): Square | null {
  if (fileIdx < 0 || fileIdx > 7 || rankNum < 1 || rankNum > 8) return null;
  return `${FILES[fileIdx]}${rankNum}` as Square;
}

function addRaySquares(
  set: Set<Square>,
  fileIdx: number,
  rankNum: number,
  dirs: ReadonlyArray<readonly [number, number]>
): void {
  for (const [df, dr] of dirs) {
    let f = fileIdx + df;
    let r = rankNum + dr;
    while (f >= 0 && f <= 7 && r >= 1 && r <= 8) {
      const sq = toSquare(f, r);
      if (sq) set.add(sq);
      f += df;
      r += dr;
    }
  }
}

const BISHOP_DIRS = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
] as const;

const ROOK_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

const QUEEN_DIRS = [...BISHOP_DIRS, ...ROOK_DIRS] as const;

const KNIGHT_OFFSETS = [
  [1, 2],
  [2, 1],
  [2, -1],
  [1, -2],
  [-1, -2],
  [-2, -1],
  [-2, 1],
  [-1, 2],
] as const;

/**
 * Generates chess.com-style pseudo-legal pre-move target squares for a player's own piece
 * while waiting for the opponent's turn. Ray pieces ignore intermediate blockers since those
 * squares may clear before the player's turn begins, and pawns allow diagonal capture targets
 * in case an enemy piece moves onto them.
 */
export function getPremoveTargets(
  chess: Chess,
  from: Square,
  myColor: Color,
  chosenOne?: ChosenOneBuff | null
): Square[] {
  const piece = chess.get(from);
  if (!piece || piece.color !== myColor) return [];

  const fileIdx = FILES.indexOf(from[0] as (typeof FILES)[number]);
  const rankNum = Number(from[1]);
  if (fileIdx < 0 || Number.isNaN(rankNum)) return [];

  const targets = new Set<Square>();

  switch (piece.type) {
    case 'p': {
      const dir = myColor === 'w' ? 1 : -1;
      const startRank = myColor === 'w' ? 2 : 7;
      const fwd1 = toSquare(fileIdx, rankNum + dir);
      if (fwd1) targets.add(fwd1);
      if (rankNum === startRank) {
        const fwd2 = toSquare(fileIdx, rankNum + dir * 2);
        if (fwd2) targets.add(fwd2);
      }
      const capLeft = toSquare(fileIdx - 1, rankNum + dir);
      const capRight = toSquare(fileIdx + 1, rankNum + dir);
      if (capLeft) targets.add(capLeft);
      if (capRight) targets.add(capRight);
      break;
    }
    case 'n': {
      for (const [df, dr] of KNIGHT_OFFSETS) {
        const sq = toSquare(fileIdx + df, rankNum + dr);
        if (sq) targets.add(sq);
      }
      break;
    }
    case 'b': {
      addRaySquares(targets, fileIdx, rankNum, BISHOP_DIRS);
      break;
    }
    case 'r': {
      addRaySquares(targets, fileIdx, rankNum, ROOK_DIRS);
      break;
    }
    case 'q': {
      addRaySquares(targets, fileIdx, rankNum, QUEEN_DIRS);
      break;
    }
    case 'k': {
      for (const [df, dr] of QUEEN_DIRS) {
        const sq = toSquare(fileIdx + df, rankNum + dr);
        if (sq) targets.add(sq);
      }
      // Allow castling premoves from home king square
      if (myColor === 'w' && from === 'e1') {
        targets.add('g1');
        targets.add('c1');
      } else if (myColor === 'b' && from === 'e8') {
        targets.add('g8');
        targets.add('c8');
      }
      break;
    }
  }

  // Chosen One empowers a piece with Queen sliding movement
  if (chosenOne && chosenOne.square === from && chosenOne.color === myColor) {
    addRaySquares(targets, fileIdx, rankNum, QUEEN_DIRS);
  }

  targets.delete(from);
  return Array.from(targets);
}

export function isPremovePromotion(
  chess: Chess,
  from: Square,
  to: Square,
  myColor: Color
): boolean {
  const piece = chess.get(from);
  if (!piece || piece.color !== myColor || piece.type !== 'p') return false;
  return (myColor === 'w' && to[1] === '8') || (myColor === 'b' && to[1] === '1');
}

/**
 * Resolves a queued pre-move against the exact current legal Chaos Chess move set
 * when the player's turn arrives.
 */
export function resolveQueuedPremove(
  chess: Chess,
  premove: QueuedPremove,
  chaosOpts: {
    stasisLock?: StasisLock | null;
    lineBarrier?: LineBarrier | null;
    shadowCloak?: ShadowCloak | null;
    chosenOne?: ChosenOneBuff | null;
    wards?: WardShield[];
  }
): { legal: true; from: Square; to: Square; promotion?: PieceSymbol } | { legal: false } {
  const legalMoves = getChaosLegalMoves(chess, chaosOpts);
  const matching = legalMoves.filter((m) => m.from === premove.from && m.to === premove.to);
  if (matching.length === 0) {
    return { legal: false };
  }
  const needsPromotion = matching.some((m) => Boolean(m.promotion));
  if (needsPromotion) {
    const desired = premove.promotion ?? 'q';
    const promoMatch = matching.find((m) => m.promotion === desired) ?? matching[0];
    return {
      legal: true,
      from: premove.from,
      to: premove.to,
      promotion: (promoMatch.promotion as PieceSymbol | undefined) ?? 'q',
    };
  }
  return { legal: true, from: premove.from, to: premove.to };
}
