import type { MoveRecord, SavedGameRecord, Snapshot } from '../types/chess';

const HISTORY_KEY = 'chaos_chess_game_history_v1';
const MAX_HISTORY_ENTRIES = 50;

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

function sanitizeSnapshot(raw: unknown): Snapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Partial<Snapshot>;
  if (typeof s.fen !== 'string' || !s.fen) return null;
  return {
    fen: s.fen,
    traps: Array.isArray(s.traps) ? s.traps : [],
    stasisLock: s.stasisLock ?? null,
    wards: Array.isArray(s.wards) ? s.wards : [],
    lineBarrier: s.lineBarrier ?? null,
    shadowCloak: s.shadowCloak ?? null,
    chosenOne: s.chosenOne ?? null,
    poisonedPieces: Array.isArray(s.poisonedPieces) ? s.poisonedPieces : [],
    lastMove: s.lastMove ?? null,
    moves: Array.isArray(s.moves) ? s.moves : [],
    uciTokens: Array.isArray(s.uciTokens) ? s.uciTokens : [],
    events: Array.isArray(s.events) ? s.events : [],
  };
}

function sanitizeRecord(raw: unknown): SavedGameRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<SavedGameRecord>;
  if (
    typeof r.id !== 'string' ||
    !r.id ||
    !r.config ||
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

  return {
    id: r.id,
    playedAt: typeof r.playedAt === 'number' ? r.playedAt : Date.now(),
    mode: r.mode === 'local' || r.mode === 'link' || r.mode === 'p2p' ? r.mode : 'bot',
    botId: typeof r.botId === 'string' ? r.botId : undefined,
    opponentName: typeof r.opponentName === 'string' ? r.opponentName : 'Opponent',
    opponentSub: typeof r.opponentSub === 'string' ? r.opponentSub : undefined,
    playerColor: r.playerColor === 'b' ? 'b' : 'w',
    outcome:
      r.outcome === 'win' || r.outcome === 'loss' || r.outcome === 'draw' ? r.outcome : 'finished',
    resultLabel: typeof r.resultLabel === 'string' ? r.resultLabel : 'Match complete',
    moveCount: typeof r.moveCount === 'number' ? r.moveCount : latestMoves.length,
    tilesTriggered: typeof r.tilesTriggered === 'number' ? r.tilesTriggered : 0,
    cardsEnabled: Boolean(r.cardsEnabled),
    cardCount: typeof r.cardCount === 'number' ? r.cardCount : 0,
    cardVisibility: r.cardVisibility === 'revealed' ? 'revealed' : 'hidden',
    timeControl: r.timeControl ?? 'untimed',
    pgn: typeof r.pgn === 'string' ? r.pgn : buildPgnFromMoves(latestMoves),
    config: r.config,
    timeline,
  };
}

export function loadGameHistory(): SavedGameRecord[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const cleaned: SavedGameRecord[] = [];
    for (const item of parsed) {
      const rec = sanitizeRecord(item);
      if (rec) cleaned.push(rec);
    }
    return cleaned.slice(0, MAX_HISTORY_ENTRIES);
  } catch {
    return [];
  }
}

export function saveGameHistory(records: SavedGameRecord[]): SavedGameRecord[] {
  let trimmed = records.slice(0, MAX_HISTORY_ENTRIES);
  while (trimmed.length >= 0) {
    try {
      localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
      return trimmed;
    } catch {
      if (trimmed.length <= 1) {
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
  record: SavedGameRecord
): SavedGameRecord[] {
  const deduped = prev.filter((item) => item.id !== record.id);
  const next = [record, ...deduped].slice(0, MAX_HISTORY_ENTRIES);
  return saveGameHistory(next);
}

export function deleteGameHistoryEntry(
  prev: SavedGameRecord[],
  id: string
): SavedGameRecord[] {
  const next = prev.filter((item) => item.id !== id);
  return saveGameHistory(next);
}

export function clearGameHistory(): SavedGameRecord[] {
  try {
    localStorage.removeItem(HISTORY_KEY);
  } catch {
    // ignore storage errors
  }
  return [];
}
