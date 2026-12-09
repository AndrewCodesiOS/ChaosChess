import type { Color, PieceSymbol, Square } from 'chess.js';
import { Chess } from 'chess.js';
import type { BoardTile, TileEffectDef, TileEffectId } from '../types/chess';

export const TILE_EFFECTS: Record<TileEffectId, TileEffectDef> = {
  false_floor: {
    id: 'false_floor',
    name: 'False Floor',
    kind: 'hazard',
    summary: 'Floor collapses—the piece falls through and is lost.',
    ruleDetail:
      'The square opens beneath any non-King piece that lands here, dropping it off the board permanently (spared only if losing it would illegally expose its own King to check).',
    accentHex: '#DC2626',
  },
  stasis_snare: {
    id: 'stasis_snare',
    name: 'Stasis Snare',
    kind: 'hazard',
    summary: 'Freezes the landing piece in place for 1 turn.',
    ruleDetail:
      'Crystalline frost locks any non-King piece onto this square so it cannot move on its owner’s next turn (unless no other legal move exists).',
    accentHex: '#0284C7',
  },
  phantom_warp: {
    id: 'phantom_warp',
    name: 'Phantom Warp',
    kind: 'hazard',
    summary: 'Teleports the piece back to its home ranks.',
    ruleDetail:
      'A hidden rift pulls any non-King piece back to an open square on its own back three ranks, disrupting an attack while keeping both Kings safe.',
    accentHex: '#7C3AED',
  },
  shatter_hex: {
    id: 'shatter_hex',
    name: 'Shatter Hex',
    kind: 'hazard',
    summary: 'Demotes a piece down one tier (Q→R→B→P).',
    ruleDetail:
      'Cracks a landing Queen into a Rook, a Rook into a Bishop, or a Bishop/Knight into a Pawn. Pawns that step here are knocked back one square if open.',
    accentHex: '#E11D48',
  },
  tempo_surge: {
    id: 'tempo_surge',
    name: 'Tempo Surge',
    kind: 'boon',
    summary: 'Grants an immediate bonus turn.',
    ruleDetail:
      'Any non-King piece landing here without giving check grants its player an immediate second consecutive move to seize the initiative.',
    accentHex: '#D97706',
  },
  aegis_ward: {
    id: 'aegis_ward',
    name: 'Aegis Ward',
    kind: 'boon',
    summary: 'Grants a one-hit capture shield.',
    ruleDetail:
      'Wraps the landing non-King piece in a geometric ward. The next capture attempt against it shatters the shield instead of taking the piece.',
    accentHex: '#0F766E',
  },
  pawn_ascension: {
    id: 'pawn_ascension',
    name: 'Ascension',
    kind: 'boon',
    summary: 'Upgrades a piece one tier (P→N, N/B→R).',
    ruleDetail:
      'Elevates a Pawn into a Knight or a Knight/Bishop into a Rook. Rooks and Queens that step on Ascension receive an Aegis Ward shield instead.',
    accentHex: '#CA8A04',
  },
  reinforce: {
    id: 'reinforce',
    name: 'Reinforce',
    kind: 'boon',
    summary: 'Rallies a fresh friendly Pawn onto an open square.',
    ruleDetail:
      'Summons a new friendly Pawn onto an open adjacent square (or home pawn rank) to bolster your structure around the triggered tile.',
    accentHex: '#059669',
  },
};

export const ALL_TILE_EFFECT_IDS: TileEffectId[] = [
  'false_floor',
  'stasis_snare',
  'phantom_warp',
  'shatter_hex',
  'tempo_surge',
  'aegis_ward',
  'pawn_ascension',
  'reinforce',
];

// Backwards-compatible exports
export const TRAP_CARDS = TILE_EFFECTS;
export const ALL_TRAP_CARD_IDS = ALL_TILE_EFFECT_IDS;

