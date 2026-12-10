import { Chess, type Color, type Move, type PieceSymbol, type Square } from 'chess.js';
import type {
  BoardTile,
  BotProfile,
  ChaosLegalMove,
  ChosenOneBuff,
  LineBarrier,
  PoisonCurse,
  ShadowCloak,
  StasisLock,
  TileEffectId,
  WardShield,
} from '../types/chess';
import {
  ALL_TILE_EFFECT_IDS,
  executeChosenOneMove,
  flipFenTurn,
  getChaosLegalMoves,
  isChaosCheckmate,
  stripExtraLifeOnCheck,
  TILE_EFFECTS,
} from './traps';
import { BOSS_PROFILES, computeBossAiMoveBias, isBossId } from './bosses';

export { BOSS_PROFILES };

export const BOT_PROFILES: BotProfile[] = [
  {
    id: 'novice-400',
    name: 'The Initiate',
    elo: 400,
    description: 'First steps onto the board—plays natural moves and leaves occasional openings.',
    depth: 1,
    timeBudgetMs: 180,
    quiescence: false,
    noiseCp: 165,
    blunderRate: 0.22,
    bookMaxPly: 2,
  },
  {
    id: 'casual-800',
    name: 'The Wanderer',
    elo: 800,
    description: 'Develops smoothly across the board and spots immediate captures and mates.',
    depth: 2,
    timeBudgetMs: 320,
    quiescence: true,
    noiseCp: 82,
    blunderRate: 0.1,
    bookMaxPly: 4,
  },
  {
    id: 'club-1200',
    name: 'The Sentinel',
    elo: 1200,
    description: 'Protects its king early, defends pieces carefully, and punishes loose tactics.',
    depth: 3,
    timeBudgetMs: 560,
    quiescence: true,
    noiseCp: 28,
    blunderRate: 0.025,
    bookMaxPly: 8,
  },
  {
    id: 'candidate-1500',
    name: 'The Oracle',
    elo: 1500,
    description: 'Calculates sharp forcing lines, forks, and calculated tile gambits.',
    depth: 4,
    timeBudgetMs: 820,
    quiescence: true,
    noiseCp: 10,
    blunderRate: 0,
    bookMaxPly: 10,
  },
  {
    id: 'expert-1800',
    name: 'The Architect',
    elo: 1800,
    description: 'Commands deep theory, fortress-tight king safety, and relentless endgames.',
    depth: 5,
    timeBudgetMs: 1150,
    quiescence: true,
    noiseCp: 4,
    blunderRate: 0,
    bookMaxPly: 12,
  },
  {
    id: 'master-2100',
    name: 'Game Master',
    elo: 2100,
    description:
      'The sovereign white-gloved hand behind Chaos Chess’s mystery tiles. Calculates deeply with zero mercy.',
    depth: 6,
    timeBudgetMs: 1550,
    quiescence: true,
    noiseCp: 0,
    blunderRate: 0,
    bookMaxPly: 14,
  },
];

const MATE_SCORE = 100000;
const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

// PeSTO middlegame & endgame material values (centipawns)
const MG_VALUE: Record<PieceSymbol, number> = {
  p: 82,
  n: 337,
  b: 365,
  r: 477,
  q: 1025,
  k: 0,
};

const EG_VALUE: Record<PieceSymbol, number> = {
  p: 94,
  n: 281,
  b: 297,
  r: 512,
  q: 936,
  k: 0,
};

const GAME_PHASE_INC: Record<PieceSymbol, number> = {
  p: 0,
  n: 1,
  b: 1,
  r: 2,
  q: 4,
  k: 0,
};

const MG_PST: Record<PieceSymbol, number[]> = {
  p: [
      0,   0,   0,   0,   0,   0,  0,   0,
     98, 134,  61,  95,  68, 126, 34, -11,
     -6,   7,  26,  31,  65,  56, 25, -20,
    -14,  13,   6,  21,  23,  12, 17, -23,
    -27,  -2,  -5,  12,  17,   6, 10, -25,
    -26,  -4,  -4, -10,   3,   3, 33, -12,
    -35,  -1, -20, -23, -15,  24, 38, -22,
      0,   0,   0,   0,   0,   0,  0,   0,
  ],
  n: [
    -167, -89, -34, -49,  61, -97, -15, -107,
     -73, -41,  72,  36,  23,  62,   7,  -17,
     -47,  60,  37,  65,  84, 129,  73,   44,
      -9,  17,  19,  53,  37,  69,  18,   22,
     -13,   4,  16,  13,  28,  19,  21,   -8,
     -23,  -9,  12,  10,  19,  17,  25,  -16,
     -29, -53, -12,  -3,  -1,  18, -14,  -19,
    -105, -21, -58, -33, -17, -28, -19,  -23,
  ],
  b: [
    -29,   4, -82, -37, -25, -42,   7,  -8,
    -26,  16, -18, -13,  30,  59,  18, -47,
    -16,  37,  43,  40,  35,  50,  37,  -2,
     -4,   5,  19,  50,  37,  37,   7,  -2,
     -6,  13,  13,  26,  34,  12,  10,   4,
      0,  15,  15,  15,  14,  27,  18,  10,
      4,  15,  16,   0,   7,  21,  33,   1,
    -33,  -3, -14, -21, -13, -12, -39, -21,
  ],
  r: [
     32,  42,  32,  51, 63,  9,  31,  43,
     27,  32,  58,  62, 80, 67,  26,  44,
     -5,  19,  26,  36, 17, 45,  61,  16,
    -24, -11,   7,  26, 24, 35,  -8, -20,
    -36, -26, -12,  -1,  9, -7,   6, -23,
    -45, -25, -16, -17,  3,  0,  -5, -33,
    -44, -16, -20,  -9, -1, 11,  -6, -71,
    -19, -13,   1,  17, 16,  7, -37, -26,
  ],
  q: [
    -28,   0,  29,  12,  59,  44,  43,  45,
    -24, -39,  -5,   1, -16,  57,  28,  54,
    -13, -17,   7,   8,  29,  56,  47,  57,
    -27, -27, -16, -16,  -1,  17,  -2,   1,
     -9, -26,  -9, -10,  -2,  -4,   3,  -3,
    -14,   2, -11,  -2,  -5,   2,  14,   5,
    -35,  -8,  11,   2,   8,  15,  -3,   1,
     -1, -18,  -9,  10, -15, -25, -31, -50,
  ],
  k: [
    -90, -60, -60, -70, -70, -60, -60, -90,
    -80, -60, -60, -70, -70, -60, -60, -80,
    -70, -50, -50, -60, -60, -50, -50, -70,
    -60, -45, -45, -55, -55, -45, -45, -60,
    -50, -35, -35, -45, -45, -35, -35, -50,
    -35, -25, -30, -45, -45, -30, -25, -35,
    -10,  -5, -18, -55, -55, -25,  -5, -10,
     15,  45,  22, -28,   0, -22,  42,  18,
  ],
};

