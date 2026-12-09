import { getDefaultStorage, type StorageLike } from './storage';

export interface BotWinRecord {
  classic: boolean;
  chaos: boolean;
}

export interface PlayerStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  draws: number;
  currentStreak: number;
  bestStreak: number;
  tilesTriggered: number;
  classicWins: number;
  chaosWins: number;
  totalMovesPlayed: number;
  piecesCaptured: number;
  defeatedBots: Record<string, BotWinRecord>;
}

export interface StoredPlayerStats extends PlayerStats {
  v: number;
}

export const STATS_KEY = 'chaos_chess_stats_v1';
export const STATS_SCHEMA_VERSION = 2;

const EMPTY_STATS: PlayerStats = {
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  currentStreak: 0,
  bestStreak: 0,
  tilesTriggered: 0,
  classicWins: 0,
  chaosWins: 0,
  totalMovesPlayed: 0,
  piecesCaptured: 0,
  defeatedBots: {},
};

function sanitizeNonNegInt(val: unknown): number {
  const num = Number(val);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.floor(num);
}

function sanitizeDefeatedBots(raw: unknown): Record<string, BotWinRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const result: Record<string, BotWinRecord> = {};
  for (const [botId, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!botId) continue;
    if (typeof entry === 'boolean') {
      // Legacy release stored simple boolean per bot
      if (entry) result[botId] = { classic: true, chaos: false };
    } else if (entry && typeof entry === 'object') {
      const rec = entry as Partial<BotWinRecord>;
      const classic = Boolean(rec.classic);
      const chaos = Boolean(rec.chaos);
      if (classic || chaos) {
        result[botId] = { classic, chaos };
      }
    }
  }
  return result;
}

/**
 * Explicit data-version migration for player statistics:
 * - v1 / unversioned payloads (missing v, missing newer counters, or boolean defeatedBots) -> v2
 * - Clamps negative/NaN/Infinity numbers to 0
 * - Enforces streak and total-games invariants
 */
export function migratePlayerStats(raw: unknown): { stats: PlayerStats; migrated: boolean } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { stats: { ...EMPTY_STATS, defeatedBots: {} }, migrated: true };
  }

  const parsed = raw as Partial<StoredPlayerStats>;
  const wins = sanitizeNonNegInt(parsed.wins);
  const losses = sanitizeNonNegInt(parsed.losses);
  const draws = sanitizeNonNegInt(parsed.draws);
  const gamesPlayed = Math.max(sanitizeNonNegInt(parsed.gamesPlayed), wins + losses + draws);
  const currentStreak = sanitizeNonNegInt(parsed.currentStreak);
  const bestStreak = Math.max(sanitizeNonNegInt(parsed.bestStreak), currentStreak);

  const stats: PlayerStats = {
    gamesPlayed,
    wins,
    losses,
    draws,
    currentStreak,
    bestStreak,
    tilesTriggered: sanitizeNonNegInt(parsed.tilesTriggered),
    classicWins: sanitizeNonNegInt(parsed.classicWins),
    chaosWins: sanitizeNonNegInt(parsed.chaosWins),
    totalMovesPlayed: sanitizeNonNegInt(parsed.totalMovesPlayed),
    piecesCaptured: sanitizeNonNegInt(parsed.piecesCaptured),
    defeatedBots: sanitizeDefeatedBots(parsed.defeatedBots),
  };

  return {
    stats,
    migrated: parsed.v !== STATS_SCHEMA_VERSION,
  };
}

export function loadPlayerStats(storage: StorageLike | null = getDefaultStorage()): PlayerStats {
  if (!storage) return { ...EMPTY_STATS, defeatedBots: {} };
  try {
    const raw = storage.getItem(STATS_KEY);
    if (!raw) return { ...EMPTY_STATS, defeatedBots: {} };
    const parsed = JSON.parse(raw);
    const { stats, migrated } = migratePlayerStats(parsed);
    if (migrated) {
      savePlayerStats(stats, storage);
    }
    return stats;
  } catch {
    return { ...EMPTY_STATS, defeatedBots: {} };
  }
}

export function savePlayerStats(
  stats: PlayerStats,
  storage: StorageLike | null = getDefaultStorage()
): void {
  if (!storage) return;
  try {
    const payload: StoredPlayerStats = {
      v: STATS_SCHEMA_VERSION,
      ...stats,
    };
    storage.setItem(STATS_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota
  }
}

export function resetPlayerStats(storage: StorageLike | null = getDefaultStorage()): PlayerStats {
  const fresh: PlayerStats = { ...EMPTY_STATS, defeatedBots: {} };
  savePlayerStats(fresh, storage);
  return fresh;
}

export function applyMatchResultToStats(
  prev: PlayerStats,
  params: {
    outcome: 'win' | 'loss' | 'draw';
    botId?: string;
    isChaos: boolean;
    playerMoves?: number;
    playerCaptures?: number;
  },
  storage: StorageLike | null = getDefaultStorage()
): PlayerStats {
  const nextStreak = params.outcome === 'win' ? prev.currentStreak + 1 : 0;
  const nextBest = Math.max(prev.bestStreak, nextStreak);

  const nextDefeated = { ...prev.defeatedBots };
  if (params.outcome === 'win' && params.botId) {
    const existing = nextDefeated[params.botId] ?? { classic: false, chaos: false };
    nextDefeated[params.botId] = {
      classic: existing.classic || !params.isChaos,
      chaos: existing.chaos || params.isChaos,
    };
  }

  const updated: PlayerStats = {
    ...prev,
    gamesPlayed: prev.gamesPlayed + 1,
    wins: prev.wins + (params.outcome === 'win' ? 1 : 0),
    losses: prev.losses + (params.outcome === 'loss' ? 1 : 0),
    draws: prev.draws + (params.outcome === 'draw' ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: nextBest,
    classicWins: prev.classicWins + (params.outcome === 'win' && !params.isChaos ? 1 : 0),
    chaosWins: prev.chaosWins + (params.outcome === 'win' && params.isChaos ? 1 : 0),
    totalMovesPlayed: prev.totalMovesPlayed + Math.max(0, params.playerMoves ?? 0),
    piecesCaptured: prev.piecesCaptured + Math.max(0, params.playerCaptures ?? 0),
    defeatedBots: nextDefeated,
  };
  savePlayerStats(updated, storage);
  return updated;
}

export function applyTileTriggerToStats(
  prev: PlayerStats,
  storage: StorageLike | null = getDefaultStorage()
): PlayerStats {
  const updated: PlayerStats = {
    ...prev,
    tilesTriggered: prev.tilesTriggered + 1,
  };
  savePlayerStats(updated, storage);
  return updated;
}
