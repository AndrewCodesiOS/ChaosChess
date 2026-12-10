import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  BoardTrap,
  BossAbilityDef,
  BossAbilityEvent,
  BossId,
  BossMatchState,
  BotProfile,
  ChaosLegalMove,
  LineBarrier,
  MatchConfig,
  PoisonCurse,
  ShadowCloak,
  StasisLock,
  TileEffectId,
  WardShield,
} from '../types/chess';
import {
  createSeededRng,
  generateMidMatchDrop,
  isSelfKingSafe,
  pickLineBarrierAxis,
} from './traps';

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;

const PIECE_RANK_VALUE: Record<PieceSymbol, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

export const BOSS_DEFS: Record<BossId, BossAbilityDef> = {
  'boss-illusionist': {
    id: 'boss-illusionist',
    title: 'Master of Mirage',
    accentHex: '#6366F1',
    passiveName: 'Smoke & Mirrors',
    passiveSummary:
      'Veils the piece it moves in Shadow Cloak every 4th turn amidst its hidden mirage board.',
    signatureName: 'Mirror Switch',
    signatureCondition: 'Activates when you capture one of its Knights, Bishops, Rooks, or Queen (2 charges).',
    signatureSummary:
      'Swaps a high-value boss piece with a lower-tier decoy across the board and cloaks it for 1 turn.',
    signatureMaxCharges: 2,
    aiStyleName: 'Trickster Tactician',
    aiStyleSummary:
      'Favors tricky Knight maneuvers, checks, forks, and daring mystery-tile gambits over quiet trades.',
    tilePreset: {
      deckLabel: 'Mirage Deck',
      cardCount: 8,
      enabledCardIds: [
        'shadow_cloak',
        'phantom_warp',
        'false_floor',
        'tempo_surge',
        'chosen_one',
        'aegis_ward',
        'stasis_snare',
      ],
      midMatchDrops: false,
    },
  },
  'boss-storywalker': {
    id: 'boss-storywalker',
    title: 'Keeper of Chapters',
    accentHex: '#D97706',
    passiveName: 'Living Chronicle',
    passiveSummary:
      'Inscribes 2 fresh hidden Fate Tiles (Tempo Surge, Chosen One, Reinforce, or Phantom Warp) onto the board every 6 full moves.',
    signatureName: 'Plot Twist',
    signatureCondition: 'Activates once when its Queen falls or it drops 3+ points behind after losing a piece.',
    signatureSummary:
      'Rewrites the chapter—returns its last fallen piece to a home square shielded with an Extra Life.',
    signatureMaxCharges: 1,
    aiStyleName: 'Three-Act Narrator',
    aiStyleSummary:
      'Develops cleanly in Act I, hunts tile combos and king attacks in Act II, and pushes passed pawns relentlessly in Act III.',
    tilePreset: {
      deckLabel: 'Chronicle Deck',
      cardCount: 6,
      enabledCardIds: [
        'tempo_surge',
        'chosen_one',
        'reinforce',
        'aegis_ward',
        'phantom_warp',
        'poison_curse',
        'pawn_ascension',
      ],
      midMatchDrops: false,
    },
  },
  'boss-shapeshifter': {
    id: 'boss-shapeshifter',
    title: 'The Living Clay',
    accentHex: '#10B981',
    passiveName: 'Chameleon Step',
    passiveSummary:
      'Whenever a non-King Shapeshifter piece captures a stronger enemy piece, it permanently morphs into that piece.',
    signatureName: 'Apex Morph',
    signatureCondition: 'Activates after escaping check or when trailing by 2+ material points (2 charges).',
    signatureSummary:
      'Evolves one of its pieces up one tier (Pawn → Knight/Bishop, Minor → Rook, Rook → Queen).',
    signatureMaxCharges: 2,
    aiStyleName: 'Predatory Absorber',
    aiStyleSummary:
      'Actively hunts upward captures where pawns or minor pieces absorb stronger enemy pieces into its army.',
    tilePreset: {
      deckLabel: 'Metamorphosis Deck',
      cardCount: 8,
      enabledCardIds: [
        'pawn_ascension',
        'shatter_hex',
        'chosen_one',
        'poison_curse',
        'aegis_ward',
        'reinforce',
        'false_floor',
      ],
      midMatchDrops: true,
    },
  },
  'boss-overseer': {
    id: 'boss-overseer',
    title: 'Warden of Order',
    accentHex: '#E11D48',
    passiveName: 'Iron Jurisdiction',
    passiveSummary:
      'Projects a Line Barrier along the file or rank of its moved piece on its 2nd turn and every 5th turn after.',
    signatureName: 'Lockdown Decree',
    signatureCondition: 'Activates when you invade its back 3 ranks or put its King in check (2 charges).',
    signatureSummary:
      'Freezes your invading piece in Stasis Snare for 1 turn and shields a key defender with Extra Life.',
    signatureMaxCharges: 2,
    aiStyleName: 'Fortress Authoritarian',
    aiStyleSummary:
      'Seizes open files with Rooks, fortifies its King early, suppresses enemy space, and avoids reckless tile gambles.',
    tilePreset: {
      deckLabel: 'Panopticon Deck',
      cardCount: 10,
      enabledCardIds: [
        'line_barrier',
        'stasis_snare',
        'aegis_ward',
        'false_floor',
        'shatter_hex',
        'poison_curse',
        'shadow_cloak',
        'tempo_surge',
      ],
      midMatchDrops: true,
    },
  },
};