const EG_PST: Record<PieceSymbol, number[]> = {
  p: [
      0,   0,   0,   0,   0,   0,  0,   0,
    178, 173, 158, 134, 147, 132, 165, 187,
     94, 100,  85,  67,  56,  53,  82,  84,
     32,  24,  13,   5,  -2,   4,  17,  17,
     13,   9,  -3,  -7,  -7,  -8,   3,  -1,
      4,   7,  -6,   1,   0,  -5,  -1,  -8,
     13,   8,   8,  10,  13,   0,   2,  -7,
      0,   0,   0,   0,   0,   0,  0,   0,
  ],
  n: [
    -58, -38, -13, -28, -31, -27, -63, -99,
    -25,  -8, -25,  -2,  -9, -25, -24, -52,
    -24, -20,  10,   9,  -1,  -9, -19, -41,
    -17,   3,  22,  22,  22,  11,   8, -18,
    -18,  -6,  16,  25,  16,  17,   4, -18,
    -23,  -3,  -1,  15,  10,  -3, -20, -22,
    -42, -20, -10,  -5,  -2, -20, -23, -44,
    -29, -51, -23, -15, -22, -18, -50, -64,
  ],
  b: [
    -14, -21, -11,  -8, -7,  -9, -17, -24,
     -8,  -4,   7, -12, -3, -13,  -4, -14,
      2,  -8,   0,  -1, -2,   6,   0,   4,
     -3,   9,  12,   9, 14,  10,   3,   2,
     -6,   3,  13,  19,  7,  10,  -3,  -9,
    -12,  -3,   8,  10, 13,   3,  -7, -15,
    -14, -18,  -7,  -1,  4,  -9, -15, -27,
    -23,  -9, -23,  -5, -9, -16,  -5, -17,
  ],
  r: [
     13, 10, 18, 15, 12,  12,   8,   5,
     11, 13, 13, 11, -3,   3,   8,   3,
      7,  7,  7,  5,  4,  -3,  -5,  -3,
      4,  3, 13,  1,  2,   1,  -1,   2,
      3,  5,  8,  4, -5,  -6,  -8, -11,
     -4,  0, -5, -1, -7, -12,  -8, -16,
     -6, -6,  0,  2, -9,  -9, -11,  -3,
     -9,  2,  3, -1, -5, -13,   4, -20,
  ],
  q: [
     -9,  22,  22,  27,  27,  19,  10,  20,
    -17,  20,  32,  41,  58,  25,  30,   0,
    -20,   6,   9,  49,  47,  35,  19,   9,
      3,  22,  24,  45,  57,  40,  57,  36,
    -18,  28,  19,  47,  31,  34,  39,  23,
    -16, -27,  15,   6,   9,  17,  10,   5,
    -22, -23, -30, -16, -16, -23, -36, -32,
    -33, -28, -22, -43,  -5, -32, -20, -41,
  ],
  k: [
    -74, -35, -18, -18, -11,  15,   4, -17,
    -12,  17,  14,  17,  17,  38,  23,  11,
     10,  17,  23,  15,  20,  45,  44,  13,
     -8,  22,  24,  27,  26,  33,  26,   3,
    -18,  -4,  21,  24,  27,  23,   9, -11,
    -19,  -3,  11,  21,  23,  16,   7,  -9,
    -27, -11,   4,  13,  14,   4,  -5, -17,
    -53, -34, -21, -11, -28, -14, -24, -43,
  ],
};

// Expanded ECO opening book including replies to flank openings
const OPENING_BOOK: Record<string, string[]> = {
  '': ['e4', 'd4', 'Nf3', 'c4'],
  'e4': ['e5', 'c5', 'e6', 'c6'],
  'd4': ['d5', 'Nf6', 'e6'],
  'c4': ['e5', 'Nf6', 'c5'],
  'Nf3': ['d5', 'Nf6', 'c5'],
  'g4': ['d5', 'e5'],
  'b4': ['e5', 'd5'],
  'f4': ['d5', 'Nf6'],
  'e4 e5': ['Nf3', 'Bc4', 'Nc3'],
  'e4 e5 Nf3': ['Nc6', 'Nf6'],
  'e4 e5 Nf3 Nc6': ['Bb5', 'Bc4', 'd4'],
  'e4 e5 Nf3 Nc6 Bb5': ['a6', 'Nf6'],
  'e4 e5 Nf3 Nc6 Bb5 a6': ['Ba4', 'Bxc6'],
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4': ['Nf6'],
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6': ['O-O'],
  'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O': ['Be7', 'b5'],
  'e4 e5 Nf3 Nc6 Bc4': ['Bc5', 'Nf6'],
  'e4 e5 Nf3 Nc6 Bc4 Bc5': ['c3', 'O-O', 'd3'],
  'e4 e5 Nf3 Nc6 Bc4 Bc5 c3': ['Nf6'],
  'e4 e5 Nf3 Nc6 Bc4 Nf6': ['d3', 'Ng5', 'Nc3'],
  'e4 e5 Nf3 Nc6 d4': ['exd4'],
  'e4 e5 Nf3 Nc6 d4 exd4': ['Nxd4'],
  'e4 e5 Nf3 Nc6 d4 exd4 Nxd4': ['Bc5', 'Nf6'],
  'e4 c5': ['Nf3', 'Nc3', 'c3'],
  'e4 c5 Nf3': ['d6', 'Nc6', 'e6'],
  'e4 c5 Nf3 d6': ['d4', 'Bb5+'],
  'e4 c5 Nf3 d6 d4': ['cxd4'],
  'e4 c5 Nf3 d6 d4 cxd4': ['Nxd4'],
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4': ['Nf6'],
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6': ['Nc3'],
  'e4 c5 Nf3 Nc6': ['d4', 'Bb5'],
  'e4 c5 Nf3 Nc6 d4': ['cxd4'],
  'e4 c5 Nf3 Nc6 d4 cxd4': ['Nxd4'],
  'e4 e6': ['d4', 'Nf3'],
  'e4 e6 d4': ['d5'],
  'e4 e6 d4 d5': ['Nc3', 'Nd2', 'e5', 'exd5'],
  'e4 e6 d4 d5 Nc3': ['Nf6', 'Bb4', 'dxe4'],
  'e4 e6 d4 d5 Nc3 Nf6': ['Bg5', 'e5', 'exd5'],
  'e4 e6 d4 d5 Nc3 Bb4': ['e5', 'exd5', 'a3'],
  'e4 e6 d4 d5 Nd2': ['Nf6', 'c5', 'dxe4'],
  'e4 e6 d4 d5 e5': ['c5'],
  'e4 e6 d4 d5 e5 c5': ['c3'],
  'e4 e6 d4 d5 e5 c5 c3': ['Nc6'],
  'e4 c6': ['d4', 'Nc3'],
  'e4 c6 d4': ['d5'],
  'e4 c6 d4 d5': ['Nc3', 'Nd2', 'e5', 'exd5'],
  'e4 c6 d4 d5 Nc3': ['dxe4'],
  'e4 c6 d4 d5 Nc3 dxe4': ['Nxe4'],
  'e4 c6 d4 d5 Nc3 dxe4 Nxe4': ['Bf5', 'Nd7'],
  'd4 d5': ['c4', 'Bf4', 'Nf3'],
  'd4 d5 c4': ['e6', 'c6', 'dxc4'],
  'd4 d5 c4 e6': ['Nc3', 'Nf3'],
  'd4 d5 c4 e6 Nc3': ['Nf6', 'Be7'],
  'd4 d5 c4 e6 Nc3 Nf6': ['Bg5', 'Nf3', 'cxd5'],
  'd4 d5 c4 c6': ['Nf3', 'Nc3'],
  'd4 d5 Bf4': ['Nf6', 'c5', 'e6'],
  'd4 Nf6': ['c4', 'Nf3', 'Bf4'],
  'd4 Nf6 c4': ['e6', 'g6', 'c5'],
  'd4 Nf6 c4 g6': ['Nc3', 'Nf3'],
  'd4 Nf6 c4 g6 Nc3': ['Bg7', 'd5'],
  'd4 Nf6 c4 e6': ['Nc3', 'Nf3'],
  'd4 Nf6 c4 e6 Nc3': ['Bb4', 'd5'],
};

