import type { Color, PieceSymbol, Square } from 'chess.js';
import { Chess } from 'chess.js';
import type {
  BoardTile,
  ChaosLegalMove,
  ChosenOneBuff,
  LineBarrier,
  ShadowCloak,
  StasisLock,
  TileEffectDef,
  TileEffectId,
  WardShield,
} from '../types/chess';

export const TILE_EFFECTS: Record<TileEffectId, TileEffectDef> = {
  // === BOONS (7) ===
  line_barrier: {
    id: 'line_barrier',
    name: 'Line Barrier',
    kind: 'boon',
    summary: 'Blocks a full vertical or horizontal line for 1 turn.',
    ruleDetail:
      'Projects an energy wall across the entire vertical file or horizontal rank of this square—enemy pieces cannot land on any square along that line on their next turn.',
    accentHex: '#0D9488',
  },
  chosen_one: {
    id: 'chosen_one',
    name: 'Chosen One',
    kind: 'boon',
    summary: 'Empowers the piece to move like a Queen next turn.',
    ruleDetail:
      'Crowns the landing non-King piece in sovereign light so it can move like a Queen on its owner’s next turn. Queens that land here receive an Extra Life instead.',
    accentHex: '#EAB308',
  },
  aegis_ward: {
    id: 'aegis_ward',
    name: 'Extra Life',
    kind: 'boon',
    summary: 'Absorbs the next capture or Hazard (lost on check).',
    ruleDetail:
      'Grants the landing non-King piece a one-hit Extra Life. The next enemy capture—or the next Hazard tile it steps on—breaks the Extra Life instead of harming the piece. Delivering check immediately removes that piece’s Extra Life.',
    accentHex: '#0F766E',
  },
  shadow_cloak: {
    id: 'shadow_cloak',
    name: 'Shadow Cloak',
    kind: 'boon',
    summary: 'Makes the landing piece untargetable for 1 turn.',
    ruleDetail:
      'Veils the landing non-King piece in shadow until its owner’s next turn—enemy pieces cannot capture it while cloaked.',
    accentHex: '#6366F1',
  },
  tempo_surge: {
    id: 'tempo_surge',
    name: 'Tempo Surge',
    kind: 'boon',
    summary: 'Grants an immediate bonus turn.',
    ruleDetail:
      'Any non-King piece landing here without giving check grants its player an immediate second consecutive move (max 1 bonus turn per sequence; hitting a second Tempo Surge on a bonus turn grants Extra Life instead).',
    accentHex: '#D97706',
  },
  pawn_ascension: {
    id: 'pawn_ascension',
    name: 'Ascension',
    kind: 'boon',
    summary: 'Upgrades a piece one tier (P→N, N/B→R).',
    ruleDetail:
      'Elevates a Pawn into a Knight or a Knight/Bishop into a Rook. Rooks and Queens that step on Ascension receive an Extra Life instead.',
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

  // === HAZARDS (5) ===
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
  poison_curse: {
    id: 'poison_curse',
    name: 'Poison',
    kind: 'hazard',
    summary: 'Poisons the piece—it perishes after 3 of its owner’s turns.',
    ruleDetail:
      'Infects the landing non-King piece with creeping venom. At the end of 3 of its owner’s turns, the poisoned piece perishes off the board (unless saved by Extra Life or shielding its King from check).',
    accentHex: '#65A30D',
  },
};

export const ALL_TILE_EFFECT_IDS: TileEffectId[] = [
  'line_barrier',
  'chosen_one',
  'aegis_ward',
  'shadow_cloak',
  'tempo_surge',
  'pawn_ascension',
  'reinforce',
  'false_floor',
  'stasis_snare',
  'phantom_warp',
  'shatter_hex',
  'poison_curse',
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
 * Generates up to 16 symmetrically balanced mystery tiles (8 mirrored pairs across ranks 3–6)
 * so neither player has an opening advantage, deterministically derived from the match seed.
 */
export function generateBoardTraps(
  seed: string,
  enabledIds: TileEffectId[],
  count: number
): BoardTile[] {
  const validPool = enabledIds.filter((id) => Boolean(TILE_EFFECTS[id]));
  const pool = validPool.length > 0 ? validPool : ALL_TILE_EFFECT_IDS;
  const rng = createSeededRng(`tiles:${seed}`);
  const pairCount = Math.max(1, Math.min(8, Math.floor(count / 2)));

  // 16 symmetric candidate pairs covering all 32 squares of ranks 3–6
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

  for (let i = candidates.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [candidates[i], candidates[j]] = [candidates[j], candidates[i]];
  }

  const shuffledPool = [...pool];
  for (let i = shuffledPool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledPool[i], shuffledPool[j]] = [shuffledPool[j], shuffledPool[i]];
  }

  const tiles: BoardTile[] = [];
  const usedSquares = new Set<Square>();
  const highVarianceCapped = new Set<TileEffectId>(['false_floor', 'tempo_surge']);
  const pairCounts = new Map<TileEffectId, number>();
  const enforceVarianceCap = shuffledPool.length >= 4;
  let poolCursor = 0;

  for (const [sqA, sqB] of candidates) {
    if (tiles.length >= pairCount * 2) break;
    if (usedSquares.has(sqA) || usedSquares.has(sqB)) continue;

    // Pick next effect from shuffled pool, capping high-variance tiles (False Floor / Tempo Surge)
    // to 1 mirrored pair per match when enough other effects are enabled to avoid RNG blowouts
    let effectId = shuffledPool[poolCursor % shuffledPool.length];
    if (enforceVarianceCap) {
      for (let attempt = 0; attempt < shuffledPool.length; attempt++) {
        const candidateId = shuffledPool[(poolCursor + attempt) % shuffledPool.length];
        if (!highVarianceCapped.has(candidateId) || (pairCounts.get(candidateId) ?? 0) < 1) {
          effectId = candidateId;
          poolCursor = poolCursor + attempt + 1;
          break;
        }
        if (attempt === shuffledPool.length - 1) {
          poolCursor++;
        }
      }
    } else {
      poolCursor++;
    }

    pairCounts.set(effectId, (pairCounts.get(effectId) ?? 0) + 1);
    tiles.push({ square: sqA, cardId: effectId, triggered: false });
    tiles.push({ square: sqB, cardId: effectId, triggered: false });
    usedSquares.add(sqA);
    usedSquares.add(sqB);
  }

  return tiles;
}

/**
 * Generates a fresh symmetric pair of mystery tiles mid-match (empty middle squares only)
 * for Game Master Mid-Match Drops.
 */
export function generateMidMatchDrop(
  seed: string,
  ply: number,
  existingTraps: BoardTile[],
  chess: Chess,
  enabledIds: TileEffectId[]
): BoardTile[] {
  const activeCount = existingTraps.filter((t) => !t.triggered).length;
  if (activeCount >= 16) return [];

  const validPool = enabledIds.filter((id) => Boolean(TILE_EFFECTS[id]));
  const pool = validPool.length > 0 ? validPool : ALL_TILE_EFFECT_IDS;
  const activeSquares = new Set(existingTraps.filter((t) => !t.triggered).map((t) => t.square));

  const candidates: Array<[Square, Square]> = [];
  for (let f = 0; f < 8; f++) {
    for (const r of [3, 4]) {
      const sqA = `${FILES[f]}${r}` as Square;
      const sqB = `${FILES[7 - f]}${9 - r}` as Square;
      if (
        !activeSquares.has(sqA) &&
        !activeSquares.has(sqB) &&
        !chess.get(sqA) &&
        !chess.get(sqB)
      ) {
        candidates.push([sqA, sqB]);
      }
    }
  }

  if (candidates.length === 0) return [];

  const rng = createSeededRng(`drop:${seed}:${ply}`);
  const [sqA, sqB] = candidates[Math.floor(rng() * candidates.length)];
  const effectId = pool[Math.floor(rng() * pool.length)];

  return [
    { square: sqA, cardId: effectId, triggered: false },
    { square: sqB, cardId: effectId, triggered: false },
  ];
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

export function isSelfKingSafe(fen: string, color: Color): boolean {
  try {
    const checkSelf = new Chess(flipFenTurn(fen, color));
    return !checkSelf.inCheck();
  } catch {
    return false;
  }
}

export function isSquareBlockedByBarrier(
  sq: Square,
  barrier: LineBarrier | null,
  moverColor: Color
): boolean {
  if (!barrier || barrier.blockedColor !== moverColor) return false;
  return barrier.axis === 'file' ? sq[0] === barrier.target : sq[1] === barrier.target;
}

/**
 * Unified legal move calculator for Chaos Chess (used by Board UI, Move Executor, and Bot AI).
 * - Adds Queen-style sliding moves for a Chosen One empowered piece (check-safe)
 * - Enforces Stasis Snare, Line Barrier, and Shadow Cloak with automatic check-escape fallback
 */
export function getChaosLegalMoves(
  chess: Chess,
  opts: {
    stasisLock?: StasisLock | null;
    lineBarrier?: LineBarrier | null;
    shadowCloak?: ShadowCloak | null;
    chosenOne?: ChosenOneBuff | null;
    wards?: WardShield[];
  } = {}
): ChaosLegalMove[] {
  const turn = chess.turn();
  const stdVerbose = chess.moves({ verbose: true });

  const allMoves: ChaosLegalMove[] = stdVerbose.map((m) => ({
    from: m.from,
    to: m.to,
    piece: m.piece,
    captured: m.captured,
    promotion: m.promotion,
    isChosenOneMove: false,
  }));

  // Add Queen-ray moves for Chosen One piece
  if (opts.chosenOne && opts.chosenOne.color === turn) {
    const sq = opts.chosenOne.square;
    const pc = chess.get(sq);
    if (pc && pc.color === turn && pc.type !== 'k') {
      const existingTargets = new Set(
        allMoves.filter((m) => m.from === sq).map((m) => m.to)
      );
      const fileIdx = FILES.indexOf(sq[0] as (typeof FILES)[number]);
      const rankNum = Number(sq[1]);
      const dirs = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ];

      for (const [df, dr] of dirs) {
        let nf = fileIdx + df;
        let nr = rankNum + dr;
        while (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
          const targetSq = `${FILES[nf]}${nr}` as Square;
          const occupant = chess.get(targetSq);
          if (occupant && occupant.color === turn) break;
          if (occupant && occupant.type === 'k') break;

          if (!existingTargets.has(targetSq)) {
            const isPawnPromo =
              pc.type === 'p' && ((turn === 'w' && nr === 8) || (turn === 'b' && nr === 1));
            const test = new Chess(chess.fen());
            test.remove(sq);
            test.put({ type: isPawnPromo ? 'q' : pc.type, color: turn }, targetSq);
            if (isSelfKingSafe(test.fen(), turn)) {
              allMoves.push({
                from: sq,
                to: targetSq,
                piece: pc.type,
                captured: occupant?.type,
                promotion: isPawnPromo ? 'q' : undefined,
                isChosenOneMove: true,
              });
              existingTargets.add(targetSq);
            }
          }

          if (occupant) break;
          nf += df;
          nr += dr;
        }
      }
    }
  }

  let filtered = allMoves;

  // 0. Extra Life while in check: capturing an enemy Extra Life piece bounces both pieces back
  // to their starting squares, which cannot get the King out of check — strictly illegal!
  if (chess.inCheck() && opts.wards && opts.wards.length > 0) {
    const enemyWardedSquares = new Set<Square>();
    for (const w of opts.wards) {
      if (w.color !== turn) {
        enemyWardedSquares.add(w.square);
      }
    }
    if (enemyWardedSquares.size > 0) {
      filtered = filtered.filter((m) => !enemyWardedSquares.has(m.to));
    }
  }

  // 1. Stasis Snare: frozen piece cannot move unless it's the only piece with legal moves
  if (opts.stasisLock && opts.stasisLock.color === turn) {
    const withoutStasis = filtered.filter((m) => m.from !== opts.stasisLock!.square);
    if (withoutStasis.length > 0) filtered = withoutStasis;
  }

  // 2. Shadow Cloak: enemy cannot capture the cloaked piece unless no other legal moves exist
  if (opts.shadowCloak && opts.shadowCloak.color !== turn) {
    const withoutCloaked = filtered.filter((m) => m.to !== opts.shadowCloak!.square);
    if (withoutCloaked.length > 0) filtered = withoutCloaked;
  }

  // 3. Line Barrier: enemy cannot land on any square along the blocked file/rank (check-safe fallback)
  if (opts.lineBarrier && opts.lineBarrier.blockedColor === turn) {
    const withoutBarrier = filtered.filter(
      (m) => !isSquareBlockedByBarrier(m.to, opts.lineBarrier!, turn)
    );
    if (withoutBarrier.length > 0) filtered = withoutBarrier;
  }

  return filtered;
}

/**
 * Checks for checkmate including Chaos rules (e.g. when the King is in check and every
 * remaining chess.js escape move would bounce off an enemy Extra Life shield).
 */
export function isChaosCheckmate(
  chess: Chess,
  opts: {
    stasisLock?: StasisLock | null;
    lineBarrier?: LineBarrier | null;
    shadowCloak?: ShadowCloak | null;
    chosenOne?: ChosenOneBuff | null;
    wards?: WardShield[];
  } = {}
): boolean {
  if (chess.isCheckmate()) return true;
  if (!chess.inCheck()) return false;
  return getChaosLegalMoves(chess, opts).length === 0;
}

/**
 * Fast, allocation-free check for whether a piece of `type` & `color` on `from`
 * directly attacks `target` on the given board state.
 */
function isPieceAttackingSquare(
  chess: Chess,
  from: Square,
  type: PieceSymbol,
  color: Color,
  target: Square
): boolean {
  if (from === target) return false;
  const sf = FILES.indexOf(from[0] as (typeof FILES)[number]);
  const sr = Number(from[1]);
  const tf = FILES.indexOf(target[0] as (typeof FILES)[number]);
  const tr = Number(target[1]);
  if (sf < 0 || tf < 0) return false;

  const df = tf - sf;
  const dr = tr - sr;
  const adf = Math.abs(df);
  const adr = Math.abs(dr);

  if (type === 'p') {
    const dir = color === 'w' ? 1 : -1;
    return adf === 1 && dr === dir;
  }
  if (type === 'n') {
    return (adf === 1 && adr === 2) || (adf === 2 && adr === 1);
  }
  if (type === 'k') {
    return adf <= 1 && adr <= 1;
  }

  const isDiag = adf === adr && adf > 0;
  const isOrtho = (df === 0 || dr === 0) && (df !== 0 || dr !== 0);
  if (type === 'b' && !isDiag) return false;
  if (type === 'r' && !isOrtho) return false;
  if (type === 'q' && !isDiag && !isOrtho) return false;

  const stepF = df === 0 ? 0 : df > 0 ? 1 : -1;
  const stepR = dr === 0 ? 0 : dr > 0 ? 1 : -1;
  let nf = sf + stepF;
  let nr = sr + stepR;
  while (nf !== tf || nr !== tr) {
    const sq = `${FILES[nf]}${nr}` as Square;
    if (chess.get(sq)) return false;
    nf += stepF;
    nr += stepR;
  }
  return true;
}

/**
 * Delivering check immediately removes Extra Life from any piece belonging to
 * `checkingColor` that is currently attacking the opponent's King.
 */
export function stripExtraLifeOnCheck(
  chess: Chess,
  wards: WardShield[],
  checkingColor: Color
): { remaining: WardShield[]; stripped: WardShield[] } {
  if (wards.length === 0 || !chess.inCheck()) {
    return { remaining: wards, stripped: [] };
  }

  const defenderColor: Color = checkingColor === 'w' ? 'b' : 'w';
  if (chess.turn() !== defenderColor) {
    return { remaining: wards, stripped: [] };
  }

  let kingSquare: Square | null = null;
  const board = chess.board();
  for (let r = 0; r < 8; r++) {
    for (let f = 0; f < 8; f++) {
      const cell = board[r][f];
      if (cell && cell.type === 'k' && cell.color === defenderColor) {
        kingSquare = cell.square;
        break;
      }
    }
    if (kingSquare) break;
  }
  if (!kingSquare) {
    return { remaining: wards, stripped: [] };
  }

  const remaining: WardShield[] = [];
  const stripped: WardShield[] = [];
  for (const w of wards) {
    if (w.color !== checkingColor) {
      remaining.push(w);
      continue;
    }
    const piece = chess.get(w.square);
    if (
      piece &&
      piece.color === checkingColor &&
      isPieceAttackingSquare(chess, w.square, piece.type, checkingColor, kingSquare)
    ) {
      stripped.push(w);
    } else {
      remaining.push(w);
    }
  }

  return { remaining, stripped };
}

/**
 * Executes a Chosen One Queen-ray move directly on a Chess instance, updating turn, castling,
 * en passant, and move clocks cleanly.
 */
export function executeChosenOneMove(
  chess: Chess,
  from: Square,
  to: Square,
  promotion?: PieceSymbol
): {
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  san: string;
} | null {
  const moving = chess.get(from);
  if (!moving || moving.color !== chess.turn()) return null;

  const target = chess.get(to);
  if (target && (target.color === moving.color || target.type === 'k')) return null;

  const nextColor: Color = moving.color === 'w' ? 'b' : 'w';
  const rankNum = Number(to[1]);
  const finalPromo =
    moving.type === 'p' && ((moving.color === 'w' && rankNum === 8) || (moving.color === 'b' && rankNum === 1))
      ? promotion || 'q'
      : undefined;

  chess.remove(from);
  chess.put({ type: finalPromo || moving.type, color: moving.color }, to);

  // Advance turn & move counters cleanly in FEN
  const parts = chess.fen().split(' ');
  parts[1] = nextColor;
  parts[3] = '-';
  const halfMove = target || moving.type === 'p' ? 0 : (Number(parts[4]) || 0) + 1;
  const fullMove = moving.color === 'b' ? (Number(parts[5]) || 1) + 1 : Number(parts[5]) || 1;
  parts[4] = String(halfMove);
  parts[5] = String(fullMove);
  chess.load(parts.join(' '));

  const piecePrefix = moving.type === 'p' ? (target ? from[0] : '') : moving.type.toUpperCase();
  const cap = target ? 'x' : '';
  const promoText = finalPromo ? `=${finalPromo.toUpperCase()}` : '';
  const checkSuffix = chess.isCheckmate() ? '#' : chess.inCheck() ? '+' : '';
  const san = `${piecePrefix}${cap}${to}${promoText}${checkSuffix}★`;

  return {
    piece: moving.type,
    captured: target?.type,
    promotion: finalPromo,
    san,
  };
}

/**
 * False Floor: removes the landing non-King piece if doing so does not expose its own King to check.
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
 * Poison expiry: removes a poisoned non-King piece once its 3-turn countdown ends
 * (spared if removing it would illegally expose its own King to check).
 */
export function applyPoisonPerish(
  chess: Chess,
  square: Square,
  color: Color
): PieceSymbol | null {
  const piece = chess.get(square);
  if (!piece || piece.color !== color || piece.type === 'k') return null;
  const test = new Chess(chess.fen());
  test.remove(square);
  if (isSelfKingSafe(test.fen(), color)) {
    chess.remove(square);
    return piece.type;
  }
  return null;
}

/**
 * Ascension: upgrades P->N, N/B->R; Rooks and Queens receive an Extra Life instead.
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

  // Clamp pawn spawns away from the enemy's 2nd rank so Reinforce never gifts an instant promotion
  const minSpawnRank = color === 'w' ? 2 : 3;
  const maxSpawnRank = color === 'w' ? 6 : 7;

  const adjacent: Square[] = [];
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (df === 0 && dr === 0) continue;
      const nf = fileIdx + df;
      const nr = rank + dr;
      if (nf >= 0 && nf < 8 && nr >= minSpawnRank && nr <= maxSpawnRank) {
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

/**
 * Picks deterministic vertical ('file') or horizontal ('rank') orientation for Line Barrier.
 */
export function pickLineBarrierAxis(seedKey: string): 'file' | 'rank' {
  const rng = createSeededRng(seedKey);
  return rng() < 0.5 ? 'file' : 'rank';
}