export const BOSS_PROFILES: BotProfile[] = [
  {
    id: 'boss-illusionist',
    name: 'The Illusionist',
    elo: 1450,
    tier: 'Boss · Mirage',
    description:
      'Weaves cloaked decoys and sudden piece swaps to punish linear calculation.',
    depth: 4,
    timeBudgetMs: 820,
    quiescence: true,
    noiseCp: 12,
    blunderRate: 0,
    bookMaxPly: 8,
    isBoss: true,
    boss: BOSS_DEFS['boss-illusionist'],
  },
  {
    id: 'boss-storywalker',
    name: 'The Storywalker',
    elo: 1600,
    tier: 'Boss · Chronicle',
    description:
      'Plays in dramatic three-act arcs, weaving new fate tiles and rewriting fallen heroes back onto the board.',
    depth: 4,
    timeBudgetMs: 920,
    quiescence: true,
    noiseCp: 8,
    blunderRate: 0,
    bookMaxPly: 10,
    isBoss: true,
    boss: BOSS_DEFS['boss-storywalker'],
  },
  {
    id: 'boss-shapeshifter',
    name: 'The Shapeshifter',
    elo: 1750,
    tier: 'Boss · Living Clay',
    description:
      'Absorbs the form of every stronger piece it captures and evolves under pressure.',
    depth: 5,
    timeBudgetMs: 1050,
    quiescence: true,
    noiseCp: 6,
    blunderRate: 0,
    bookMaxPly: 10,
    isBoss: true,
    boss: BOSS_DEFS['boss-shapeshifter'],
  },
  {
    id: 'boss-overseer',
    name: 'The Overseer',
    elo: 1950,
    tier: 'Boss · Panopticon',
    description:
      'Seals entire lines across the board and locks down any piece daring to cross into its territory.',
    depth: 5,
    timeBudgetMs: 1250,
    quiescence: true,
    noiseCp: 2,
    blunderRate: 0,
    bookMaxPly: 12,
    isBoss: true,
    boss: BOSS_DEFS['boss-overseer'],
  },
];

export function isBossId(id: string): id is BossId {
  return id in BOSS_DEFS;
}

export function getBossDef(botId: string): BossAbilityDef | null {
  return isBossId(botId) ? BOSS_DEFS[botId] : null;
}

/**
 * Enforces Chaos-only hidden tile presets automatically for all Boss encounters.
 * Standard ladder bots and multiplayer matches pass through untouched.
 */
export function applyBossMatchConfig(cfg: MatchConfig): MatchConfig {
  if (cfg.mode !== 'bot' || !isBossId(cfg.botId)) return cfg;
  const preset = BOSS_DEFS[cfg.botId].tilePreset;
  return {
    ...cfg,
    cardsEnabled: true,
    cardVisibility: 'hidden',
    cardCount: preset.cardCount,
    enabledCardIds: [...preset.enabledCardIds],
    midMatchDrops: preset.midMatchDrops,
  };
}