const PIECE_ORDER_VALUE: Record<PieceSymbol, number> = {
  p: 100,
  n: 320,
  b: 330,
  r: 500,
  q: 900,
  k: 20000,
};

function gaussianNoise(sigma: number): number {
  if (sigma <= 0) return 0;
  let u = 0;
  let v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v) * sigma;
}

function positionKey(chess: Chess): string {
  const parts = chess.fen().split(' ');
  return `${parts[0]} ${parts[1]} ${parts[2]} ${parts[3]}`;
}

/**
 * PeSTO tapered static board evaluation with pawn structure, passed pawns,
 * rook open-file/7th-rank activity, king safety, and endgame mop-up.
 * Returned from the side-to-move perspective.
 */
export function evaluatePosition(chess: Chess): number {
  if (chess.isCheckmate()) return -MATE_SCORE;
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) return 0;

  const board = chess.board();
  const fenParts = chess.fen().split(' ');
  const castling = fenParts[2] || '-';

  let mgWhite = 0;
  let mgBlack = 0;
  let egWhite = 0;
  let egBlack = 0;
  let phase = 0;
  let whiteBishops = 0;
  let blackBishops = 0;
  let wKingR = 7;
  let wKingC = 4;
  let bKingR = 0;
  let bKingC = 4;

  // Per-file pawn counts and most-advanced pawn rows for structure & open files
  const wPawnCount = [0, 0, 0, 0, 0, 0, 0, 0];
  const bPawnCount = [0, 0, 0, 0, 0, 0, 0, 0];
  const wPawns: Array<{ r: number; c: number }> = [];
  const bPawns: Array<{ r: number; c: number }> = [];
  const wRooks: Array<{ r: number; c: number }> = [];
  const bRooks: Array<{ r: number; c: number }> = [];

  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (!cell) continue;
      const sqWhite = r * 8 + c;
      const sqBlack = (7 - r) * 8 + c;
      phase += GAME_PHASE_INC[cell.type];

      if (cell.color === 'w') {
        mgWhite += MG_VALUE[cell.type] + MG_PST[cell.type][sqWhite];
        egWhite += EG_VALUE[cell.type] + EG_PST[cell.type][sqWhite];
        if (cell.type === 'b') whiteBishops++;
        else if (cell.type === 'p') {
          wPawnCount[c]++;
          wPawns.push({ r, c });
        } else if (cell.type === 'r') {
          wRooks.push({ r, c });
        } else if (cell.type === 'k') {
          wKingR = r;
          wKingC = c;
        }
      } else {
        mgBlack += MG_VALUE[cell.type] + MG_PST[cell.type][sqBlack];
        egBlack += EG_VALUE[cell.type] + EG_PST[cell.type][sqBlack];
        if (cell.type === 'b') blackBishops++;
        else if (cell.type === 'p') {
          bPawnCount[c]++;
          bPawns.push({ r, c });
        } else if (cell.type === 'r') {
          bRooks.push({ r, c });
        } else if (cell.type === 'k') {
          bKingR = r;
          bKingC = c;
        }
      }
    }
  }

  // Bishop pair
  if (whiteBishops >= 2) {
    mgWhite += 32;
    egWhite += 48;
  }
  if (blackBishops >= 2) {
    mgBlack += 32;
    egBlack += 48;
  }

  // Pawn structure: doubled, isolated, and passed pawns
  const passedMg = [0, 120, 72, 42, 22, 12, 8, 0];
  const passedEg = [0, 185, 118, 68, 36, 18, 10, 0];

  for (let c = 0; c < 8; c++) {
    if (wPawnCount[c] > 1) {
      mgWhite -= 13 * (wPawnCount[c] - 1);
      egWhite -= 18 * (wPawnCount[c] - 1);
    }
    if (bPawnCount[c] > 1) {
      mgBlack -= 13 * (bPawnCount[c] - 1);
      egBlack -= 18 * (bPawnCount[c] - 1);
    }
  }

  for (const wp of wPawns) {
    const hasLeft = wp.c > 0 && wPawnCount[wp.c - 1] > 0;
    const hasRight = wp.c < 7 && wPawnCount[wp.c + 1] > 0;
    if (!hasLeft && !hasRight) {
      mgWhite -= 12;
      egWhite -= 15;
    }
    // Passed pawn check (no enemy pawn ahead on same or adjacent file)
    let isPassed = true;
    for (const bp of bPawns) {
      if (Math.abs(bp.c - wp.c) <= 1 && bp.r < wp.r) {
        isPassed = false;
        break;
      }
    }
    if (isPassed) {
      mgWhite += passedMg[wp.r];
      egWhite += passedEg[wp.r];
    }
  }

  for (const bp of bPawns) {
    const hasLeft = bp.c > 0 && bPawnCount[bp.c - 1] > 0;
    const hasRight = bp.c < 7 && bPawnCount[bp.c + 1] > 0;
    if (!hasLeft && !hasRight) {
      mgBlack -= 12;
      egBlack -= 15;
    }
    let isPassed = true;
    for (const wp of wPawns) {
      if (Math.abs(wp.c - bp.c) <= 1 && wp.r > bp.r) {
        isPassed = false;
        break;
      }
    }
    if (isPassed) {
      const mirroredRow = 7 - bp.r;
      mgBlack += passedMg[mirroredRow];
      egBlack += passedEg[mirroredRow];
    }
  }

  // Rook open/semi-open files & 7th rank dominance
  for (const wr of wRooks) {
    if (wPawnCount[wr.c] === 0) {
      if (bPawnCount[wr.c] === 0) {
        mgWhite += 24;
        egWhite += 14;
      } else {
        mgWhite += 12;
        egWhite += 8;
      }
    }
    if (wr.r === 1) {
      mgWhite += 22;
      egWhite += 30;
    }
  }

  for (const br of bRooks) {
    if (bPawnCount[br.c] === 0) {
      if (wPawnCount[br.c] === 0) {
        mgBlack += 24;
        egBlack += 14;
      } else {
        mgBlack += 12;
        egBlack += 8;
      }
    }
    if (br.r === 6) {
      mgBlack += 22;
      egBlack += 30;
    }
  }

  // Middlegame King safety & castling structure
  const wHasCastling = castling.includes('K') || castling.includes('Q');
  const bHasCastling = castling.includes('k') || castling.includes('q');
  const wCastled = wKingR === 7 && (wKingC <= 2 || wKingC >= 6);
  const bCastled = bKingR === 0 && (bKingC <= 2 || bKingC >= 6);

  if (wCastled) {
    mgWhite += 48;
    for (let dc = -1; dc <= 1; dc++) {
      const col = wKingC + dc;
      if (col >= 0 && col < 8) {
        const p6 = board[6][col];
        const p5 = board[5][col];
        if (p6?.type === 'p' && p6.color === 'w') mgWhite += 18;
        else if (p5?.type === 'p' && p5.color === 'w') mgWhite += 8;
        else mgWhite -= 16;
      }
    }
  } else if (!wHasCastling) {
    mgWhite -= 52;
    if (wKingR < 7) mgWhite -= 60 * (7 - wKingR);
  }

  if (bCastled) {
    mgBlack += 48;
    for (let dc = -1; dc <= 1; dc++) {
      const col = bKingC + dc;
      if (col >= 0 && col < 8) {
        const p1 = board[1][col];
        const p2 = board[2][col];
        if (p1?.type === 'p' && p1.color === 'b') mgBlack += 18;
        else if (p2?.type === 'p' && p2.color === 'b') mgBlack += 8;
        else mgBlack -= 16;
      }
    }
  } else if (!bHasCastling) {
    mgBlack -= 52;
    if (bKingR > 0) mgBlack -= 60 * bKingR;
  }

  const mgPhase = Math.min(24, phase);
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  let egScore = egWhite - egBlack;

  // Endgame mop-up: drive enemy King to edge & bring winning King close to convert cleanly
  if (mgPhase <= 8 && Math.abs(egScore) >= 280) {
    const kingDist = Math.abs(wKingR - bKingR) + Math.abs(wKingC - bKingC);
    if (egScore > 0) {
      const bCenterDist = Math.abs(bKingR - 3.5) + Math.abs(bKingC - 3.5);
      egScore += Math.round(bCenterDist * 14 + (14 - kingDist) * 7);
    } else {
      const wCenterDist = Math.abs(wKingR - 3.5) + Math.abs(wKingC - 3.5);
      egScore -= Math.round(wCenterDist * 14 + (14 - kingDist) * 7);
    }
  }

  const whitePerspective = Math.round((mgScore * mgPhase + egScore * egPhase) / 24);
  return chess.turn() === 'w' ? whitePerspective : -whitePerspective;
}

