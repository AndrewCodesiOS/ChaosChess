import { Chess, type Move, type PieceSymbol, type Square } from 'chess.js';
import type {
  BoardTile,
  BotProfile,
  ChaosLegalMove,
  ChosenOneBuff,
  LineBarrier,
  ShadowCloak,
  StasisLock,
  WardShield,
} from '../types/chess';
import { executeChosenOneMove, getChaosLegalMoves, TILE_EFFECTS } from './traps';

export const BOT_PROFILES: BotProfile[] = [
  {
    id: 'novice-400',
    name: 'The Initiate',
    elo: 400,
    tier: 'Apprentice',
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
    tier: 'Traveler',
    description: 'Develops smoothly across the board and spots immediate captures and mates.',
    depth: 2,
    timeBudgetMs: 300,
    quiescence: true,
    noiseCp: 85,
    blunderRate: 0.1,
    bookMaxPly: 4,
  },
  {
    id: 'club-1200',
    name: 'The Sentinel',
    elo: 1200,
    tier: 'Warden',
    description: 'Protects its king early, defends pieces carefully, and punishes loose tactics.',
    depth: 3,
    timeBudgetMs: 520,
    quiescence: true,
    noiseCp: 24,
    blunderRate: 0.02,
    bookMaxPly: 8,
  },
  {
    id: 'candidate-1500',
    name: 'The Oracle',
    elo: 1500,
    tier: 'Strategist',
    description: 'Calculates sharp forcing lines, forks, and pins with disciplined structure.',
    depth: 3,
    timeBudgetMs: 750,
    quiescence: true,
    noiseCp: 10,
    blunderRate: 0,
    bookMaxPly: 10,
  },
  {
    id: 'expert-1800',
    name: 'The Architect',
    elo: 1800,
    tier: 'Grand Warden',
    description: 'Commands deep theory, fortress-tight king safety, and relentless endgames.',
    depth: 4,
    timeBudgetMs: 1050,
    quiescence: true,
    noiseCp: 4,
    blunderRate: 0,
    bookMaxPly: 12,
  },
  {
    id: 'master-2100',
    name: 'Game Master',
    elo: 2100,
    tier: 'The Floating Hand',
    description:
      'The sovereign white-gloved hand behind Chaos Chess’s mystery tiles. Calculates deeply with zero mercy.',
    depth: 4,
    timeBudgetMs: 1450,
    quiescence: true,
    noiseCp: 0,
    blunderRate: 0,
    bookMaxPly: 14,
  },
];

const MATE_SCORE = 100000;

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

// ECO opening book including replies to offbeat flank openings (like 1. g4, 1. b4)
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
  'e4 e5 Nf3 Nc6 Bc4': ['Bc5', 'Nf6'],
  'e4 e5 Nf3 Nc6 Bc4 Bc5': ['c3', 'O-O', 'd3'],
  'e4 e5 Nf3 Nc6 Bc4 Nf6': ['d3', 'Ng5', 'Nc3'],
  'e4 e5 Nf3 Nc6 d4': ['exd4'],
  'e4 e5 Nf3 Nc6 d4 exd4': ['Nxd4'],
  'e4 c5': ['Nf3', 'Nc3', 'c3'],
  'e4 c5 Nf3': ['d6', 'Nc6', 'e6'],
  'e4 c5 Nf3 d6': ['d4', 'Bb5+'],
  'e4 c5 Nf3 d6 d4': ['cxd4'],
  'e4 c5 Nf3 d6 d4 cxd4': ['Nxd4'],
  'e4 c5 Nf3 d6 d4 cxd4 Nxd4': ['Nf6'],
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
  'd4 d5 c4 c6': ['Nf3', 'Nc3'],
  'd4 d5 Bf4': ['Nf6', 'c5', 'e6'],
  'd4 Nf6': ['c4', 'Nf3', 'Bf4'],
  'd4 Nf6 c4': ['e6', 'g6', 'c5'],
  'd4 Nf6 c4 g6': ['Nc3', 'Nf3'],
  'd4 Nf6 c4 g6 Nc3': ['Bg7', 'd5'],
  'd4 Nf6 c4 e6': ['Nc3', 'Nf3'],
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