export function createInitialBossState(
  botId: string,
  playerColor: Color
): BossMatchState | null {
  if (!isBossId(botId)) return null;
  const def = BOSS_DEFS[botId];
  return {
    bossId: botId,
    bossColor: playerColor === 'w' ? 'b' : 'w',
    bossTurnsTaken: 0,
    signatureChargesLeft: def.signatureMaxCharges,
    lastLostPiece: null,
    wasInCheckBeforeTurn: false,
  };
}

function computeMaterialTotal(board: Chess, color: Color): number {
  let sum = 0;
  for (const row of board.board()) {
    for (const cell of row) {
      if (!cell || cell.color !== color || cell.type === 'k') continue;
      sum += PIECE_RANK_VALUE[cell.type];
    }
  }
  return sum;
}

function listColorPieces(
  board: Chess,
  color: Color
): Array<{ square: Square; type: PieceSymbol }> {
  const out: Array<{ square: Square; type: PieceSymbol }> = [];
  const grid = board.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (cell && cell.color === color && cell.type !== 'k') {
        const sq = `${FILES[c]}${8 - r}` as Square;
        out.push({ square: sq, type: cell.type });
      }
    }
  }
  return out;
}

function findKingSquare(board: Chess, color: Color): Square | null {
  const grid = board.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = grid[r][c];
      if (cell && cell.color === color && cell.type === 'k') {
        return `${FILES[c]}${8 - r}` as Square;
      }
    }
  }
  return null;
}

function squareDist(a: Square, b: Square): number {
  const af = FILES.indexOf(a[0] as (typeof FILES)[number]);
  const bf = FILES.indexOf(b[0] as (typeof FILES)[number]);
  return Math.abs(af - bf) + Math.abs(Number(a[1]) - Number(b[1]));
}

export interface BossResolutionInput {
  board: Chess;
  bossState: BossMatchState;
  movingColor: Color;
  from: Square;
  to: Square;
  landedPiece: PieceSymbol;
  capturedPiece?: PieceSymbol;
  nextPly: number;
  seed: string;
  traps: BoardTrap[];
  wards: WardShield[];
  stasisLock: StasisLock | null;
  lineBarrier: LineBarrier | null;
  shadowCloak: ShadowCloak | null;
  poisonedPieces: PoisonCurse[];
  now: () => number;
}

export interface BossResolutionOutput {
  bossState: BossMatchState;
  traps: BoardTrap[];
  droppedTiles: BoardTrap[];
  wards: WardShield[];
  stasisLock: StasisLock | null;
  lineBarrier: LineBarrier | null;
  shadowCloak: ShadowCloak | null;
  poisonedPieces: PoisonCurse[];
  bossEvent: BossAbilityEvent | null;
}

const STORYWALKER_FATE_POOL: TileEffectId[] = [
  'tempo_surge',
  'chosen_one',
  'reinforce',
  'phantom_warp',
];

/**
 * Resolves Boss Passive & Signature abilities deterministically after a move completes.
 * Strictly preserves chess legality (every board mutation verifies self-King safety).
 */