type TTFlag = 'exact' | 'lower' | 'upper';

interface TTEntry {
  depth: number;
  score: number;
  flag: TTFlag;
  bestMoveUci?: string;
}

interface SearchContext {
  deadline: number;
  allowAbort: boolean;
  aborted: boolean;
  nodes: number;
  tt: Map<string, TTEntry>;
  killers: Array<[string | null, string | null]>;
}

const MAX_TT_ENTRIES = 18000;

function moveToUci(move: Move): string {
  return `${move.from}${move.to}${move.promotion || ''}`;
}

function scoreMoveOrdering(
  move: Move,
  ttBestUci: string | undefined,
  killerPair: [string | null, string | null] | undefined
): number {
  const uci = moveToUci(move);
  if (ttBestUci && uci === ttBestUci) return 1_000_000;

  let score = 0;
  if (move.captured) {
    score += 50_000 + 10 * PIECE_ORDER_VALUE[move.captured] - PIECE_ORDER_VALUE[move.piece];
  }
  if (move.promotion) {
    score += 40_000 + PIECE_ORDER_VALUE[move.promotion];
  }
  if (!move.captured && killerPair) {
    if (uci === killerPair[0]) score += 9_000;
    else if (uci === killerPair[1]) score += 8_000;
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    score += 95;
  }
  if (move.san.includes('+')) {
    score += 60;
  }
  return score;
}

function orderMoves(
  moves: Move[],
  ttBestUci?: string,
  killerPair?: [string | null, string | null]
): Move[] {
  return moves.sort(
    (a, b) => scoreMoveOrdering(b, ttBestUci, killerPair) - scoreMoveOrdering(a, ttBestUci, killerPair)
  );
}

function checkAbort(ctx: SearchContext): boolean {
  ctx.nodes++;
  if (ctx.aborted) return true;
  if (ctx.allowAbort && (ctx.nodes & 127) === 0 && performance.now() > ctx.deadline) {
    ctx.aborted = true;
    return true;
  }
  return false;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  qDepth: number,
  ctx: SearchContext
): number {
  if (checkAbort(ctx)) return 0;
  if (chess.isCheckmate()) return -MATE_SCORE;
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) return 0;

  const inCheck = chess.inCheck();

  if (!inCheck) {
    const standPat = evaluatePosition(chess);
    if (standPat >= beta) return beta;
    if (standPat > alpha) alpha = standPat;
    if (qDepth <= 0) return alpha;

    const tacticalMoves = orderMoves(
      chess
        .moves({ verbose: true })
        .filter((m) => Boolean(m.captured) || Boolean(m.promotion))
    );

    for (const move of tacticalMoves) {
      const gain = (move.captured ? PIECE_ORDER_VALUE[move.captured] : 0) + 220;
      if (standPat + gain < alpha && !move.promotion) continue;

      chess.move(move);
      const score = -quiescence(chess, -beta, -alpha, qDepth - 1, ctx);
      chess.undo();
      if (ctx.aborted) return 0;

      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    return alpha;
  }

  if (qDepth <= 0) return evaluatePosition(chess);
  const evasions = orderMoves(chess.moves({ verbose: true }));
  let best = -Infinity;
  for (const move of evasions) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1, ctx);
    chess.undo();
    if (ctx.aborted) return 0;

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
  }
  return best === -Infinity ? -MATE_SCORE : best;
}

function negamax(
  chess: Chess,
  depth: number,
  plyFromRoot: number,
  alpha: number,
  beta: number,
  useQuiescence: boolean,
  extensionsLeft: number,
  ctx: SearchContext
): number {
  if (checkAbort(ctx)) return 0;
  if (chess.isCheckmate()) return -MATE_SCORE + plyFromRoot * 10;
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) return 0;

  const inCheck = chess.inCheck();
  const effectiveDepth = inCheck && extensionsLeft > 0 ? depth + 1 : depth;
  const nextExt = inCheck && extensionsLeft > 0 ? extensionsLeft - 1 : extensionsLeft;

  if (effectiveDepth <= 0) {
    return useQuiescence
      ? quiescence(chess, alpha, beta, 5, ctx)
      : evaluatePosition(chess);
  }

  const alphaOrig = alpha;
  const key = positionKey(chess);
  const ttHit = ctx.tt.get(key);
  if (ttHit && ttHit.depth >= effectiveDepth) {
    if (ttHit.flag === 'exact') return ttHit.score;
    if (ttHit.flag === 'lower') alpha = Math.max(alpha, ttHit.score);
    else if (ttHit.flag === 'upper') beta = Math.min(beta, ttHit.score);
    if (alpha >= beta) return ttHit.score;
  }

  const killerPair = ctx.killers[plyFromRoot];
  const moves = orderMoves(chess.moves({ verbose: true }), ttHit?.bestMoveUci, killerPair);
  let best = -Infinity;
  let bestUci: string | undefined;

  for (const move of moves) {
    chess.move(move);
    const score = -negamax(
      chess,
      effectiveDepth - 1,
      plyFromRoot + 1,
      -beta,
      -alpha,
      useQuiescence,
      nextExt,
      ctx
    );
    chess.undo();
    if (ctx.aborted) return 0;

    if (score > best) {
      best = score;
      bestUci = moveToUci(move);
    }
    if (score > alpha) alpha = score;
    if (alpha >= beta) {
      if (!move.captured && !move.promotion) {
        const uci = moveToUci(move);
        if (!ctx.killers[plyFromRoot]) ctx.killers[plyFromRoot] = [null, null];
        if (ctx.killers[plyFromRoot][0] !== uci) {
          ctx.killers[plyFromRoot][1] = ctx.killers[plyFromRoot][0];
          ctx.killers[plyFromRoot][0] = uci;
        }
      }
      break;
    }
  }

  if (!ctx.aborted && ctx.tt.size < MAX_TT_ENTRIES) {
    const flag: TTFlag =
      best <= alphaOrig ? 'upper' : best >= beta ? 'lower' : 'exact';
    ctx.tt.set(key, {
      depth: effectiveDepth,
      score: best,
      flag,
      bestMoveUci: bestUci,
    });
  }

  return best;
}

export interface EvalResult {
  /** Centipawns from White's perspective (+ favors White, - favors Black) */
  cp: number;
  /** Positive = White mates in N, Negative = Black mates in N */
  mateIn: number | null;
}

/**
 * Computes an accurate live evaluation from White's perspective using guaranteed
 * complete depth-2 + quiescence (upgrading to depth-3/4 with TT within budget).
 */
