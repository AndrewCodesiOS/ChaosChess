import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import { BOARD_THEMES } from '../data/themes';
import { isBossId } from '../engine/bosses';
import { ALL_TILE_EFFECT_IDS, TILE_EFFECTS, generateSeed, isChaosCheckmate } from '../engine/traps';
import {
  TIME_CONTROLS,
  type BoardThemeId,
  type BoardTrap,
  type BossAbilityEvent,
  type BossMatchState,
  type ChosenOneBuff,
  type GameMode,
  type GameState,
  type LineBarrier,
  type MatchConfig,
  type MoveRecord,
  type PieceStyleId,
  type PoisonCurse,
  type ShadowCloak,
  type Snapshot,
  type StasisLock,
  type TileEffectId,
  type TimeControlId,
  type TriggeredTileEvent,
  type WardShield,
} from '../types/chess';
import { decodeDuelFromHash } from './linkDuel';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis && globalThis.localStorage) {
      return globalThis.localStorage;
    }
  } catch {
    // Restricted iframe / SSR / private browsing
  }
  return null;
}

export const PREFS_KEY = 'gambit_prefs_v2';
export const LEGACY_PREFS_KEY = 'gambit_prefs_v1';
export const PREFS_SCHEMA_VERSION = 2;

export const SAVED_BOT_GAME_KEY = 'chaos_chess_saved_bot_game_v1';
export const SAVED_BOT_GAME_SCHEMA_VERSION = 2;

export const INTRO_SEEN_KEY = 'chaos_chess_intro_seen_v1';

export interface StoredPrefs {
  v: number;
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  darkMode: boolean;
  soundOn: boolean;
  showArrow: boolean;
  boardSide: 'left' | 'right';
  botId: string;
}

export const DEFAULT_PREFS: StoredPrefs = {
  v: PREFS_SCHEMA_VERSION,
  themeId: 'nordic',
  pieceStyle: 'staunton',
  darkMode: true,
  soundOn: true,
  showArrow: true,
  boardSide: 'right',
  botId: 'club-1200',
};

export interface SavedBotMatch {
  v: number;
  savedAt: number;
  config: MatchConfig;
  timeline: Snapshot[];
  clocks: { w: number; b: number } | null;
  orientation: Color;
}

const SQUARE_RE = /^[a-h][1-8]$/;

export function isValidSquare(val: unknown): val is Square {
  return typeof val === 'string' && SQUARE_RE.test(val);
}

export function isValidColor(val: unknown): val is Color {
  return val === 'w' || val === 'b';
}

export function isValidTileEffectId(val: unknown): val is TileEffectId {
  return typeof val === 'string' && val in TILE_EFFECTS;
}

export function isValidTimeControlId(val: unknown): val is TimeControlId {
  return typeof val === 'string' && val in TIME_CONTROLS;
}

export function isValidGameMode(val: unknown): val is GameMode {
  return val === 'bot' || val === 'local' || val === 'link' || val === 'p2p';
}

export function sanitizeMatchConfig(raw: unknown, fallbackMode: GameMode = 'bot'): MatchConfig {
  const cfg = (raw && typeof raw === 'object' ? raw : {}) as Partial<MatchConfig>;
  const validCardIds = Array.isArray(cfg.enabledCardIds)
    ? cfg.enabledCardIds.filter(isValidTileEffectId)
    : [];
  const timeControl: TimeControlId = isValidTimeControlId(cfg.timeControl)
    ? cfg.timeControl
    : 'untimed';
  const playerColor: Color = cfg.playerColor === 'b' ? 'b' : 'w';
  const mode: GameMode = isValidGameMode(cfg.mode) ? cfg.mode : fallbackMode;

  return {
    mode,
    botId: typeof cfg.botId === 'string' && cfg.botId.trim() ? cfg.botId : 'club-1200',
    playerColor,
    autoFlipLocal: Boolean(cfg.autoFlipLocal),
    cardsEnabled: Boolean(cfg.cardsEnabled),
    cardVisibility: cfg.cardVisibility === 'revealed' ? 'revealed' : 'hidden',
    enabledCardIds: validCardIds.length > 0 ? validCardIds : [...ALL_TILE_EFFECT_IDS],
    cardCount:
      typeof cfg.cardCount === 'number' && Number.isFinite(cfg.cardCount)
        ? Math.max(2, Math.min(16, Math.round(cfg.cardCount)))
        : 4,
    midMatchDrops: Boolean(cfg.midMatchDrops),
    timeControl,
    seed: typeof cfg.seed === 'string' && cfg.seed.trim() ? cfg.seed : generateSeed(),
  };
}