export function generateSeed(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function hashSeed(seed: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: string): () => number {
  let a = hashSeed(seed);
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

/**
 * Generates symmetrically balanced mystery tile effects across ranks 3–6
 * so neither player has an unfair opening bias, deterministically derived from match seed.
 */
export function generateBoardTraps(
  seed: string,
  enabledIds: TileEffectId[],
  count: number
): BoardTile[] {
  const validPool = enabledIds.filter((id) => Boolean(TILE_EFFECTS[id]));
  const pool = validPool.length > 0 ? validPool : ALL_TILE_EFFECT_IDS;
  const rng = createSeededRng(`tiles:${seed}`);
  const pairCount = Math.max(1, Math.min(4, Math.floor(count / 2)));

  // Candidate pairs: (file, rank 3 or 4) mirrored to (mirrored file, rank 6 or 5)
  const candidates: Array<[Square, Square]> = [];
  for (let f = 0; f < 8; f++) {
    for (const r of [3, 4]) {
      const sqA = `${FILES[f]}${r}` as Square;
      const mirrorFile = FILES[7 - f];
      const mirrorRank = 9 - r;
      const sqB = `${mirrorFile}${mirrorRank}` as Square;
      candidates.push([sqA, sqB]);
    }
  }

  // Fisher-Yates shuffle
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  // Shuffle effect pool so different effects are preferred before repeating
  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  const tiles: BoardTile[] = [];
  const usedSquares = new Set<Square>();
  let poolCursor = 0;

  for (const [sqA, sqB] of candidates) {
    if (tiles.length >= pairCount * 2) break;
    if (usedSquares.has(sqA) || usedSquares.has(sqB)) continue;
    const effectId = shuffledPool[poolCursor % shuffledPool.length];
    poolCursor++;
    tiles.push({ square: sqA, cardId: effectId, triggered: false });
    tiles.push({ square: sqB, cardId: effectId, triggered: false });
    usedSquares.add(sqA);
    usedSquares.add(sqB);
  }

  return tiles;
}

/**
 * Safely mutates a FEN's side-to-move while clearing en passant to preserve legal FEN.
 */
export function flipFenTurn(fen: string, targetTurn: Color): string {
  const parts = fen.split(' ');
  parts[1] = targetTurn;
  parts[3] = '-';
  return parts.join(' ');
}

function isSelfKingSafe(fen: string, color: Color): boolean {
  try {
    const checkSelf = new Chess(flipFenTurn(fen, color));
    return !checkSelf.inCheck();
  } catch {
    return false;
  }
}

/**
 * False Floor: removes the landing non-King piece if doing so does not illegally expose its own King to check.
 */
export function applyFalseFloor(
  chess: Chess,
  landingSquare: Square,
  color: Color,
  piece: PieceSymbol
): boolean {
  if (piece === 'k') return false;
  const test = new Chess(chess.fen());
  test.remove(landingSquare);
  if (isSelfKingSafe(test.fen(), color)) {
    chess.remove(landingSquare);
    return true;
  }
  return false;
}

/**
 * Phantom Warp: moves a non-King piece to a deterministic open square on its home ranks (1-3 or 6-8).
 */
export function applyPhantomWarp(
  chess: Chess,
  fromSquare: Square,
  color: Color,
  piece: PieceSymbol,
  seedKey: string
): Square | null {
  if (piece === 'k') return null;
  const ranks = color === 'w' ? [1, 2, 3] : [8, 7, 6];
  const candidates: Square[] = [];
  for (const r of ranks) {
    for (const f of FILES) {
      const sq = `${f}${r}` as Square;
      if (sq !== fromSquare && !chess.get(sq)) {
        candidates.push(sq);
      }
    }
  }
  if (candidates.length === 0) return null;

  const rng = createSeededRng(seedKey);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const dest of candidates) {
    const test = new Chess(chess.fen());
    test.remove(fromSquare);
    test.put({ type: piece, color }, dest);
    if (isSelfKingSafe(test.fen(), color)) {
      chess.remove(fromSquare);
      chess.put({ type: piece, color }, dest);
      return dest;
    }
  }
  return null;
}

/**
 * Shatter Hex: demotes Q->R, R->B, B/N->P; pawns are knocked back 1 rank if open.
 */
export function applyShatterHex(
  chess: Chess,
  landingSquare: Square,
  color: Color,
  piece: PieceSymbol
):
  | { kind: 'demoted'; newPiece: PieceSymbol; square: Square }
  | { kind: 'pushed_back'; square: Square }
  | null {
  if (piece === 'k') return null;

  const downgradeMap: Partial<Record<PieceSymbol, PieceSymbol>> = {
    q: 'r',
    r: 'b',
    b: 'p',
    n: 'p',
  };

  const targetPiece = downgradeMap[piece];
  if (targetPiece) {
    const test = new Chess(chess.fen());
    test.put({ type: targetPiece, color }, landingSquare);
    if (isSelfKingSafe(test.fen(), color)) {
      chess.put({ type: targetPiece, color }, landingSquare);
      return { kind: 'demoted', newPiece: targetPiece, square: landingSquare };
    }
    return null;
  }

  // Pawn: knock back 1 rank toward home if open and safe
  if (piece === 'p') {
    const file = landingSquare[0];
    const rank = Number(landingSquare[1]);
    const backRank = color === 'w' ? rank - 1 : rank + 1;
    if (backRank >= 2 && backRank <= 7) {
      const dest = `${file}${backRank}` as Square;
      if (!chess.get(dest)) {
        const test = new Chess(chess.fen());
        test.remove(landingSquare);
        test.put({ type: 'p', color }, dest);
        if (isSelfKingSafe(test.fen(), color)) {
          chess.remove(landingSquare);
          chess.put({ type: 'p', color }, dest);
          return { kind: 'pushed_back', square: dest };
        }
      }
    }
  }
  return null;
}

/**
 * Ascension: upgrades P->N, N/B->R; Rooks and Queens receive an Aegis Ward shield.
 */
export function applyPawnAscension(
  chess: Chess,
  landingSquare: Square,
  color: Color,
  piece: PieceSymbol
):
  | { kind: 'upgraded'; newPiece: PieceSymbol; square: Square }
  | { kind: 'warded'; square: Square }
  | null {
  if (piece === 'k') return null;

  const upgradeMap: Partial<Record<PieceSymbol, PieceSymbol>> = {
    p: 'n',
    n: 'r',
    b: 'r',
  };

  const nextPiece = upgradeMap[piece];
  if (nextPiece) {
    const test = new Chess(chess.fen());
    test.put({ type: nextPiece, color }, landingSquare);
    if (isSelfKingSafe(test.fen(), color)) {
      chess.put({ type: nextPiece, color }, landingSquare);
      return { kind: 'upgraded', newPiece: nextPiece, square: landingSquare };
    }
    return null;
  }

  // Rooks and Queens already high-tier: grant Aegis Ward instead
  return { kind: 'warded', square: landingSquare };
}

/**
 * Reinforce: summons a fresh friendly Pawn onto an open adjacent square (ranks 2–7),
 * falling back to an open home pawn-rank square if adjacent squares are full.
 */
export function applyReinforce(
  chess: Chess,
  landingSquare: Square,
  color: Color,
  piece: PieceSymbol,
  seedKey: string
): Square | null {
  if (piece === 'k') return null;
  const fileIdx = FILES.indexOf(landingSquare[0] as (typeof FILES)[number]);
  const rank = Number(landingSquare[1]);

  const adjacent: Square[] = [];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const nf = fileIdx + df;
      const nr = rank + dr;
      if (nf >= 0 && nf < 8 && nr >= 2 && nr <= 7) {
        const sq = `${FILES[nf]}${nr}` as Square;
        if (!chess.get(sq)) adjacent.push(sq);
      }
    }
  }

  const homeRank = color === 'w' ? 2 : 7;
  const homeOpen: Square[] = [];
  for (const f of FILES) {
    const sq = `${f}${homeRank}` as Square;
    if (!chess.get(sq)) homeOpen.push(sq);
  }

  const candidates = adjacent.length > 0 ? adjacent : homeOpen;
  if (candidates.length === 0) return null;

  const rng = createSeededRng(seedKey);
  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  for (const dest of candidates) {
    const test = new Chess(chess.fen());
    test.put({ type: 'p', color }, dest);
    if (isSelfKingSafe(test.fen(), color)) {
      chess.put({ type: 'p', color }, dest);
      return dest;
    }
  }
  return null;
}
