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

const STATS_KEY = 'chaos_chess_stats_v1';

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

export function loadPlayerStats(): PlayerStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...EMPTY_STATS, defeatedBots: {} };
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      gamesPlayed: Number(parsed.gamesPlayed) || 0,
      wins: Number(parsed.wins) || 0,
      losses: Number(parsed.losses) || 0,
      draws: Number(parsed.draws) || 0,
      currentStreak: Number(parsed.currentStreak) || 0,
      bestStreak: Number(parsed.bestStreak) || 0,
      tilesTriggered: Number(parsed.tilesTriggered) || 0,
      classicWins: Number(parsed.classicWins) || 0,
      chaosWins: Number(parsed.chaosWins) || 0,
      totalMovesPlayed: Number(parsed.totalMovesPlayed) || 0,
      piecesCaptured: Number(parsed.piecesCaptured) || 0,
      defeatedBots:
        parsed.defeatedBots && typeof parsed.defeatedBots === 'object' ? parsed.defeatedBots : {},
    };
  } catch {
    return { ...EMPTY_STATS, defeatedBots: {} };
  }
}

export function savePlayerStats(stats: PlayerStats): void {
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore storage quota
  }
}

export function resetPlayerStats(): PlayerStats {
  const fresh: PlayerStats = { ...EMPTY_STATS, defeatedBots: {} };
  savePlayerStats(fresh);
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
  }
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
    totalMovesPlayed: prev.totalMovesPlayed + (params.playerMoves ?? 0),
    piecesCaptured: prev.piecesCaptured + (params.playerCaptures ?? 0),
    defeatedBots: nextDefeated,
  };
  savePlayerStats(updated);
  return updated;
}

export function applyTileTriggerToStats(prev: PlayerStats): PlayerStats {
  const updated: PlayerStats = {
    ...prev,
    tilesTriggered: prev.tilesTriggered + 1,
  };
  savePlayerStats(updated);
  return updated;
}

