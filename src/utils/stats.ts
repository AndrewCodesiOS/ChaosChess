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
  dailyStreak: number;
  bestDailyStreak: number;
  lastCompletedDay: string | null;
  tilesTriggered: number;
  classicWins: number;
  chaosWins: number;
  totalMovesPlayed: number;
  piecesCaptured: number;
  defeatedBots: Record<string, BotWinRecord>;
}

export type DailyStreakTransition = 'started' | 'extended' | 'maintained';

export interface DailyStreakStatus {
  activeStreak: number;
  bestStreak: number;
  completedToday: boolean;
  atRisk: boolean;
  lastCompletedDay: string | null;
}

export interface DailyStreakAdvance {
  dailyStreak: number;
  bestDailyStreak: number;
  lastCompletedDay: string;
  transition: DailyStreakTransition;
  isNewBest: boolean;
}

export interface StoredPlayerStats extends PlayerStats {
  v: number;
}

export const STATS_KEY = 'chaos_chess_stats_v1';
export const STATS_SCHEMA_VERSION = 3;

const EMPTY_STATS: PlayerStats = {
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  draws: 0,
  currentStreak: 0,
  bestStreak: 0,
  dailyStreak: 0,
  bestDailyStreak: 0,
  lastCompletedDay: null,
  tilesTriggered: 0,
  classicWins: 0,
  chaosWins: 0,
  totalMovesPlayed: 0,
  piecesCaptured: 0,
  defeatedBots: {},
};

const DAY_KEY_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86_400_000;