export function resolveBossAbilitiesAfterMove(
  input: BossResolutionInput
): BossResolutionOutput {
  const { board, movingColor, to, landedPiece, capturedPiece, nextPly, seed, now } = input;
  const bossColor = input.bossState.bossColor;
  const playerColor: Color = bossColor === 'w' ? 'b' : 'w';
  const isBossMove = movingColor === bossColor;

  let nextState: BossMatchState = {
    ...input.bossState,
    bossTurnsTaken: input.bossState.bossTurnsTaken + (isBossMove ? 1 : 0),
  };

  let nextTraps = input.traps;
  let droppedTiles: BoardTrap[] = [];
  let nextWards = input.wards;
  let nextStasis = input.stasisLock;
  let nextBarrier = input.lineBarrier;
  let nextCloak = input.shadowCloak;
  let nextPoisons = input.poisonedPieces;
  let bossEvent: BossAbilityEvent | null = null;

  // Track last captured boss non-Pawn piece (used by Storywalker's Plot Twist)
  if (!isBossMove && capturedPiece && capturedPiece !== 'p' && capturedPiece !== 'k') {
    nextState = { ...nextState, lastLostPiece: capturedPiece };
  }

  // Track whether boss is currently entering its turn in check (for Shapeshifter's Apex Morph)
  const bossNowInCheck = board.turn() === bossColor && board.inCheck();

  const bossId = nextState.bossId;

  // =========================================================================
  // 1. THE ILLUSIONIST — Smoke & Mirrors (Passive) + Mirror Switch (Signature)
  // =========================================================================
  if (bossId === 'boss-illusionist') {
    // Signature: Mirror Switch — triggers when player captures a Boss minor/major piece (n/b/r/q)
    if (
      !isBossMove &&
      capturedPiece &&
      PIECE_RANK_VALUE[capturedPiece] >= 3 &&
      nextState.signatureChargesLeft > 0 &&
      !board.isGameOver()
    ) {
      const bossPieces = listColorPieces(board, bossColor);
      const highPieces = bossPieces
        .filter((p) => PIECE_RANK_VALUE[p.type] >= 3)
        .sort((a, b) => PIECE_RANK_VALUE[b.type] - PIECE_RANK_VALUE[a.type]);
      const decoys = bossPieces
        .filter((p) => p.type === 'p' || PIECE_RANK_VALUE[p.type] < (highPieces[0] ? PIECE_RANK_VALUE[highPieces[0].type] : 0))
        .sort((a, b) => PIECE_RANK_VALUE[a.type] - PIECE_RANK_VALUE[b.type]);

      let swapped: { a: { square: Square; type: PieceSymbol }; b: { square: Square; type: PieceSymbol } } | null = null;
      outerSwap: for (const high of highPieces) {
        for (const decoy of decoys) {
          if (high.square === decoy.square) continue;
          // Pawns cannot land on rank 1 or 8
          if (decoy.type === 'p' && (high.square[1] === '1' || high.square[1] === '8')) continue;
          if (high.type === 'p' && (decoy.square[1] === '1' || decoy.square[1] === '8')) continue;

          const test = new Chess(board.fen());
          test.put({ type: high.type, color: bossColor }, decoy.square);
          test.put({ type: decoy.type, color: bossColor }, high.square);
          if (isSelfKingSafe(test.fen(), bossColor) && isSelfKingSafe(test.fen(), playerColor)) {
            board.put({ type: high.type, color: bossColor }, decoy.square);
            board.put({ type: decoy.type, color: bossColor }, high.square);
            swapped = { a: high, b: decoy };
            break outerSwap;
          }
        }
      }

      if (swapped) {
        const sqA = swapped.a.square;
        const sqB = swapped.b.square;
        nextWards = nextWards.map((w) =>
          w.square === sqA ? { ...w, square: sqB } : w.square === sqB ? { ...w, square: sqA } : w
        );
        nextPoisons = nextPoisons.map((p) =>
          p.square === sqA ? { ...p, square: sqB } : p.square === sqB ? { ...p, square: sqA } : p
        );
        nextCloak = {
          square: sqB,
          color: bossColor,
          expiresAfterPly: nextPly + 2,
        };
        nextState = {
          ...nextState,
          signatureChargesLeft: nextState.signatureChargesLeft - 1,
        };
        bossEvent = {
          id: `${nextPly}-boss-mirror-${now()}`,
          bossId,
          kind: 'signature',
          abilityName: BOSS_DEFS[bossId].signatureName,
          square: sqA,
          secondarySquare: sqB,
          outcomeText: `Mirror Switch! The Illusionist swapped its ${PIECE_NAMES[swapped.a.type]} (${sqA}) with its ${PIECE_NAMES[swapped.b.type]} (${sqB}) and cloaked it in shadow.`,
          ply: nextPly,
        };
      }
    }

    // Passive: Smoke & Mirrors — every 4th Illusionist turn, cloaks the moved non-King piece
    if (
      !bossEvent &&
      isBossMove &&
      landedPiece !== 'k' &&
      nextState.bossTurnsTaken > 0 &&
      nextState.bossTurnsTaken % 4 === 0 &&
      board.get(to)?.color === bossColor
    ) {
      nextCloak = {
        square: to,
        color: bossColor,
        expiresAfterPly: nextPly + 1,
      };
      bossEvent = {
        id: `${nextPly}-boss-veil-${now()}`,
        bossId,
        kind: 'passive',
        abilityName: BOSS_DEFS[bossId].passiveName,
        square: to,
        outcomeText: `Smoke & Mirrors veiled the Illusionist’s ${PIECE_NAMES[landedPiece]} on ${to} for 1 turn.`,
        ply: nextPly,
      };
    }
  }

  // =========================================================================
  // 2. THE STORYWALKER — Living Chronicle (Passive) + Plot Twist (Signature)
  // =========================================================================
  if (bossId === 'boss-storywalker') {
    // Signature: Plot Twist — triggers once when Queen falls OR boss is down >= 3 material with a lost piece
    if (!isBossMove && nextState.signatureChargesLeft > 0 && !board.isGameOver()) {
      const bossMat = computeMaterialTotal(board, bossColor);
      const playerMat = computeMaterialTotal(board, playerColor);
      const queenJustFell = capturedPiece === 'q';
      const behindEnough = playerMat - bossMat >= 3 && nextState.lastLostPiece !== null;

      if (queenJustFell || behindEnough) {
        const pieceToRestore: PieceSymbol = queenJustFell
          ? 'q'
          : (nextState.lastLostPiece ?? 'r');
        const homeRanks = bossColor === 'w' ? [1, 2] : [8, 7];
        const openHome: Square[] = [];
        for (const r of homeRanks) {
          for (const f of FILES) {
            const sq = `${f}${r}` as Square;
            if (!board.get(sq)) openHome.push(sq);
          }
        }

        const rng = createSeededRng(`story:${seed}:${nextPly}`);
        for (let i = openHome.length - 1; i > 0; i--) {
          const j = Math.floor(rng() * (i + 1));
          [openHome[i], openHome[j]] = [openHome[j], openHome[i]];
        }

        let restoredSq: Square | null = null;
        for (const dest of openHome) {
          const test = new Chess(board.fen());
          test.put({ type: pieceToRestore, color: bossColor }, dest);
          // Do not illegally deliver instant check on the wrong turn
          if (isSelfKingSafe(test.fen(), bossColor) && isSelfKingSafe(test.fen(), playerColor)) {
            board.put({ type: pieceToRestore, color: bossColor }, dest);
            restoredSq = dest;
            break;
          }
        }

        if (restoredSq) {
          nextWards = [
            ...nextWards.filter((w) => w.square !== restoredSq),
            { square: restoredSq, color: bossColor },
          ];
          nextState = {
            ...nextState,
            signatureChargesLeft: nextState.signatureChargesLeft - 1,
            lastLostPiece: null,
          };
          bossEvent = {
            id: `${nextPly}-boss-plottwist-${now()}`,
            bossId,
            kind: 'signature',
            abilityName: BOSS_DEFS[bossId].signatureName,
            square: restoredSq,
            outcomeText: `Plot Twist! The Storywalker rewrote the chapter—its fallen ${PIECE_NAMES[pieceToRestore]} returned to ${restoredSq} with an Extra Life!`,
            ply: nextPly,
          };
        }
      }
    }

    // Passive: Living Chronicle — every 12 plies (6 full moves), inscribes 2 Fate Tiles
    if (!bossEvent && !board.isGameOver() && nextPly > 0 && nextPly % 12 === 0) {
      const newlyDropped = generateMidMatchDrop(
        `chronicle:${seed}`,
        nextPly,
        nextTraps,
        board,
        STORYWALKER_FATE_POOL
      );
      if (newlyDropped.length > 0) {
        droppedTiles = newlyDropped;
        nextTraps = [...nextTraps, ...newlyDropped];
        bossEvent = {
          id: `${nextPly}-boss-chronicle-${now()}`,
          bossId,
          kind: 'passive',
          abilityName: BOSS_DEFS[bossId].passiveName,
          square: newlyDropped[0].square,
          secondarySquare: newlyDropped[1]?.square,
          outcomeText: `Living Chronicle inscribed 2 fresh Fate Tiles onto ${newlyDropped[0].square} and ${newlyDropped[1]?.square ?? ''}!`,
          ply: nextPly,
        };
      }
    }
  }

  // =========================================================================
  // 3. THE SHAPESHIFTER — Chameleon Step (Passive) + Apex Morph (Signature)
  // =========================================================================
  if (bossId === 'boss-shapeshifter') {
    // Passive: Chameleon Step — capturing a strictly stronger piece morphs the capturer into that piece
    if (
      isBossMove &&
      capturedPiece &&
      landedPiece !== 'k' &&
      PIECE_RANK_VALUE[capturedPiece] > PIECE_RANK_VALUE[landedPiece] &&
      board.get(to)?.color === bossColor
    ) {
      const test = new Chess(board.fen());
      test.put({ type: capturedPiece, color: bossColor }, to);
      if (isSelfKingSafe(test.fen(), bossColor)) {
        board.put({ type: capturedPiece, color: bossColor }, to);
        bossEvent = {
          id: `${nextPly}-boss-chameleon-${now()}`,
          bossId,
          kind: 'passive',
          abilityName: BOSS_DEFS[bossId].passiveName,
          square: to,
          outcomeText: `Chameleon Step! The Shapeshifter’s ${PIECE_NAMES[landedPiece]} absorbed the captured ${PIECE_NAMES[capturedPiece]} and morphed into a ${PIECE_NAMES[capturedPiece]} on ${to}!`,
          ply: nextPly,
        };
      }
    }

    // Signature: Apex Morph — after escaping check OR trailing >= 2 material (ply >= 6), evolves a piece upward
    if (
      !bossEvent &&
      isBossMove &&
      nextState.signatureChargesLeft > 0 &&
      !board.isGameOver()
    ) {
      const bossMat = computeMaterialTotal(board, bossColor);
      const playerMat = computeMaterialTotal(board, playerColor);
      const escapedCheck = input.bossState.wasInCheckBeforeTurn && !board.inCheck();
      const trailingEnough = nextPly >= 6 && playerMat - bossMat >= 2;

      if (escapedCheck || trailingEnough) {
        const upgradeMap: Partial<Record<PieceSymbol, PieceSymbol>> = {
          p: 'n',
          n: 'r',
          b: 'r',
          r: 'q',
        };
        const candidates = listColorPieces(board, bossColor)
          .filter((p) => Boolean(upgradeMap[p.type]))
          .sort((a, b) => PIECE_RANK_VALUE[b.type] - PIECE_RANK_VALUE[a.type]);

        for (const cand of candidates) {
          const nextType = upgradeMap[cand.type]!;
          const test = new Chess(board.fen());
          test.put({ type: nextType, color: bossColor }, cand.square);
          if (isSelfKingSafe(test.fen(), bossColor)) {
            board.put({ type: nextType, color: bossColor }, cand.square);
            nextState = {
              ...nextState,
              signatureChargesLeft: nextState.signatureChargesLeft - 1,
            };
            bossEvent = {
              id: `${nextPly}-boss-apex-${now()}`,
              bossId,
              kind: 'signature',
              abilityName: BOSS_DEFS[bossId].signatureName,
              square: cand.square,
              outcomeText: `Apex Morph! The Shapeshifter evolved its ${PIECE_NAMES[cand.type]} on ${cand.square} into a ${PIECE_NAMES[nextType]}!`,
              ply: nextPly,
            };
            break;
          }
        }
      }
    }
  }

  // =========================================================================
  // 4. THE OVERSEER — Iron Jurisdiction (Passive) + Lockdown Decree (Signature)
  // =========================================================================
  if (bossId === 'boss-overseer') {
    // Signature: Lockdown Decree — triggers when player invades Boss's back 3 ranks OR puts Boss in check
    if (!isBossMove && nextState.signatureChargesLeft > 0 && !board.isGameOver()) {
      const landingRank = Number(to[1]);
      const invadedTerritory =
        landedPiece !== 'k' && (bossColor === 'b' ? landingRank >= 6 : landingRank <= 3);
      const deliveredCheck = board.inCheck();

      if (invadedTerritory || deliveredCheck) {
        // Freeze invading piece if still on board and non-King
        const invader = board.get(to);
        let frozenText = '';
        if (invader && invader.color === playerColor && invader.type !== 'k') {
          nextStasis = {
            square: to,
            color: playerColor,
            expiresAfterPly: nextPly + 2,
          };
          frozenText = `froze the invading ${PIECE_NAMES[invader.type]} on ${to}`;
        }

        // Shield strongest Boss defender nearest to Boss King with Extra Life
        const kingSq = findKingSquare(board, bossColor);
        const defenders = listColorPieces(board, bossColor)
          .filter((p) => !nextWards.some((w) => w.square === p.square && w.color === bossColor))
          .sort((a, b) => {
            const distA = kingSq ? squareDist(a.square, kingSq) : 4;
            const distB = kingSq ? squareDist(b.square, kingSq) : 4;
            return PIECE_RANK_VALUE[b.type] * 3 - distB - (PIECE_RANK_VALUE[a.type] * 3 - distA);
          });

        let wardedSq: Square | undefined;
        if (defenders.length > 0) {
          wardedSq = defenders[0].square;
          nextWards = [...nextWards, { square: wardedSq, color: bossColor }];
        }

        if (frozenText || wardedSq) {
          nextState = {
            ...nextState,
            signatureChargesLeft: nextState.signatureChargesLeft - 1,
          };
          const shieldText = wardedSq
            ? `shielded its ${PIECE_NAMES[defenders[0].type]} on ${wardedSq} with Extra Life`
            : '';
          const joined =
            frozenText && shieldText
              ? `${frozenText} and ${shieldText}`
              : frozenText || shieldText;

          bossEvent = {
            id: `${nextPly}-boss-lockdown-${now()}`,
            bossId,
            kind: 'signature',
            abilityName: BOSS_DEFS[bossId].signatureName,
            square: to,
            secondarySquare: wardedSq,
            outcomeText: `Lockdown Decree! The Overseer ${joined}.`,
            ply: nextPly,
          };
        }
      }
    }

    // Passive: Iron Jurisdiction — turn 2 and every 5th Boss turn, projects a Line Barrier
    if (
      !bossEvent &&
      isBossMove &&
      !board.isGameOver() &&
      (nextState.bossTurnsTaken === 2 ||
        (nextState.bossTurnsTaken >= 5 && nextState.bossTurnsTaken % 5 === 0))
    ) {
      const axis = pickLineBarrierAxis(`overseer:${seed}:${nextPly}:${to}`);
      const target = axis === 'file' ? to[0] : to[1];
      nextBarrier = {
        axis,
        target,
        blockedColor: playerColor,
        expiresAfterPly: nextPly + 1,
      };
      const lineDesc = axis === 'file' ? `file ${target.toUpperCase()}` : `rank ${target}`;
      bossEvent = {
        id: `${nextPly}-boss-jurisdiction-${now()}`,
        bossId,
        kind: 'passive',
        abilityName: BOSS_DEFS[bossId].passiveName,
        square: to,
        outcomeText: `Iron Jurisdiction sealed ${lineDesc} for 1 turn!`,
        ply: nextPly,
      };
    }
  }

  // Update check memory for next turn
  nextState = {
    ...nextState,
    wasInCheckBeforeTurn: bossNowInCheck,
  };

  return {
    bossState: nextState,
    traps: nextTraps,
    droppedTiles,
    wards: nextWards,
    stasisLock: nextStasis,
    lineBarrier: nextBarrier,
    shadowCloak: nextCloak,
    poisonedPieces: nextPoisons,
    bossEvent,
  };
}