function sanitizeTrap(raw: unknown): BoardTrap | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<BoardTrap>;
  if (!isValidSquare(t.square) || !isValidTileEffectId(t.cardId)) return null;
  return {
    square: t.square,
    cardId: t.cardId,
    triggered: Boolean(t.triggered),
    triggeredBy: isValidColor(t.triggeredBy) ? t.triggeredBy : undefined,
  };
}

function sanitizeWard(raw: unknown): WardShield | null {
  if (!raw || typeof raw !== 'object') return null;
  const w = raw as Partial<WardShield>;
  if (!isValidSquare(w.square) || !isValidColor(w.color)) return null;
  return { square: w.square, color: w.color };
}

function sanitizePoison(raw: unknown): PoisonCurse | null {
  if (!raw || typeof raw !== 'object') return null;
  const p = raw as Partial<PoisonCurse>;
  if (!isValidSquare(p.square) || !isValidColor(p.color)) return null;
  const turns =
    typeof p.turnsRemaining === 'number' && Number.isFinite(p.turnsRemaining)
      ? Math.max(1, Math.min(3, Math.round(p.turnsRemaining)))
      : 1;
  return { square: p.square, color: p.color, turnsRemaining: turns };
}

function sanitizeStasis(raw: unknown): StasisLock | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<StasisLock>;
  if (
    !isValidSquare(s.square) ||
    !isValidColor(s.color) ||
    typeof s.expiresAfterPly !== 'number' ||
    !Number.isFinite(s.expiresAfterPly)
  ) {
    return null;
  }
  return { square: s.square, color: s.color, expiresAfterPly: s.expiresAfterPly };
}

function sanitizeLineBarrier(raw: unknown): LineBarrier | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<LineBarrier>;
  if (
    (b.axis !== 'file' && b.axis !== 'rank') ||
    typeof b.target !== 'string' ||
    !isValidColor(b.blockedColor) ||
    typeof b.expiresAfterPly !== 'number' ||
    !Number.isFinite(b.expiresAfterPly)
  ) {
    return null;
  }
  return {
    axis: b.axis,
    target: b.target,
    blockedColor: b.blockedColor,
    expiresAfterPly: b.expiresAfterPly,
  };
}

function sanitizeShadowCloak(raw: unknown): ShadowCloak | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ShadowCloak>;
  if (
    !isValidSquare(c.square) ||
    !isValidColor(c.color) ||
    typeof c.expiresAfterPly !== 'number' ||
    !Number.isFinite(c.expiresAfterPly)
  ) {
    return null;
  }
  return { square: c.square, color: c.color, expiresAfterPly: c.expiresAfterPly };
}

function sanitizeChosenOne(raw: unknown): ChosenOneBuff | null {
  if (!raw || typeof raw !== 'object') return null;
  const c = raw as Partial<ChosenOneBuff>;
  if (
    !isValidSquare(c.square) ||
    !isValidColor(c.color) ||
    typeof c.expiresAfterPly !== 'number' ||
    !Number.isFinite(c.expiresAfterPly)
  ) {
    return null;
  }
  return { square: c.square, color: c.color, expiresAfterPly: c.expiresAfterPly };
}

function sanitizeLastMove(raw: unknown): { from: Square; to: Square } | null {
  if (!raw || typeof raw !== 'object') return null;
  const m = raw as { from?: unknown; to?: unknown };
  if (!isValidSquare(m.from) || !isValidSquare(m.to)) return null;
  return { from: m.from, to: m.to };
}

const VALID_PIECE_SYMBOLS = new Set<PieceSymbol>(['p', 'n', 'b', 'r', 'q', 'k']);

function sanitizeBossState(raw: unknown): BossMatchState | null {
  if (!raw || typeof raw !== 'object') return null;
  const b = raw as Partial<BossMatchState>;
  if (typeof b.bossId !== 'string' || !isBossId(b.bossId) || !isValidColor(b.bossColor)) {
    return null;
  }
  const bossTurnsTaken =
    typeof b.bossTurnsTaken === 'number' && Number.isFinite(b.bossTurnsTaken) && b.bossTurnsTaken >= 0
      ? Math.floor(b.bossTurnsTaken)
      : 0;
  const signatureChargesLeft =
    typeof b.signatureChargesLeft === 'number' &&
    Number.isFinite(b.signatureChargesLeft) &&
    b.signatureChargesLeft >= 0
      ? Math.floor(b.signatureChargesLeft)
      : 0;
  const lastLostPiece =
    typeof b.lastLostPiece === 'string' && VALID_PIECE_SYMBOLS.has(b.lastLostPiece as PieceSymbol)
      ? (b.lastLostPiece as PieceSymbol)
      : null;

  return {
    bossId: b.bossId,
    bossColor: b.bossColor,
    bossTurnsTaken,
    signatureChargesLeft,
    lastLostPiece,
    wasInCheckBeforeTurn: Boolean(b.wasInCheckBeforeTurn),
  };
}