/**
 * PeSTO tapered static board evaluation from the side-to-move perspective.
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
        if (cell.type === 'k') {
          wKingR = r;
          wKingC = c;
        }
      } else {
        mgBlack += MG_VALUE[cell.type] + MG_PST[cell.type][sqBlack];
        egBlack += EG_VALUE[cell.type] + EG_PST[cell.type][sqBlack];
        if (cell.type === 'b') blackBishops++;
        if (cell.type === 'k') {
          bKingR = r;
          bKingC = c;
        }
      }
    }
  }

  if (whiteBishops >= 2) {
    mgWhite += 30;
    egWhite += 45;
  }
  if (blackBishops >= 2) {
    mgBlack += 30;
    egBlack += 45;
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
    mgWhite -= 55;
    if (wKingR < 7) mgWhite -= 65 * (7 - wKingR);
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
    mgBlack -= 55;
    if (bKingR > 0) mgBlack -= 65 * bKingR;
  }

  const mgPhase = Math.min(24, phase);
  const egPhase = 24 - mgPhase;
  const mgScore = mgWhite - mgBlack;
  const egScore = egWhite - egBlack;
  const whitePerspective = Math.round((mgScore * mgPhase + egScore * egPhase) / 24);

  return chess.turn() === 'w' ? whitePerspective : -whitePerspective;
}

function scoreMoveOrdering(move: Move): number {
  let score = 0;
  if (move.captured) {
    score += 10 * PIECE_ORDER_VALUE[move.captured] - PIECE_ORDER_VALUE[move.piece];
  }
  if (move.promotion) {
    score += PIECE_ORDER_VALUE[move.promotion];
  }
  if (move.san === 'O-O' || move.san === 'O-O-O') {
    score += 90;
  }
  if (move.san.includes('+')) {
    score += 55;
  }
  return score;
}

function orderMoves(moves: Move[]): Move[] {
  return moves.sort((a, b) => scoreMoveOrdering(b) - scoreMoveOrdering(a));
}

interface SearchBudget {
  deadline: number;
  allowAbort: boolean;
  aborted: boolean;
  nodes: number;
}

function checkAbort(budget: SearchBudget): boolean {
  budget.nodes++;
  if (budget.aborted) return true;
  if (budget.allowAbort && (budget.nodes & 127) === 0 && performance.now() > budget.deadline) {
    budget.aborted = true;
    return true;
  }
  return false;
}

function quiescence(
  chess: Chess,
  alpha: number,
  beta: number,
  qDepth: number,
  budget: SearchBudget
): number {
  if (checkAbort(budget)) return 0;
  if (chess.isCheckmate()) return -MATE_SCORE;
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) return 0;

  const inCheck = chess.inCheck();

  // Cannot stand pat while in check — must search legal evasions/captures!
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
      const score = -quiescence(chess, -beta, -alpha, qDepth - 1, budget);
      chess.undo();
      if (budget.aborted) return 0;

      if (score >= beta) return beta;
      if (score > alpha) alpha = score;
    }

    return alpha;
  }

  // In check inside quiescence: resolve check cleanly (prevents blind queen-check hallucinations)
  if (qDepth <= 0) return evaluatePosition(chess);
  const evasions = orderMoves(chess.moves({ verbose: true }));
  let best = -Infinity;
  for (const move of evasions) {
    chess.move(move);
    const score = -quiescence(chess, -beta, -alpha, qDepth - 1, budget);
    chess.undo();
    if (budget.aborted) return 0;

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
  budget: SearchBudget
): number {
  if (checkAbort(budget)) return 0;
  if (chess.isCheckmate()) return -MATE_SCORE + plyFromRoot * 10;
  if (chess.isDraw() || chess.isStalemate() || chess.isInsufficientMaterial()) return 0;

  if (depth <= 0) {
    return useQuiescence
      ? quiescence(chess, alpha, beta, 5, budget)
      : evaluatePosition(chess);
  }

  const moves = orderMoves(chess.moves({ verbose: true }));
  let best = -Infinity;

  for (const move of moves) {
    chess.move(move);
    const score = -negamax(
      chess,
      depth - 1,
      plyFromRoot + 1,
      -beta,
      -alpha,
      useQuiescence,
      budget
    );
    chess.undo();
    if (budget.aborted) return 0;

    if (score > best) best = score;
    if (score > alpha) alpha = score;
    if (alpha >= beta) break;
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
 * complete depth-2 + quiescence (upgrading to depth-3 within budget) so hanging pieces
 * and forced mates are accurately reflected in the Evaluation Bar.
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

      const deadline = performance.now() + 180;
      let bestScore = evaluatePosition(chess);

      for (let d = 1; d <= 3; d++) {
        // Depth 1 and 2 always complete without abort so tactical captures are always resolved
        const budget: SearchBudget = {
          deadline,
          allowAbort: d >= 3,
          aborted: false,
          nodes: 0,
        };
        const score = negamax(chess, d, 0, -Infinity, Infinity, true, budget);
        if (!budget.aborted) {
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
  wards?: WardShield[];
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
 * Computes an ELO-scaled centipawn bonus/penalty for stepping onto a REVEALED tile.
 * Hidden mystery tiles are never passed here, so bots never cheat on hidden boards.
 */