export function evaluatePositionAccurate(fen: string): Promise<EvalResult> {
  return new Promise((resolve) => {
    setTimeout(() => {
      const chess = new Chess(fen);
      const turnSign = chess.turn() === 'w' ? 1 : -1;

      if (chess.isCheckmate()) {
        resolve({ cp: -MATE_SCORE * turnSign, mateIn: chess.turn() === 'w' ? -0 : 0 });
        return;
      }
      if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) {
        resolve({ cp: 0, mateIn: null });
        return;
      }

      const deadline = performance.now() + 185;
      let bestScore = evaluatePosition(chess);
      const sharedTt = new Map<string, TTEntry>();

      for (let d = 1; d <= 4; d++) {
        const ctx: SearchContext = {
          deadline,
          allowAbort: d >= 3,
          aborted: false,
          nodes: 0,
          tt: sharedTt,
          killers: [],
        };
        const score = negamax(chess, d, 0, -Infinity, Infinity, true, d >= 3 ? 1 : 0, ctx);
        if (!ctx.aborted) {
          bestScore = score;
        }
        if (Math.abs(bestScore) > MATE_SCORE - 500 || performance.now() > deadline) {
          break;
        }
      }

      const whiteScore = bestScore * turnSign;
      if (Math.abs(whiteScore) > MATE_SCORE - 1000) {
        const pliesToMate = Math.max(1, Math.round((MATE_SCORE - Math.abs(whiteScore)) / 10));
        const movesToMate = Math.max(1, Math.ceil(pliesToMate / 2));
        resolve({
          cp: whiteScore > 0 ? MATE_SCORE : -MATE_SCORE,
          mateIn: whiteScore > 0 ? movesToMate : -movesToMate,
        });
        return;
      }

      resolve({ cp: whiteScore, mateIn: null });
    }, 15);
  });
}

export interface BotChoiceOptions {
  fen: string;
  historySan: string[];
  profile: BotProfile;
  lockedSquare?: Square | null;
  stasisLock?: StasisLock | null;
  lineBarrier?: LineBarrier | null;
  shadowCloak?: ShadowCloak | null;
  chosenOne?: ChosenOneBuff | null;
  /** Active untriggered tiles ONLY when tile visibility is 'revealed' */
  revealedTraps?: BoardTile[];
  /** Armed untriggered mystery squares ONLY when tile visibility is 'hidden' (no cardId leaked!) */
  mysterySquares?: Square[];
  /** Public list of enabled Tile Effects in this match */
  enabledCardIds?: TileEffectId[];
  /** Public history of effects already triggered in this match (for smart card-counting) */
  triggeredCardIds?: TileEffectId[];
  wards?: WardShield[];
  poisonedPieces?: PoisonCurse[];
  /** True if the bot is currently playing a Tempo Surge bonus turn */
  isBonusTurn?: boolean;
}

function scoreChaosMoveOrdering(move: ChaosLegalMove): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_ORDER_VALUE[move.captured] - PIECE_ORDER_VALUE[move.piece];
  }
  if (move.promotion) {
    score += PIECE_ORDER_VALUE[move.promotion];
  }
  if (move.isChosenOneMove) {
    score += 120;
  }
  return score;
}

/**
 * Evaluates a single known Tile Effect outcome in centipawns for a specific piece & board state.
 */
function scoreSingleTileEffect(
  effectId: TileEffectId,
  piece: PieceSymbol,
  hasExtraLife: boolean,
  isBonusTurn: boolean
): number {
  const def = TILE_EFFECTS[effectId];
  if (!def) return 0;
  const pieceVal = PIECE_ORDER_VALUE[piece];

  if (def.kind === 'hazard') {
    if (hasExtraLife) {
      // Extra Life absorbs any Hazard—only costs the shield (~50cp)
      return -50;
    }
    switch (effectId) {
      case 'false_floor':
        return -Math.round(pieceVal * 1.12);
      case 'shatter_hex':
        return piece === 'p' ? -28 : -Math.round(pieceVal * 0.46);
      case 'poison_curse':
        return -Math.round(pieceVal * 0.65);
      case 'stasis_snare':
        return -90;
      case 'phantom_warp':
        return -75;
      default:
        return -80;
    }
  }

  switch (effectId) {
    case 'tempo_surge':
      return isBonusTurn ? (hasExtraLife ? 15 : 85) : 185;
    case 'chosen_one':
      return piece === 'q' ? (hasExtraLife ? 15 : 95) : 165;
    case 'pawn_ascension':
      return piece === 'p'
        ? 220
        : piece === 'n' || piece === 'b'
          ? 165
          : hasExtraLife
            ? 15
            : 85;
    case 'aegis_ward':
      return hasExtraLife ? 10 : Math.min(185, Math.round(pieceVal * 0.28) + 65);
    case 'line_barrier':
      return 115;
    case 'shadow_cloak':
      return Math.min(135, Math.round(pieceVal * 0.2) + 55);
    case 'reinforce':
      return 100;
    default:
      return 85;
  }
}

/**
 * Checks if a piece landing on `sq` would sit on a clear Queen-ray aimed at the enemy King
 * or an enemy Queen/Rook — used to evaluate "hoping a mystery tile is Chosen One".
 */
function evaluateChosenOneRayPotential(
  boardAfterMove: Chess,
  sq: Square,
  movingColor: Color
): number {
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

  let bestTarget = 0;
  for (const [df, dr] of dirs) {
    let nf = fileIdx + df;
    let nr = rankNum + dr;
    while (nf >= 0 && nf < 8 && nr >= 1 && nr <= 8) {
      const targetSq = `${FILES[nf]}${nr}` as Square;
      const occupant = boardAfterMove.get(targetSq);
      if (occupant) {
        if (occupant.color !== movingColor) {
          if (occupant.type === 'k') bestTarget = Math.max(bestTarget, 220);
          else if (occupant.type === 'q') bestTarget = Math.max(bestTarget, 260);
          else if (occupant.type === 'r') bestTarget = Math.max(bestTarget, 150);
          else if (occupant.type === 'b' || occupant.type === 'n')
            bestTarget = Math.max(bestTarget, 85);
        }
        break;
      }
      nf += df;
      nr += dr;
    }
  }
  return bestTarget;
}

/**
 * Evaluates immediate 1-move bonus-turn tactical upside if `tempo_surge` triggers right after `move`.
 * Used BOTH for exact 2-move combos on Revealed Tempo Surge tiles AND combo-hunting on Mystery tiles!
 */
function evaluateTempoSurgeFollowup(
  boardAfterMove: Chess,
  movingColor: Color,
  wards: WardShield[] | undefined
): number {
  if (boardAfterMove.inCheck() || boardAfterMove.isGameOver()) return 0;
  try {
    const surgeBoard = new Chess(flipFenTurn(boardAfterMove.fen(), movingColor));
    const followMoves = surgeBoard.moves({ verbose: true });
    if (followMoves.length === 0) return 0;

    let bestGain = 0;
    for (const fm of followMoves) {
      const targetWarded = Boolean(
        wards?.some((w) => w.square === fm.to && w.color !== movingColor)
      );
      if (targetWarded) continue;

      if (fm.san.includes('#')) {
        return 1200; // Immediate Tempo Surge 2-move checkmate combo!
      }
      let gain = 0;
      if (fm.captured) {
        gain = PIECE_ORDER_VALUE[fm.captured] * 0.72;
        if (fm.san.includes('+')) gain += 75;
      } else if (fm.promotion) {
        gain = 420;
      } else if (fm.san.includes('+')) {
        gain = 70;
      }
      if (gain > bestGain) bestGain = gain;
    }
    return Math.round(bestGain);
  } catch {
    return 0;
  }
}