function sanitizeBossEvents(raw: unknown): BossAbilityEvent[] {
  if (!Array.isArray(raw)) return [];
  const out: BossAbilityEvent[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const e = item as Partial<BossAbilityEvent>;
    if (
      typeof e.id !== 'string' ||
      typeof e.bossId !== 'string' ||
      !isBossId(e.bossId) ||
      (e.kind !== 'passive' && e.kind !== 'signature') ||
      typeof e.abilityName !== 'string' ||
      typeof e.outcomeText !== 'string'
    ) {
      continue;
    }
    out.push({
      id: e.id,
      bossId: e.bossId,
      kind: e.kind,
      abilityName: e.abilityName,
      square: isValidSquare(e.square) ? e.square : undefined,
      secondarySquare: isValidSquare(e.secondarySquare) ? e.secondarySquare : undefined,
      outcomeText: e.outcomeText,
      ply: typeof e.ply === 'number' && Number.isFinite(e.ply) ? e.ply : 0,
    });
  }
  return out;
}

/**
 * Validates and repairs a stored Snapshot, rejecting unparseable FENs
 * while gracefully filling missing arrays/fields from older releases.
 */
export function sanitizeSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<Snapshot>;
  if (typeof s.fen !== 'string' || !s.fen.trim()) return null;

  let normalizedFen: string;
  try {
    normalizedFen = new Chess(s.fen).fen();
  } catch {
    return null;
  }

  const traps: BoardTrap[] = Array.isArray(s.traps)
    ? s.traps.map(sanitizeTrap).filter((t): t is BoardTrap => t !== null)
    : [];

  const wards: WardShield[] = Array.isArray(s.wards)
    ? s.wards.map(sanitizeWard).filter((w): w is WardShield => w !== null)
    : [];

  const poisonedPieces: PoisonCurse[] = Array.isArray(s.poisonedPieces)
    ? s.poisonedPieces.map(sanitizePoison).filter((p): p is PoisonCurse => p !== null)
    : [];

  const moves: MoveRecord[] = Array.isArray(s.moves)
    ? s.moves.filter(
        (m): m is MoveRecord =>
          Boolean(m) &&
          typeof m === 'object' &&
          typeof m.san === 'string' &&
          isValidSquare(m.from) &&
          isValidSquare(m.to) &&
          isValidColor(m.color)
      )
    : [];

  const uciTokens: string[] = Array.isArray(s.uciTokens)
    ? s.uciTokens.filter((t): t is string => typeof t === 'string' && t.length >= 4)
    : [];

  const events: TriggeredTileEvent[] = Array.isArray(s.events)
    ? s.events.filter(
        (e): e is TriggeredTileEvent =>
          Boolean(e) &&
          typeof e === 'object' &&
          typeof e.id === 'string' &&
          isValidTileEffectId(e.cardId) &&
          isValidSquare(e.square)
      )
    : [];

  return {
    fen: normalizedFen,
    traps,
    stasisLock: sanitizeStasis(s.stasisLock),
    wards,
    lineBarrier: sanitizeLineBarrier(s.lineBarrier),
    shadowCloak: sanitizeShadowCloak(s.shadowCloak),
    chosenOne: sanitizeChosenOne(s.chosenOne),
    poisonedPieces,
    lastMove: sanitizeLastMove(s.lastMove),
    moves,
    uciTokens,
    events,
    bossState: sanitizeBossState(s.bossState),
    bossEvents: sanitizeBossEvents(s.bossEvents),
  };
}

/**
 * Explicit data-version migration for user preferences:
 * - v1 (`gambit_prefs_v1`): preserves theme, piece style, sound, arrow, botId; sets v2 defaults for darkMode/boardSide
 * - unversioned v2 (`gambit_prefs_v2` without `v`): upgrades to explicit `{ v: 2, ... }`
 * - v2: validates every field against allowed values and falls back cleanly on invalid/missing keys
 */
