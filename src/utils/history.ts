import type { MoveRecord, SavedGameRecord, Snapshot, TimeControlId } from '../types/chess';
import {
  getDefaultStorage,
  isValidTimeControlId,
  sanitizeMatchConfig,
  sanitizeSnapshot,
  type StorageLike,
} from './storage';

export const HISTORY_KEY = 'chaos_chess_game_history_v1';
export const HISTORY_SCHEMA_VERSION = 2;
export const MAX_HISTORY_ENTRIES = 50;

export interface StoredGameHistoryV2 {
  v: number;
  records: SavedGameRecord[];
}

export function buildPgnFromMoves(moves: MoveRecord[]): string {
  const lines: string[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    const moveNum = Math.floor(i / 2) + 1;
    const w = moves[i]?.san ?? '';
    const b = moves[i + 1]?.san;
    lines.push(b ? `${moveNum}. ${w} ${b}` : `${moveNum}. ${w}`);
  }
  return lines.join(' ');
}

function sanitizeRecord(raw: unknown): SavedGameRecord | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<SavedGameRecord>;
  if (
    typeof r.id !== 'string' ||
    !r.id.trim() ||
    !Array.isArray(r.timeline) ||
    r.timeline.length === 0
  ) {
    return null;
  }

  const timeline: Snapshot[] = [];
  for (const snap of r.timeline) {
    const clean = sanitizeSnapshot(snap);
    if (!clean) return null;
    timeline.push(clean);
  }

  const latestMoves = timeline[timeline.length - 1].moves;
  const mode = r.mode === 'local' || r.mode === 'link' || r.mode === 'p2p' ? r.mode : 'bot';
  const sanitizedConfig = sanitizeMatchConfig(r.config, mode);
  const timeControl: TimeControlId = isValidTimeControlId(r.timeControl)
    ? r.timeControl
    : sanitizedConfig.timeControl;

  const playedAt =
    typeof r.playedAt === 'number' && Number.isFinite(r.playedAt) && r.playedAt > 0
      ? r.playedAt
      : Date.now();

  const moveCount =
    typeof r.moveCount === 'number' && Number.isFinite(r.moveCount) && r.moveCount >= 0
      ? Math.floor(r.moveCount)
      : latestMoves.length;

  const tilesTriggered =
    typeof r.tilesTriggered === 'number' && Number.isFinite(r.tilesTriggered) && r.tilesTriggered >= 0
      ? Math.floor(r.tilesTriggered)
      : timeline[timeline.length - 1].events.length;

  const cardCount =
    typeof r.cardCount === 'number' && Number.isFinite(r.cardCount) && r.cardCount >= 0
      ? Math.min(16, Math.floor(r.cardCount))
      : sanitizedConfig.cardsEnabled
        ? sanitizedConfig.cardCount
        : 0;

  return {
    id: r.id,
    playedAt,
    mode,
    botId: typeof r.botId === 'string' && r.botId ? r.botId : undefined,
    opponentName: typeof r.opponentName === 'string' && r.opponentName ? r.opponentName : 'Opponent',
    opponentSub: typeof r.opponentSub === 'string' ? r.opponentSub : undefined,
    playerColor: r.playerColor === 'b' ? 'b' : 'w',
    outcome:
      r.outcome === 'win' || r.outcome === 'loss' || r.outcome === 'draw' ? r.outcome : 'finished',
    resultLabel:
      typeof r.resultLabel === 'string' && r.resultLabel ? r.resultLabel : 'Match complete',
    moveCount,
    tilesTriggered,
    cardsEnabled: typeof r.cardsEnabled === 'boolean' ? r.cardsEnabled : sanitizedConfig.cardsEnabled,
    cardCount,
    cardVisibility: r.cardVisibility === 'revealed' ? 'revealed' : 'hidden',
    timeControl,
    pgn: typeof r.pgn === 'string' && r.pgn ? r.pgn : buildPgnFromMoves(latestMoves),
    config: sanitizedConfig,
    timeline,
  };
}

/**
 * Explicit data-version migration for Game History:
 * - v1: raw `SavedGameRecord[]` array -> `{ v: 2, records }`
 * - v2: `{ v: 2, records: SavedGameRecord[] }`
 * - Salvages all valid entries while cleanly dropping any entry with corrupt FENs or broken timelines
 */
export function migrateGameHistory(raw: unknown): {
  records: SavedGameRecord[];
  migrated: boolean;
  droppedCount: number;
} {
  let rawItems: unknown[] = [];
  let migrated = false;

  if (Array.isArray(raw)) {
    // v1 raw array release format
    rawItems = raw;
    migrated = true;
  } else if (raw && typeof raw === 'object') {
    const env = raw as Partial<StoredGameHistoryV2>;
    if (Array.isArray(env.records)) {
      rawItems = env.records;
      migrated = env.v !== HISTORY_SCHEMA_VERSION;
    } else {
      return { records: [], migrated: true, droppedCount: 0 };
    }
  } else {
    return { records: [], migrated: true, droppedCount: 0 };
  }

  const cleaned: SavedGameRecord[] = [];
  const seenIds = new Set<string>();
  let droppedCount = 0;

  for (const item of rawItems) {
    const rec = sanitizeRecord(item);
    if (!rec || seenIds.has(rec.id)) {
      droppedCount++;
      continue;
    }
    seenIds.add(rec.id);
    cleaned.push(rec);
    if (cleaned.length >= MAX_HISTORY_ENTRIES) break;
  }

  return {
    records: cleaned,
    migrated: migrated || droppedCount > 0,
    droppedCount,
  };
}

export function loadGameHistory(storage: StorageLike | null = getDefaultStorage()): SavedGameRecord[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    const { records, migrated } = migrateGameHistory(parsed);
    if (migrated) {
      saveGameHistory(records, storage);
    }
    return records;
  } catch {
    return [];
  }
}

export function saveGameHistory(
  records: SavedGameRecord[],
  storage: StorageLike | null = getDefaultStorage()
): SavedGameRecord[] {
  let trimmed = records.slice(0, MAX_HISTORY_ENTRIES);
  if (!storage) return trimmed;

  while (trimmed.length >= 0) {
    try {
      const payload: StoredGameHistoryV2 = {
        v: HISTORY_SCHEMA_VERSION,
        records: trimmed,
      };
      storage.setItem(HISTORY_KEY, JSON.stringify(payload));
      return trimmed;
    } catch {
      if (trimmed.length === 0) {
        return trimmed;
      }
      // Automatically prune oldest archived games if localStorage nears quota
      trimmed = trimmed.slice(0, trimmed.length - 1);
    }
  }
  return trimmed;
}

export function appendGameHistory(
  prev: SavedGameRecord[],
  record: SavedGameRecord,
  storage: StorageLike | null = getDefaultStorage()
): SavedGameRecord[] {
  const deduped = prev.filter((item) => item.id !== record.id);
  const next = [record, ...deduped].slice(0, MAX_HISTORY_ENTRIES);
  return saveGameHistory(next, storage);
}

export function deleteGameHistoryEntry(
  prev: SavedGameRecord[],
  id: string,
  storage: StorageLike | null = getDefaultStorage()
): SavedGameRecord[] {
  const next = prev.filter((item) => item.id !== id);
  return saveGameHistory(next, storage);
}

export function clearGameHistory(storage: StorageLike | null = getDefaultStorage()): SavedGameRecord[] {
  if (storage) {
    try {
      storage.removeItem(HISTORY_KEY);
    } catch {
      // ignore storage errors
    }
  }
  return [];
}