/**
 * Unified Chaos Chess tactical & tile intelligence modifier for a candidate root move:
 * - Exact revealed tile evaluation (+ real 2-move Tempo Surge lookahead at 1500+ ELO)
 * - Fair non-cheating Mystery Tile EV + deck card-counting + combo-hunting (Tempo Surge / Chosen One / Ascension)
 * - Dynamic risk appetite (gamble more when behind; protect advantage when ahead)
 * - Active Poison countdown trading & cure logic
 */
function computeChaosMoveBonus(params: {
  move: ChaosLegalMove;
  boardBefore: Chess;
  boardAfter: Chess | null;
  options: BotChoiceOptions;
  movingColor: Color;
  rootEvalCp: number;
  isEnemyWardedTarget: boolean;
}): number {
  const { move, boardAfter, options, movingColor, rootEvalCp, isEnemyWardedTarget } = params;
  const elo = options.profile.elo;
  const awareness =
    elo >= 2000
      ? 1.0
      : elo >= 1800
        ? 0.95
        : elo >= 1500
          ? 0.86
          : elo >= 1200
            ? 0.68
            : elo >= 800
              ? 0.38
              : 0.15;

  let bonus = 0;
  const pieceVal = PIECE_ORDER_VALUE[move.piece];
  const hasExtraLife = Boolean(
    options.wards?.some((w) => w.square === move.from && w.color === movingColor)
  );

  // Delivering check strips Extra Life from the checking piece (penalize throwing it away on non-mating checks)
  if (hasExtraLife && boardAfter && !isEnemyWardedTarget && boardAfter.inCheck() && !boardAfter.isCheckmate()) {
    const movedWard: WardShield[] = [{ square: move.to, color: movingColor }];
    if (stripExtraLifeOnCheck(boardAfter, movedWard, movingColor).stripped.length > 0) {
      bonus -= Math.round(Math.min(pieceVal * 0.28, 200));
    }
  }

  // 0. Per-Boss recognizable AI strategy personality bias
  if (isBossId(options.profile.id)) {
    const revealedOnTarget = options.revealedTraps?.find(
      (t) => !t.triggered && t.square === move.to
    );
    const isMysteryTarget = Boolean(options.mysterySquares?.includes(move.to));
    bonus += computeBossAiMoveBias({
      bossId: options.profile.id,
      move,
      boardBefore: params.boardBefore,
      boardAfter,
      movingColor,
      plyCount: options.historySan.length,
      isMysterySquare: isMysteryTarget,
      revealedTileId: revealedOnTarget?.cardId,
    });
  }

  // 1. Active Poison tactical awareness
  const friendlyPoison = options.poisonedPieces?.find(
    (p) => p.square === move.from && p.color === movingColor
  );
  if (friendlyPoison && !isEnemyWardedTarget) {
    if (move.captured) {
      // Trading off a doomed poisoned piece before it perishes for free is huge!
      const urgency = friendlyPoison.turnsRemaining <= 1 ? 0.62 : friendlyPoison.turnsRemaining === 2 ? 0.34 : 0.14;
      bonus += Math.round(pieceVal * urgency);
    }
  }

  const enemyPoisonOnTarget = options.poisonedPieces?.find(
    (p) => p.square === move.to && p.color !== movingColor
  );
  if (enemyPoisonOnTarget && enemyPoisonOnTarget.turnsRemaining <= 1 && !isEnemyWardedTarget) {
    // Enemy piece is about to die to Poison next turn anyway — slight discount so we don't over-commit
    bonus -= Math.round(PIECE_ORDER_VALUE[move.captured ?? 'p'] * 0.25);
  }

  // If the capture bounced off an enemy Extra Life, no tile is triggered on move.to
  if (isEnemyWardedTarget) {
    return Math.round(bonus * awareness);
  }

  // Kings are immune to all Tile Effects
  if (move.piece === 'k') {
    return Math.round(bonus * awareness);
  }

  const isBonusTurn = Boolean(options.isBonusTurn);

  // 2. REVEALED Tile evaluation (100% public info on Revealed boards)
  if (options.revealedTraps && options.revealedTraps.length > 0) {
    const tile = options.revealedTraps.find((t) => !t.triggered && t.square === move.to);
    if (tile) {
      let tileScore = scoreSingleTileEffect(tile.cardId, move.piece, hasExtraLife, isBonusTurn);

      // Poisoned piece stepping onto revealed Extra Life cures the poison!
      if (friendlyPoison && tile.cardId === 'aegis_ward') {
        tileScore += Math.round(pieceVal * 0.55);
      }

      // Revealed Tempo Surge real 2-move combo lookahead at 1500+ ELO!
      if (tile.cardId === 'tempo_surge' && !isBonusTurn && boardAfter && elo >= 1500) {
        const followup = evaluateTempoSurgeFollowup(boardAfter, movingColor, options.wards);
        tileScore += Math.round(followup * 0.7);
      }

      // Revealed Chosen One ray alignment bonus
      if (tile.cardId === 'chosen_one' && move.piece !== 'q' && boardAfter && elo >= 1200) {
        const rayPotential = evaluateChosenOneRayPotential(boardAfter, move.to, movingColor);
        tileScore += Math.round(rayPotential * 0.45);
      }

      bonus += tileScore;
      return Math.round(bonus * awareness);
    }
  }

  // 3. HIDDEN MYSTERY Tile Risk-vs-Reward & Combo-Hunting (NEVER peeks at cardId!)
  if (options.mysterySquares && options.mysterySquares.includes(move.to)) {
    const deck =
      options.enabledCardIds && options.enabledCardIds.length > 0
        ? options.enabledCardIds
        : ALL_TILE_EFFECT_IDS;

    // Smart card-counting at 1500+ ELO: slightly down-weight effects already triggered twice
    const triggeredCounts = new Map<TileEffectId, number>();
    if (elo >= 1500 && options.triggeredCardIds) {
      for (const tid of options.triggeredCardIds) {
        triggeredCounts.set(tid, (triggeredCounts.get(tid) ?? 0) + 1);
      }
    }

    // Dynamic game-state risk psychology:
    // - Behind in material -> higher combo-hunting gamble appetite, lower hazard fear
    // - Comfortably ahead -> disciplined bots avoid throwing away winning games to mystery pits
    const isBehind = rootEvalCp <= -160;
    const isWinning = rootEvalCp >= 240;
    const hazardWeight =
      elo < 1200
        ? 0.72
        : isWinning
          ? 1.32
          : isBehind
            ? 0.74
            : 1.05;
    const boonWeight = isBehind ? 1.28 : isWinning ? 0.85 : 1.05;
    const comboWeight = isBehind ? 1.65 : isWinning ? 0.65 : 1.1;

    let totalWeight = 0;
    let weightedSum = 0;

    for (const effectId of deck) {
      const seen = triggeredCounts.get(effectId) ?? 0;
      const w = seen >= 2 ? 0.35 : seen === 1 ? 0.75 : 1.0;
      totalWeight += w;

      let effScore = scoreSingleTileEffect(effectId, move.piece, hasExtraLife, isBonusTurn);
      if (friendlyPoison && effectId === 'aegis_ward') {
        effScore += Math.round(pieceVal * 0.5);
      }
      if (effScore < 0) {
        effScore *= hazardWeight;
      } else {
        effScore *= boonWeight;
      }
      weightedSum += effScore * w;
    }

    let mysteryEv = totalWeight > 0 ? weightedSum / totalWeight : 0;

    // Extra discipline: don't blindly park an unshielded Queen/Rook on a mystery tile when not behind
    if (!hasExtraLife && !friendlyPoison && (move.piece === 'q' || move.piece === 'r') && elo >= 1200) {
      const hasLethalHazard = deck.some(
        (id) => id === 'false_floor' || id === 'shatter_hex' || id === 'poison_curse'
      );
      if (hasLethalHazard && !isBehind) {
        mysteryEv -= move.piece === 'q' ? 115 : 45;
      }
    }

    // Combo-Hunting ("hoping the mystery tile is Tempo Surge, Chosen One, or Ascension!"):
    if (boardAfter && elo >= 800) {
      const pDeck = Math.max(1, deck.length);

      // Hoping for Tempo Surge double-turn attack/mate
      if (!isBonusTurn && deck.includes('tempo_surge')) {
        const surgeFollowup = evaluateTempoSurgeFollowup(boardAfter, movingColor, options.wards);
        if (surgeFollowup >= 150) {
          const pSurge = 1 / pDeck;
          mysteryEv += surgeFollowup * pSurge * 1.45 * comboWeight;
        }
      }

      // Hoping for Chosen One Queen-ray aimed directly at enemy King/Queen/Rook
      if (move.piece !== 'q' && deck.includes('chosen_one')) {
        const rayPotential = evaluateChosenOneRayPotential(boardAfter, move.to, movingColor);
        if (rayPotential >= 120) {
          const pChosen = 1 / pDeck;
          mysteryEv += rayPotential * pChosen * 1.35 * comboWeight;
        }
      }

      // Hoping for Ascension on an advanced Pawn or Knight/Bishop
      if (
        (move.piece === 'p' || move.piece === 'n' || move.piece === 'b') &&
        deck.includes('pawn_ascension')
      ) {
        const pAsc = 1 / pDeck;
        mysteryEv += (move.piece === 'p' ? 210 : 120) * pAsc * 0.9 * comboWeight;
      }
    }

    // A poisoned piece with 1 turn left has nothing to lose on a mystery tile!
    if (friendlyPoison && friendlyPoison.turnsRemaining <= 1) {
      mysteryEv = Math.max(mysteryEv, 45);
    }

    bonus += mysteryEv;
  }

  return Math.round(bonus * awareness);
}