export function migratePrefs(
  raw: unknown,
  sourceVersion?: number
): { prefs: StoredPrefs; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { prefs: { ...DEFAULT_PREFS }, migrated: true };
  }

  const parsed = raw as Partial<StoredPrefs>;
  const detectedVersion =
    sourceVersion ?? (typeof parsed.v === 'number' && Number.isFinite(parsed.v) ? parsed.v : 0);

  const themeId: BoardThemeId =
    typeof parsed.themeId === 'string' && parsed.themeId in BOARD_THEMES
      ? (parsed.themeId as BoardThemeId)
      : DEFAULT_PREFS.themeId;

  const pieceStyle: PieceStyleId =
    parsed.pieceStyle === 'architectural' || parsed.pieceStyle === 'staunton'
      ? parsed.pieceStyle
      : DEFAULT_PREFS.pieceStyle;

  const soundOn = typeof parsed.soundOn === 'boolean' ? parsed.soundOn : DEFAULT_PREFS.soundOn;
  const showArrow =
    typeof parsed.showArrow === 'boolean' ? parsed.showArrow : DEFAULT_PREFS.showArrow;
  const botId =
    typeof parsed.botId === 'string' && parsed.botId.trim() ? parsed.botId : DEFAULT_PREFS.botId;

  if (detectedVersion === 1) {
    return {
      prefs: {
        v: PREFS_SCHEMA_VERSION,
        themeId,
        pieceStyle,
        darkMode: true,
        soundOn,
        showArrow,
        boardSide: 'right',
        botId,
      },
      migrated: true,
    };
  }

  const darkMode = typeof parsed.darkMode === 'boolean' ? parsed.darkMode : DEFAULT_PREFS.darkMode;
  const boardSide: 'left' | 'right' = parsed.boardSide === 'left' ? 'left' : 'right';

  return {
    prefs: {
      v: PREFS_SCHEMA_VERSION,
      themeId,
      pieceStyle,
      darkMode,
      soundOn,
      showArrow,
      boardSide,
      botId,
    },
    migrated: detectedVersion !== PREFS_SCHEMA_VERSION,
  };
}

export function loadPrefs(storage: StorageLike | null = getDefaultStorage()): StoredPrefs {
  if (!storage) return { ...DEFAULT_PREFS };
  try {
    const raw = storage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const { prefs, migrated } = migratePrefs(parsed);
      if (migrated) {
        savePrefs(prefs, storage);
      }
      return prefs;
    }

    const legacyRaw = storage.getItem(LEGACY_PREFS_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw);
      const { prefs } = migratePrefs(parsed, 1);
      savePrefs(prefs, storage);
      try {
        storage.removeItem(LEGACY_PREFS_KEY);
      } catch {
        // ignore cleanup error
      }
      return prefs;
    }
  } catch {
    // Malformed JSON or inaccessible storage
  }
  return { ...DEFAULT_PREFS };
}

export function savePrefs(
  prefs: Omit<StoredPrefs, 'v'> | StoredPrefs,
  storage: StorageLike | null = getDefaultStorage()
): StoredPrefs {
  const normalized: StoredPrefs = {
    ...migratePrefs({ ...prefs, v: PREFS_SCHEMA_VERSION }, PREFS_SCHEMA_VERSION).prefs,
    v: PREFS_SCHEMA_VERSION,
  };
  if (storage) {
    try {
      storage.setItem(PREFS_KEY, JSON.stringify(normalized));
    } catch {
      // ignore storage quota
    }
  }
  return normalized;
}

export function hasSeenIntro(storage: StorageLike | null = getDefaultStorage()): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