function revealedTileBonus(
  move: ChaosLegalMove,
  revealedTraps: BoardTile[] | undefined,
  wards: WardShield[] | undefined,
  elo: number,
  movingColor: 'w' | 'b'
): number {
  if (!revealedTraps || revealedTraps.length === 0) return 0;
  // Kings are immune to all Tile Effects
  if (move.piece === 'k') return 0;

  const tile = revealedTraps.find((t) => !t.triggered && t.square === move.to);
  if (!tile) return 0;

  const def = TILE_EFFECTS[tile.cardId];
  if (!def) return 0;

  const awareness =
    elo >= 1800 ? 1.0 : elo >= 1500 ? 0.88 : elo >= 1200 ? 0.68 : elo >= 800 ? 0.35 : 0.1;
  const pieceVal = PIECE_ORDER_VALUE[move.piece];
  const hasExtraLife = Boolean(
    wards?.some((w) => w.square === move.from && w.color === movingColor)
  );

  let raw = 0;
  if (def.kind === 'hazard') {
    if (hasExtraLife) {
      // Extra Life absorbs the hazard—small penalty for spending the shield
      raw = -55;
    } else {
      switch (tile.cardId) {
        case 'false_floor':
          raw = -Math.round(pieceVal * 1.05);
          break;
        case 'shatter_hex':
          raw = move.piece === 'p' ? -30 : -Math.round(pieceVal * 0.48);
          break;
        case 'stasis_snare':
          raw = -95;
          break;
        case 'phantom_warp':
          raw = -80;
          break;
        case 'poison_curse':
          raw = -Math.round(pieceVal * 0.72);
          break;
        default:
          raw = -80;
      }
    }
  } else {
    switch (tile.cardId) {
      case 'tempo_surge':
        raw = 185;
        break;
      case 'chosen_one':
        raw = move.piece === 'q' ? 95 : 155;
        break;
      case 'pawn_ascension':
        raw =
          move.piece === 'p'
            ? 200
            : move.piece === 'n' || move.piece === 'b'
              ? 150
              : 85;
        break;
      case 'aegis_ward':
        raw = hasExtraLife ? 15 : Math.min(180, Math.round(pieceVal * 0.28) + 60);
        break;
      case 'line_barrier':
        raw = 120;
        break;
      case 'shadow_cloak':
        raw = Math.min(130, Math.round(pieceVal * 0.2) + 55);
        break;
      case 'reinforce':
        raw = 100;
        break;
      default:
        raw = 85;
    }
  }

  return Math.round(raw * awareness);
}

/**
 * Selects a calibrated move using abort-safe iterative deepening.
 * Fully supports Chaos Chess rules (Chosen One Queen-rays, Line Barrier, Shadow Cloak, Stasis)
 * and evaluates revealed tiles accurately without cheating on hidden mystery tiles.
 */