/**
 * Selects a calibrated move using abort-safe iterative deepening with Transposition Table,
 * killer-move ordering, check extensions, Extra Life bounce simulation, and tile combo-hunting.
 */
export function computeBotMove(options: BotChoiceOptions): Promise<ChaosLegalMove | null> {
  return new Promise((resolve) => {
    const startMs = performance.now();
    setTimeout(() => {
      const chess = new Chess(options.fen);
      const turn = chess.turn();
      const oppColor: Color = turn === 'w' ? 'b' : 'w';
      const rootEvalCp = evaluatePosition(chess);

      const effectiveStasis: StasisLock | null =
        options.stasisLock ??
        (options.lockedSquare
          ? { square: options.lockedSquare, color: turn, expiresAfterPly: 9999 }
          : null);

      const legalMoves = getChaosLegalMoves(chess, {
        stasisLock: effectiveStasis,
        lineBarrier: options.lineBarrier ?? null,
        shadowCloak: options.shadowCloak ?? null,
        chosenOne: options.chosenOne ?? null,
        wards: options.wards,
      });

      if (legalMoves.length === 0) {
        resolve(null);
        return;
      }

      // 1. Opening book lookup (skip book moves that walk into bad revealed/mystery hazards at 1200+ ELO)
      if (options.historySan.length < options.profile.bookMaxPly) {
        const key = options.historySan.join(' ');
        const bookCandidates = OPENING_BOOK[key];
        if (bookCandidates && bookCandidates.length > 0) {
          const stdVerbose = chess.moves({ verbose: true });
          const validBookMoves: ChaosLegalMove[] = [];
          for (const std of stdVerbose) {
            if (!bookCandidates.includes(std.san)) continue;
            const matched = legalMoves.find(
              (m) =>
                !m.isChosenOneMove &&
                m.from === std.from &&
                m.to === std.to &&
                (m.promotion || '') === (std.promotion || '')
            );
            if (!matched) continue;
            const isWardedTarget = Boolean(
              options.wards?.some((w) => w.square === matched.to && w.color !== turn)
            );
            const tileDelta = computeChaosMoveBonus({
              move: matched,
              boardBefore: chess,
              boardAfter: null,
              options,
              movingColor: turn,
              rootEvalCp,
              isEnemyWardedTarget: isWardedTarget,
            });
            if (options.profile.elo >= 1200 && tileDelta < -55) continue;
            validBookMoves.push(matched);
          }

          if (validBookMoves.length > 0) {
            const pick = validBookMoves[Math.floor(Math.random() * validBookMoves.length)];
            const elapsed = performance.now() - startMs;
            setTimeout(() => resolve(pick), Math.max(0, 440 - elapsed));
            return;
          }
        }
      }

      // 2. Immediate checkmate in 1 (including Chosen One Queen-ray mates & Chaos ward-sealed mates!)
      const mateInOne = legalMoves.find((m) => {
        const targetWarded = Boolean(
          options.wards?.some((w) => w.square === m.to && w.color !== turn)
        );
        if (targetWarded) return false;

        // Don't think a False Floor sacrifice mates if the piece vanishes before mating
        const revealedFalseFloor =
          m.piece !== 'k' &&
          !options.wards?.some((w) => w.square === m.from && w.color === turn) &&
          Boolean(
            options.revealedTraps?.some(
              (t) => !t.triggered && t.square === m.to && t.cardId === 'false_floor'
            )
          );
        if (revealedFalseFloor) return false;

        const clone = new Chess(options.fen);
        if (m.isChosenOneMove) {
          const applied = executeChosenOneMove(clone, m.from, m.to, m.promotion);
          if (!applied) return false;
        } else {
          try {
            clone.move({ from: m.from, to: m.to, promotion: m.promotion });
          } catch {
            return false;
          }
        }
        const movedWards = (options.wards ?? [])
          .filter((w) => w.square !== m.to)
          .map((w) => (w.square === m.from ? { ...w, square: m.to } : w));
        const { remaining: nextWards } = stripExtraLifeOnCheck(clone, movedWards, turn);
        return isChaosCheckmate(clone, { wards: nextWards });
      });

      if (mateInOne && (options.profile.elo >= 800 || Math.random() > 0.25)) {
        const elapsed = performance.now() - startMs;
        setTimeout(() => resolve(mateInOne), Math.max(0, 440 - elapsed));
        return;
      }

      // 3. Abort-safe Iterative Deepening with shared Transposition Table & Killer Moves
      const deadline = performance.now() + options.profile.timeBudgetMs;
      let ordered = [...legalMoves].sort(
        (a, b) => scoreChaosMoveOrdering(b) - scoreChaosMoveOrdering(a)
      );
      let latestScores = new Map<string, number>();
      const sharedTt = new Map<string, TTEntry>();

      const maxDepth = Math.max(1, options.profile.depth);
      const guaranteedDepth = Math.min(2, maxDepth);
      const rootExtensions = options.profile.elo >= 1500 ? 2 : options.profile.elo >= 1200 ? 1 : 0;

      const moveKey = (m: ChaosLegalMove) =>
        `${m.from}${m.to}${m.promotion || ''}${m.isChosenOneMove ? '*' : ''}`;

      // Precompute Chaos bonus once per root move so iterative deepening doesn't recompute it at every depth
      const rootChaosBonuses = new Map<string, number>();
      const rootWardedTargets = new Set<string>();

      for (const move of ordered) {
        const mk = moveKey(move);
        const targetPiece = chess.get(move.to);
        const isWardedTarget = Boolean(
          targetPiece &&
            options.wards?.some((w) => w.square === move.to && w.color === targetPiece.color)
        );
        if (isWardedTarget) {
          rootWardedTargets.add(mk);
        }

        let afterBoard: Chess | null = null;
        if (!isWardedTarget) {
          const clone = new Chess(options.fen);
          if (move.isChosenOneMove) {
            const ok = executeChosenOneMove(clone, move.from, move.to, move.promotion);
            if (ok) afterBoard = clone;
          } else {
            try {
              clone.move({ from: move.from, to: move.to, promotion: move.promotion });
              afterBoard = clone;
            } catch {
              afterBoard = null;
            }
          }
        }

        const chaosBonus = computeChaosMoveBonus({
          move,
          boardBefore: chess,
          boardAfter: afterBoard,
          options,
          movingColor: turn,
          rootEvalCp,
          isEnemyWardedTarget: isWardedTarget,
        });
        rootChaosBonuses.set(mk, chaosBonus);
      }

      for (let d = 1; d <= maxDepth; d++) {
        if (d > guaranteedDepth && performance.now() > deadline) break;

        const ctx: SearchContext = {
          deadline,
          allowAbort: d > guaranteedDepth,
          aborted: false,
          nodes: 0,
          tt: sharedTt,
          killers: [],
        };

        const currentScores = new Map<string, number>();
        let alpha = -Infinity;

        for (const move of ordered) {
          const mk = moveKey(move);
          const tileBonus = rootChaosBonuses.get(mk) ?? 0;
          const isWardedTarget = rootWardedTargets.has(mk);
          const useTightAlpha = options.profile.noiseCp <= 5;
          let score = -MATE_SCORE;

          if (isWardedTarget) {
            // Accurate Extra Life bounce simulation: pieces stay put, shield breaks, turn flips
            const bounceBoard = new Chess(flipFenTurn(options.fen, oppColor));
            const targetVal = PIECE_ORDER_VALUE[chess.get(move.to)?.type ?? 'p'];
            const shieldBreakBonus = Math.min(125, Math.round(targetVal * 0.14) + 32);
            const effectiveBonus = tileBonus + shieldBreakBonus;
            score =
              -negamax(
                bounceBoard,
                Math.max(0, d - 1),
                1,
                -Infinity,
                useTightAlpha ? -(alpha - effectiveBonus) : Infinity,
                options.profile.quiescence,
                rootExtensions,
                ctx
              ) + effectiveBonus;
          } else if (move.isChosenOneMove) {
            const clone = new Chess(options.fen);
            const applied = executeChosenOneMove(clone, move.from, move.to, move.promotion);
            if (!applied) continue;
            score =
              -negamax(
                clone,
                d - 1,
                1,
                -Infinity,
                useTightAlpha ? -(alpha - tileBonus) : Infinity,
                options.profile.quiescence,
                rootExtensions,
                ctx
              ) + tileBonus;
          } else {
            chess.move({ from: move.from, to: move.to, promotion: move.promotion });
            score =
              -negamax(
                chess,
                d - 1,
                1,
                -Infinity,
                useTightAlpha ? -(alpha - tileBonus) : Infinity,
                options.profile.quiescence,
                rootExtensions,
                ctx
              ) + tileBonus;
            chess.undo();
          }

          if (ctx.aborted) break;

          currentScores.set(mk, score);
          if (score > alpha) {
            alpha = score;
          }
        }

        // CRITICAL: Only commit scores when the ENTIRE depth finished cleanly without abort
        if (!ctx.aborted) {
          latestScores = currentScores;
          ordered = [...ordered].sort(
            (a, b) =>
              (latestScores.get(moveKey(b)) ?? -Infinity) -
              (latestScores.get(moveKey(a)) ?? -Infinity)
          );
          if (Math.abs(latestScores.get(moveKey(ordered[0])) ?? 0) > MATE_SCORE - 500) {
            break;
          }
        } else {
          break;
        }
      }

      const scoredMoves = ordered.map((move) => {
        const trueScore = latestScores.get(moveKey(move)) ?? -MATE_SCORE;
        const noise = gaussianNoise(options.profile.noiseCp);
        return {
          move,
          trueScore,
          noisyScore: trueScore + noise,
        };
      });

      const bestTrueScore = scoredMoves[0]?.trueScore ?? 0;

      // Strict centipawn drop ceiling prevents hanging pieces/queens at club ELO+
      const maxAllowedDrop =
        options.profile.elo >= 2000
          ? 8
          : options.profile.elo >= 1800
            ? 20
            : options.profile.elo >= 1500
              ? 45
              : options.profile.elo >= 1200
                ? 85
                : options.profile.elo >= 800
                  ? 200
                  : 430;

      const saneCandidates = scoredMoves.filter(
        (c) => bestTrueScore - c.trueScore <= maxAllowedDrop && c.trueScore > -MATE_SCORE + 2000
      );
      const pool = saneCandidates.length > 0 ? saneCandidates : [scoredMoves[0]];
      pool.sort((a, b) => b.noisyScore - a.noisyScore);

      let chosen = pool[0].move;

      // Bounded realistic human inaccuracy on lower ratings (never walks into mate)
      if (
        options.profile.blunderRate > 0 &&
        scoredMoves.length > 2 &&
        Math.random() < options.profile.blunderRate
      ) {
        const blunderCap = options.profile.elo >= 1200 ? 145 : 330;
        const realisticMistakes = scoredMoves.slice(1, 5).filter(
          (c) => bestTrueScore - c.trueScore <= blunderCap && c.trueScore > -MATE_SCORE + 2000
        );
        if (realisticMistakes.length > 0) {
          chosen = realisticMistakes[Math.floor(Math.random() * realisticMistakes.length)].move;
        }
      }

      const elapsed = performance.now() - startMs;
      setTimeout(() => resolve(chosen), Math.max(0, 440 - elapsed));
    }, 20);
  });
}