export function markIntroSeen(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

export function clearSavedBotMatch(storage: StorageLike | null = getDefaultStorage()): void {
  if (!storage) return;
  try {
    storage.removeItem(SAVED_BOT_GAME_KEY);
  } catch {
    // ignore storage errors
  }
}

/**
 * Explicit data-version migration for in-progress saved bot matches:
 * - Accepts unversioned, v1, and v2 payloads
 * - Validates every FEN in the timeline via chess.js
 * - Repairs missing Chaos arrays (poisonedPieces, wards, traps, uciTokens, events)
 * - Rejects finished games (including Chaos Extra-Life-sealed checkmates)
 * - Repairs out-of-range cardCount, invalid timeControl, or invalid/negative clocks
 */
export function migrateSavedBotMatch(
  raw: unknown
): { match: SavedBotMatch | null; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { match: null, migrated: false };
  }

  const parsed = raw as Partial<SavedBotMatch>;
  const version = typeof parsed.v === 'number' && Number.isFinite(parsed.v) ? parsed.v : 1;
  if (version < 1 || version > SAVED_BOT_GAME_SCHEMA_VERSION) {
    return { match: null, migrated: false };
  }

  if (
    !parsed.config ||
    typeof parsed.config !== 'object' ||
    (parsed.config.mode !== undefined && parsed.config.mode !== 'bot') ||
    !Array.isArray(parsed.timeline) ||
    parsed.timeline.length <= 1
  ) {
    return { match: null, migrated: false };
  }

  const sanitizedTimeline: Snapshot[] = [];
  for (const snap of parsed.timeline) {
    const clean = sanitizeSnapshot(snap);
    if (!clean) {
      return { match: null, migrated: false };
    }
    sanitizedTimeline.push(clean);
  }

  const latestSnap = sanitizedTimeline[sanitizedTimeline.length - 1];
  const checkBoard = new Chess(latestSnap.fen);
  const isAlreadyOver =
    checkBoard.isGameOver() ||
    isChaosCheckmate(checkBoard, {
      stasisLock: latestSnap.stasisLock,
      lineBarrier: latestSnap.lineBarrier,
      shadowCloak: latestSnap.shadowCloak,
      chosenOne: latestSnap.chosenOne,
      wards: latestSnap.wards,
    });
  if (isAlreadyOver) {
    return { match: null, migrated: false };
  }

  const sanitizedConfig = sanitizeMatchConfig({ ...parsed.config, mode: 'bot' }, 'bot');
  const tc = TIME_CONTROLS[sanitizedConfig.timeControl] ?? TIME_CONTROLS.untimed;

  let clocks: { w: number; b: number } | null = null;
  if (tc.initialMs > 0) {
    if (
      parsed.clocks &&
      typeof parsed.clocks.w === 'number' &&
      typeof parsed.clocks.b === 'number' &&
      Number.isFinite(parsed.clocks.w) &&
      Number.isFinite(parsed.clocks.b) &&
      parsed.clocks.w > 0 &&
      parsed.clocks.b > 0
    ) {
      clocks = { w: parsed.clocks.w, b: parsed.clocks.b };
    } else {
      clocks = { w: tc.initialMs, b: tc.initialMs };
    }
  }

  const orientation: Color = isValidColor(parsed.orientation)
    ? parsed.orientation
    : sanitizedConfig.playerColor;

  const savedAt =
    typeof parsed.savedAt === 'number' && Number.isFinite(parsed.savedAt) && parsed.savedAt > 0
      ? parsed.savedAt
      : Date.now();

  return {
    match: {
      v: SAVED_BOT_GAME_SCHEMA_VERSION,
      savedAt,
      config: sanitizedConfig,
      timeline: sanitizedTimeline,
      clocks,
      orientation,
    },
    migrated: parsed.v !== SAVED_BOT_GAME_SCHEMA_VERSION,
  };
}

export function persistBotMatchState(
  state: {
    config: MatchConfig;
    timeline: Snapshot[];
    clocks: { w: number; b: number } | null;
    orientation: Color;
    gameState: GameState;
    isArchivedReview: boolean;
  },
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  if (state.isArchivedReview) return;
  if (state.config.mode !== 'bot') return;
  if (state.gameState !== 'PLAYING' || state.timeline.length <= 1) {
    clearSavedBotMatch(storage);
    return;
  }
  try {
    const payload: SavedBotMatch = {
      v: SAVED_BOT_GAME_SCHEMA_VERSION,
      savedAt: Date.now(),
      config: state.config,
      timeline: state.timeline,
      clocks: state.clocks,
      orientation: state.orientation,
    };
    storage.setItem(SAVED_BOT_GAME_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function loadSavedBotMatch(opts?: {
  storage?: StorageLike | null;
  hash?: string;
}): SavedBotMatch | null {
  const storage = opts?.storage !== undefined ? opts.storage : getDefaultStorage();
  if (!storage) return null;

  const hash =
    opts?.hash !== undefined
      ? opts.hash
      : typeof window !== 'undefined'
        ? window.location.hash
        : '';

  if (hash && decodeDuelFromHash(hash)) {
    return null;
  }

  try {
    const raw = storage.getItem(SAVED_BOT_GAME_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    const { match, migrated } = migrateSavedBotMatch(parsed);
    if (!match) {
      clearSavedBotMatch(storage);
      return null;
    }

    if (migrated) {
      try {
        storage.setItem(SAVED_BOT_GAME_KEY, JSON.stringify(match));
      } catch {
        // ignore storage quota
      }
    }

    return match;
  } catch {
    clearSavedBotMatch(storage);
    return null;
  }
}