/**
 * Computes recognizable per-boss AI strategy modifiers (in centipawns) for a candidate move.
 * Gives each Boss a distinct, readable playing personality without breaking tactical soundness.
 */
export function computeBossAiMoveBias(params: {
  bossId: BossId;
  move: ChaosLegalMove;
  boardBefore: Chess;
  boardAfter: Chess | null;
  movingColor: Color;
  plyCount: number;
  isMysterySquare: boolean;
  revealedTileId?: TileEffectId;
}): number {
  const { bossId, move, boardAfter, movingColor, plyCount, isMysterySquare, revealedTileId } =
    params;

  const toRank = Number(move.to[1]);
  const toFile = FILES.indexOf(move.to[0] as (typeof FILES)[number]);
  const isCenter = toFile >= 2 && toFile <= 5 && toRank >= 3 && toRank <= 6;
  const isAdvancing =
    movingColor === 'w' ? toRank > Number(move.from[1]) : toRank < Number(move.from[1]);
  const givesCheck = Boolean(boardAfter?.inCheck());

  switch (bossId) {
    case 'boss-illusionist': {
      // Trickster Tactician: loves Knights, checks, creative leaps, and mystery-tile gambits
      let bias = 0;
      if (move.piece === 'n') bias += 38;
      if (move.piece === 'b' && isCenter) bias += 18;
      if (givesCheck) bias += 34;
      if (isMysterySquare) bias += 32;
      // Prefers keeping Queens on the board for tactical chaos
      if (move.piece === 'q' && move.captured === 'q') bias -= 36;
      return bias;
    }

    case 'boss-storywalker': {
      // Three-Act Narrator: Opening development -> Midgame combos/king assault -> Endgame passed pawns
      let bias = 0;
      if (plyCount < 14) {
        // Act I: Disciplined development & castling
        if (move.piece === 'k' && Math.abs(toFile - FILES.indexOf(move.from[0] as (typeof FILES)[number])) === 2) {
          bias += 52;
        }
        if ((move.piece === 'n' || move.piece === 'b') && isAdvancing) bias += 28;
        if (move.piece === 'q' && !move.captured) bias -= 32;
      } else if (plyCount < 36) {
        // Act II: Climax — hunts combo tiles & enemy King attacks
        if (revealedTileId === 'tempo_surge' || revealedTileId === 'chosen_one') bias += 60;
        if (isMysterySquare) bias += 22;
        if (givesCheck) bias += 30;
        if (isAdvancing && (move.piece === 'q' || move.piece === 'r' || move.piece === 'b')) {
          bias += 18;
        }
      } else {
        // Act III: Denouement — pushes pawns to promotion and activates King
        if (move.piece === 'p' && isAdvancing) {
          const distToPromo = movingColor === 'w' ? 8 - toRank : toRank - 1;
          bias += 24 + Math.max(0, 5 - distToPromo) * 14;
        }
        if (move.piece === 'k' && isCenter) bias += 28;
      }
      return bias;
    }

    case 'boss-shapeshifter': {
      // Predatory Absorber: aggressively hunts upward captures (Chameleon Step morph!)
      let bias = 0;
      if (
        move.captured &&
        move.piece !== 'k' &&
        PIECE_RANK_VALUE[move.captured] > PIECE_RANK_VALUE[move.piece]
      ) {
        const tierGain = PIECE_RANK_VALUE[move.captured] - PIECE_RANK_VALUE[move.piece];
        bias += 120 + tierGain * 42;
      } else if (move.captured) {
        bias += 22;
      }
      // Advances pawns & minor pieces into skirmish range
      if ((move.piece === 'p' || move.piece === 'n' || move.piece === 'b') && isAdvancing && isCenter) {
        bias += 18;
      }
      return bias;
    }

    case 'boss-overseer': {
      // Fortress Authoritarian: castling safety, Rook open files, central control, disciplined risk
      let bias = 0;
      if (
        move.piece === 'k' &&
        Math.abs(toFile - FILES.indexOf(move.from[0] as (typeof FILES)[number])) === 2
      ) {
        bias += 58;
      }
      if (move.piece === 'r') {
        // Strongly values central/open Rook files and 7th rank
        if (toFile >= 2 && toFile <= 5) bias += 32;
        if ((movingColor === 'w' && toRank === 7) || (movingColor === 'b' && toRank === 2)) {
          bias += 44;
        }
      }
      if (move.piece === 'p' && isCenter) bias += 22;
      // Overseer dislikes blind gambles on mystery tiles unless forced
      if (isMysterySquare) bias -= 34;
      return bias;
    }
  }
}