/**
 * Returns material counts and advantage for HUD display.
 */
export function getMaterialSummary(chess: Chess): {
  capturedByWhite: PieceSymbol[];
  capturedByBlack: PieceSymbol[];
  whiteAdvantage: number;
} {
  const startCounts: Record<PieceSymbol, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
  const currentW: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };
  const currentB: Record<PieceSymbol, number> = { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 };

  for (const row of chess.board()) {
    for (const cell of row) {
      if (!cell) continue;
      if (cell.color === 'w') currentW[cell.type]++;
      else currentB[cell.type]++;
    }
  }

  const order: PieceSymbol[] = ['q', 'r', 'b', 'n', 'p'];
  const vals: Record<PieceSymbol, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
  const capturedByWhite: PieceSymbol[] = [];
  const capturedByBlack: PieceSymbol[] = [];
  let wMat = 0;
  let bMat = 0;

  for (const p of order) {
    wMat += currentW[p] * vals[p];
    bMat += currentB[p] * vals[p];
    for (let i = 0; i < Math.max(0, startCounts[p] - currentB[p]); i++) {
      capturedByWhite.push(p);
    }
    for (let i = 0; i < Math.max(0, startCounts[p] - currentW[p]); i++) {
      capturedByBlack.push(p);
    }
  }

  return {
    capturedByWhite,
    capturedByBlack,
    whiteAdvantage: wMat - bMat,
  };
}

export const ALL_OPPONENTS: BotProfile[] = [...BOT_PROFILES, ...BOSS_PROFILES];

export function getBotById(id: string): BotProfile {
  return ALL_OPPONENTS.find((b) => b.id === id) ?? BOT_PROFILES[2];
}