export function computeBotMove(options: BotChoiceOptions): Promise<ChaosLegalMove | null> {
  return new Promise((resolve) => {
    const startMs = performance.now();
    setTimeout(() => {
      const chess = new Chess(options.fen);
      const turn = chess.turn();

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
      });

      if (legalMoves.length === 0) {
        resolve(null);
        return;
      }

      // 1. Opening book lookup (skip book moves that walk into a revealed Hazard at 1200+ ELO)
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
            const tileDelta = revealedTileBonus(
              matched,
              options.revealedTraps,
              options.wards,
              options.profile.elo,
              turn
            );
            if (options.profile.elo >= 1200 && tileDelta < -60) continue;
            validBookMoves.push(matched);
          }

          if (validBookMoves.length > 0) {
            const pick = validBookMoves[Math.floor(Math.random() * validBookMoves.length)];
            const elapsed = performance.now() - startMs;
            setTimeout(() => resolve(pick), Math.max(0, 480 - elapsed));
            return;
          }
        }
      }

      // 2. Immediate checkmate in 1 (including Chosen One Queen-ray mates!)
      const mateInOne = legalMoves.find((m) => {
        if (m.isChosenOneMove) {
          const clone = new Chess(options.fen);
          const applied = executeChosenOneMove(clone, m.from, m.to, m.promotion);
          return Boolean(applied && clone.isCheckmate());
        }
        try {
          chess.move({ from: m.from, to: m.to, promotion: m.promotion });
          const isMate = chess.isCheckmate();
          chess.undo();
          return isMate;
        } catch {
          return false;
        }
      });
      if (mateInOne && (options.profile.elo >= 800 || Math.random() > 0.3)) {
        const elapsed = performance.now() - startMs;
        setTimeout(() => resolve(mateInOne), Math.max(0, 480 - elapsed));
        return;
      }

      // 3. Abort-safe Iterative Deepening
      const deadline = performance.now() + options.profile.timeBudgetMs;
      let ordered = [...legalMoves].sort(
        (a, b) => scoreChaosMoveOrdering(b) - scoreChaosMoveOrdering(a)
      );
      let latestScores = new Map<string, number>();

      const maxDepth = Math.max(1, options.profile.depth);
      const guaranteedDepth = Math.min(2, maxDepth);

      const moveKey = (m: ChaosLegalMove) =>
        `${m.from}${m.to}${m.promotion || ''}${m.isChosenOneMove ? '*' : ''}`;

      for (let d = 1; d <= maxDepth; d++) {
        if (d > guaranteedDepth && performance.now() > deadline) break;

        const budget: SearchBudget = {
          deadline,
          allowAbort: d > guaranteedDepth,
          aborted: false,
          nodes: 0,
        };

        const currentScores = new Map<string, number>();
        let alpha = -Infinity;

        for (const move of ordered) {
          const tileBonus = revealedTileBonus(
            move,
            options.revealedTraps,
            options.wards,
            options.profile.elo,
            turn
          );
          const useTightAlpha = options.profile.noiseCp <= 5;
          let score = -MATE_SCORE;

          if (move.isChosenOneMove) {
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
                budget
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
                budget
              ) + tileBonus;
            chess.undo();
          }

          if (budget.aborted) break;

          currentScores.set(moveKey(move), score);
          if (score > alpha) {
            alpha = score;
          }
        }

        // CRITICAL: Only commit scores when the ENTIRE depth finished cleanly without abort
        if (!budget.aborted) {
          latestScores = currentScores;
          ordered = [...ordered].sort(
            (a, b) =>
              (latestScores.get(moveKey(b)) ?? -Infinity) -
              (latestScores.get(moveKey(a)) ?? -Infinity)
          );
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
        options.profile.elo >= 1800
          ? 20
          : options.profile.elo >= 1500
            ? 45
            : options.profile.elo >= 1200
              ? 85
              : options.profile.elo >= 800
                ? 210
                : 440;

      const saneCandidates = scoredMoves.filter(
        (c) => bestTrueScore - c.trueScore <= maxAllowedDrop && c.trueScore > -MATE_SCORE + 2000
      );
      const pool = saneCandidates.length > 0 ? saneCandidates : [scoredMoves[0]];
      pool.sort((a, b) => b.noisyScore - a.noisyScore);

      let chosen = pool[0].move;

      // Bounded realistic human inaccuracy on lower ratings (never hangs a full Queen or walks into mate)
      if (
        options.profile.blunderRate > 0 &&
        scoredMoves.length > 2 &&
        Math.random() < options.profile.blunderRate
      ) {
        const blunderCap = options.profile.elo >= 1200 ? 150 : 340;
        const realisticMistakes = scoredMoves.slice(1, 5).filter(
          (c) => bestTrueScore - c.trueScore <= blunderCap && c.trueScore > -MATE_SCORE + 2000
        );
        if (realisticMistakes.length > 0) {
          chosen = realisticMistakes[Math.floor(Math.random() * realisticMistakes.length)].move;
        }
      }

      const elapsed = performance.now() - startMs;
      setTimeout(() => resolve(chosen), Math.max(0, 480 - elapsed));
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

export function getBotById(id: string): BotProfile {
  return BOT_PROFILES.find((b) => b.id === id) ?? BOT_PROFILES[2];
}