export function toLocalDayKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function sanitizeDayKey(val: unknown): string | null {
  if (typeof val !== 'string') return null;
  const match = DAY_KEY_RE.exec(val.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function calendarDayDiff(fromDayKey: string, toDayKey: string): number {
  const fromMatch = DAY_KEY_RE.exec(fromDayKey);
  const toMatch = DAY_KEY_RE.exec(toDayKey);
  if (!fromMatch || !toMatch) return 0;
  const fromUtc = Date.UTC(Number(fromMatch[1]), Number(fromMatch[2]) - 1, Number(fromMatch[3]));
  const toUtc = Date.UTC(Number(toMatch[1]), Number(toMatch[2]) - 1, Number(toMatch[3]));
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export function getDailyStreakStatus(
  stats: PlayerStats,
  now: Date = new Date()
): DailyStreakStatus {
  const today = toLocalDayKey(now);
  if (!stats.lastCompletedDay || stats.dailyStreak <= 0) {
    return {
      activeStreak: 0,
      bestStreak: stats.bestDailyStreak,
      completedToday: false,
      atRisk: false,
      lastCompletedDay: stats.lastCompletedDay,
    };
  }

  const diff = calendarDayDiff(stats.lastCompletedDay, today);
  const bestStreak = Math.max(stats.bestDailyStreak, stats.dailyStreak);

  if (diff <= 0) {
    return {
      activeStreak: stats.dailyStreak,
      bestStreak,
      completedToday: true,
      atRisk: false,
      lastCompletedDay: stats.lastCompletedDay,
    };
  }

  if (diff === 1) {
    return {
      activeStreak: stats.dailyStreak,
      bestStreak,
      completedToday: false,
      atRisk: true,
      lastCompletedDay: stats.lastCompletedDay,
    };
  }

  return {
    activeStreak: 0,
    bestStreak,
    completedToday: false,
    atRisk: false,
    lastCompletedDay: stats.lastCompletedDay,
  };
}

export function computeNextDailyStreak(
  prev: PlayerStats,
  now: Date = new Date()
): DailyStreakAdvance {
  const today = toLocalDayKey(now);

  if (!prev.lastCompletedDay || prev.dailyStreak <= 0) {
    const next = 1;
    const best = Math.max(prev.bestDailyStreak, next);
    return {
      dailyStreak: next,
      bestDailyStreak: best,
      lastCompletedDay: today,
      transition: 'started',
      isNewBest: best > prev.bestDailyStreak,
    };
  }

  const diff = calendarDayDiff(prev.lastCompletedDay, today);

  if (diff === 0) {
    const next = Math.max(1, prev.dailyStreak);
    const best = Math.max(prev.bestDailyStreak, next);
    return {
      dailyStreak: next,
      bestDailyStreak: best,
      lastCompletedDay: today,
      transition: 'maintained',
      isNewBest: false,
    };
  }

  if (diff === 1) {
    const next = prev.dailyStreak + 1;
    const best = Math.max(prev.bestDailyStreak, next);
    return {
      dailyStreak: next,
      bestDailyStreak: best,
      lastCompletedDay: today,
      transition: 'extended',
      isNewBest: best > prev.bestDailyStreak,
    };
  }

  if (diff < 0) {
    // Device clock moved backward: preserve existing streak safely
    const next = Math.max(1, prev.dailyStreak);
    const best = Math.max(prev.bestDailyStreak, next);
    return {
      dailyStreak: next,
      bestDailyStreak: best,
      lastCompletedDay: prev.lastCompletedDay,
      transition: 'maintained',
      isNewBest: false,
    };
  }

  // Missed one or more calendar days: restart daily streak at 1
  const next = 1;
  const best = Math.max(prev.bestDailyStreak, next);
  return {
    dailyStreak: next,
    bestDailyStreak: best,
    lastCompletedDay: today,
    transition: 'started',
    isNewBest: best > prev.bestDailyStreak,
  };
}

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
 * - v1 / unversioned payloads (missing v, missing newer counters, or boolean defeatedBots) -> v3
 * - v2 payloads (missing dailyStreak / bestDailyStreak / lastCompletedDay) -> v3
 * - Clamps negative/NaN/Infinity numbers to 0
 * - Enforces streak, daily streak, and total-games invariants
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

  const rawLastCompletedDay = sanitizeDayKey(parsed.lastCompletedDay);
  const dailyStreak = rawLastCompletedDay ? sanitizeNonNegInt(parsed.dailyStreak) : 0;
  const lastCompletedDay = dailyStreak > 0 ? rawLastCompletedDay : null;
  const bestDailyStreak = Math.max(sanitizeNonNegInt(parsed.bestDailyStreak), dailyStreak);

  const stats: PlayerStats = {
    gamesPlayed,
    wins,
    losses,
    draws,
    currentStreak,
    bestStreak,
    dailyStreak,
    bestDailyStreak,
    lastCompletedDay,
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
    playedToCompletion?: boolean;
    now?: Date;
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

  const dailyUpdate = params.playedToCompletion
    ? computeNextDailyStreak(prev, params.now)
    : null;

  const updated: PlayerStats = {
    ...prev,
    gamesPlayed: prev.gamesPlayed + 1,
    wins: prev.wins + (params.outcome === 'win' ? 1 : 0),
    losses: prev.losses + (params.outcome === 'loss' ? 1 : 0),
    draws: prev.draws + (params.outcome === 'draw' ? 1 : 0),
    currentStreak: nextStreak,
    bestStreak: nextBest,
    dailyStreak: dailyUpdate ? dailyUpdate.dailyStreak : prev.dailyStreak,
    bestDailyStreak: dailyUpdate ? dailyUpdate.bestDailyStreak : prev.bestDailyStreak,
    lastCompletedDay: dailyUpdate ? dailyUpdate.lastCompletedDay : prev.lastCompletedDay,
    classicWins: prev.classicWins + (params.outcome === 'win' && !params.isChaos ? 1 : 0),
    chaosWins: prev.chaosWins + (params.outcome === 'win' && params.isChaos ? 1 : 0),
    totalMovesPlayed: prev.totalMovesPlayed + Math.max(0, params.playerMoves ?? 0),
    piecesCaptured: prev.piecesCaptured + Math.max(0, params.playerCaptures ?? 0),
    defeatedBots: nextDefeated,
  };
  savePlayerStats(updated, storage);
  return updated;
}

export function recordDailyStreakCompletion(
  prev: PlayerStats,
  now: Date = new Date(),
  storage: StorageLike | null = getDefaultStorage()
): PlayerStats {
  const nextDaily = computeNextDailyStreak(prev, now);
  const updated: PlayerStats = {
    ...prev,
    dailyStreak: nextDaily.dailyStreak,
    bestDailyStreak: nextDaily.bestDailyStreak,
    lastCompletedDay: nextDaily.lastCompletedDay,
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
