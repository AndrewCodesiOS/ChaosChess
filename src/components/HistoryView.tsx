import React, { useMemo, useState } from 'react';
import { Check, Copy, Flame, Play, Trash2, Users } from 'lucide-react';
import { BOT_PROFILES } from '../engine/chessEngine';
import type { PieceStyleId, SavedGameRecord } from '../types/chess';
import { getDailyStreakStatus, type PlayerStats } from '../utils/stats';
import { BotEmblem } from './BotEmblem';
import { ChessPiece } from './ChessPiece';

type HistoryFilter = 'all' | 'win' | 'loss' | 'draw' | 'chaos';

interface HistoryViewProps {
  stats: PlayerStats;
  history: SavedGameRecord[];
  pieceStyle: PieceStyleId;
  onReviewGame: (record: SavedGameRecord) => void;
  onDeleteGame: (id: string) => void;
  onClearHistory: () => void;
  onResetStats: () => void;
  onGoToBoard: () => void;
}

function formatPlayedDate(timestamp: number): string {
  const diffMs = Date.now() - timestamp;
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  try {
    return new Date(timestamp).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '';
  }
}

function modeShortLabel(record: SavedGameRecord): string {
  if (record.mode === 'bot') return record.playerColor === 'w' ? 'As White' : 'As Black';
  if (record.mode === 'local') return 'Pass & Play';
  if (record.mode === 'link') return 'Link Duel';
  return 'Live Match';
}

export const HistoryView: React.FC<HistoryViewProps> = ({
  stats,
  history,
  pieceStyle,
  onReviewGame,
  onDeleteGame,
  onClearHistory,
  onResetStats,
  onGoToBoard,
}) => {
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [confirmResetStats, setConfirmResetStats] = useState(false);

  const defeatedCount = useMemo(
    () =>
      BOT_PROFILES.filter((b) => {
        const rec = stats.defeatedBots[b.id];
        return Boolean(rec && (rec.classic || rec.chaos));
      }).length,
    [stats.defeatedBots]
  );

  const winRate =
    stats.gamesPlayed > 0 ? Math.round((stats.wins / stats.gamesPlayed) * 100) : null;

  const dailyStreak = useMemo(() => getDailyStreakStatus(stats), [stats]);
  const hasAnyStats =
    stats.gamesPlayed > 0 || stats.dailyStreak > 0 || stats.bestDailyStreak > 0;

  const filteredHistory = useMemo(() => {
    return history.filter((item) => {
      if (filter === 'all') return true;
      if (filter === 'chaos') return item.cardsEnabled;
      return item.outcome === filter;
    });
  }, [filter, history]);

  const handleCopyPgn = async (record: SavedGameRecord) => {
    if (!record.pgn) return;
    try {
      await navigator.clipboard.writeText(record.pgn);
      setCopiedId(record.id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === record.id ? null : curr));
      }, 1800);
    } catch {
      // ignore clipboard denial
    }
  };

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="max-w-xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Stats &amp; Game History
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Track your record and load any finished match back onto the board to review moves and tile effects.
          </p>
        </div>

        {hasAnyStats && (
          <div className="flex items-center gap-2 shrink-0">
            {confirmResetStats ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-slate-500 dark:text-slate-400">Reset stats?</span>
                <button
                  type="button"
                  onClick={() => {
                    onResetStats();
                    setConfirmResetStats(false);
                  }}
                  className="px-2.5 py-1 rounded-md bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer"
                >
                  Confirm
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmResetStats(false)}
                  className="px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmResetStats(true)}
                className="text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 cursor-pointer"
              >
                Reset stats
              </button>
            )}
          </div>
        )}
      </div>

      {/* 5-Column Tabular Player Stats Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bot Record</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {stats.wins}W – {stats.losses}L – {stats.draws}D
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {winRate !== null
              ? `${winRate}% win rate · ${stats.gamesPlayed} ${stats.gamesPlayed === 1 ? 'game' : 'games'}`
              : 'No bot games finished yet'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
          <div className="flex items-center justify-between gap-1">
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Daily Streak</p>
            <Flame
              className={`w-3.5 h-3.5 shrink-0 ${
                dailyStreak.completedToday
                  ? 'text-amber-500 dark:text-amber-400'
                  : dailyStreak.atRisk
                    ? 'text-amber-500/70 dark:text-amber-400/70'
                    : 'text-slate-300 dark:text-slate-600'
              }`}
            />
          </div>
          <p
            className={`mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums ${
              dailyStreak.activeStreak > 0
                ? 'text-amber-600 dark:text-amber-400'
                : 'text-slate-900 dark:text-slate-50'
            }`}
          >
            {dailyStreak.activeStreak} {dailyStreak.activeStreak === 1 ? 'day' : 'days'}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {dailyStreak.completedToday
              ? `Active today · Best ${dailyStreak.bestStreak}d`
              : dailyStreak.atRisk
                ? `Finish a game today · Best ${dailyStreak.bestStreak}d`
                : dailyStreak.bestStreak > 0
                  ? `Finish a full game · Best ${dailyStreak.bestStreak}d`
                  : 'Complete a full game to start'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Win Streak</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-[#0F766E] dark:text-teal-400">
            {stats.currentStreak}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Best streak {stats.bestStreak} · {stats.totalMovesPlayed} moves played
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Bots Beaten</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {defeatedCount}/{BOT_PROFILES.length}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {stats.classicWins} classic · {stats.chaosWins} chaos wins
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Chaos Activity</p>
          <p className="mt-1.5 font-mono text-xl sm:text-2xl font-semibold tabular-nums text-slate-900 dark:text-slate-50">
            {stats.tilesTriggered}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            Tiles triggered · {stats.piecesCaptured} captures
          </p>
        </div>
      </div>

      {/* Compact 6-Bot Mastery Strip */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Bot Mastery
          </h2>
          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
            {defeatedCount} of {BOT_PROFILES.length} defeated
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {BOT_PROFILES.map((bot) => {
            const rec = stats.defeatedBots[bot.id];
            const beaten = Boolean(rec && (rec.classic || rec.chaos));
            const isGM = bot.id === 'master-2100';
            return (
              <div
                key={bot.id}
                className={`rounded-lg border px-2.5 py-2.5 transition-colors ${
                  beaten
                    ? 'border-[#0F766E]/40 bg-teal-50/35 dark:bg-teal-950/20'
                    : 'border-slate-200/80 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/30'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <div
                    className={`w-7 h-7 rounded-md border flex items-center justify-center shrink-0 ${
                      isGM
                        ? 'bg-slate-900 border-slate-700'
                        : 'bg-white dark:bg-[#1E2430] border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <BotEmblem botId={bot.id} className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {bot.name}
                    </p>
                    <p className="font-mono text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {bot.elo}
                    </p>
                  </div>
                </div>
                <div className="mt-2 pt-1.5 border-t border-slate-200/70 dark:border-slate-800 flex items-center gap-1.5 text-[11px]">
                  <span
                    className={
                      rec?.classic
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {rec?.classic ? 'Classic ✓' : 'Classic'}
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                    ·
                  </span>
                  <span
                    className={
                      rec?.chaos
                        ? 'text-[#0F766E] dark:text-teal-400 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }
                  >
                    {rec?.chaos ? 'Chaos ✓' : 'Chaos'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Saved Game History List */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50">
              Saved Matches
            </h2>
            <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
              {history.length} logged
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'win', label: 'Wins' },
                  { id: 'loss', label: 'Losses' },
                  { id: 'draw', label: 'Draws' },
                  { id: 'chaos', label: 'Chaos' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    filter === tab.id
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {history.length > 0 && (
              <div className="flex items-center gap-1.5">
                {confirmClearHistory ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        onClearHistory();
                        setConfirmClearHistory(false);
                      }}
                      className="px-2.5 py-1.5 rounded-md bg-rose-600 hover:bg-rose-700 text-xs font-medium text-white cursor-pointer whitespace-nowrap"
                    >
                      Clear all
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClearHistory(false)}
                      className="px-2.5 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      Cancel
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClearHistory(true)}
                    className="px-2.5 py-1.5 rounded-md text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 cursor-pointer whitespace-nowrap"
                  >
                    Clear history
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {history.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 bg-white/70 dark:bg-[#151921]/70 px-6 py-10 text-center">
            <div className="w-12 h-12 mx-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#1E2430] flex items-center justify-center">
              <ChessPiece type="k" color="w" styleId={pieceStyle} className="w-8 h-8" />
            </div>
            <h3 className="mt-3 font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
              No finished matches saved yet
            </h3>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Every completed game against a bot or second player is saved here automatically so you can step through moves and tile triggers anytime.
            </p>
            <button
              type="button"
              onClick={onGoToBoard}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-sm font-medium text-white transition-colors cursor-pointer"
            >
              Return to Board
            </button>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-6 py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No saved matches match this filter.
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredHistory.map((record) => {
              const fullMoves = Math.max(1, Math.ceil(record.moveCount / 2));
              const isGM = record.botId === 'master-2100';
              const outcomeText =
                record.outcome === 'win'
                  ? 'Win'
                  : record.outcome === 'loss'
                    ? 'Loss'
                    : record.outcome === 'draw'
                      ? 'Draw'
                      : 'Complete';
              const outcomeClass =
                record.outcome === 'win'
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : record.outcome === 'loss'
                    ? 'text-rose-600 dark:text-rose-400'
                    : record.outcome === 'draw'
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-slate-600 dark:text-slate-300';

              return (
                <div
                  key={record.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:border-slate-300 dark:hover:border-slate-700 transition-colors"
                >
                  <div className="flex items-start sm:items-center gap-3.5 min-w-0">
                    <div
                      className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
                        isGM
                          ? 'bg-slate-900 border-slate-700'
                          : 'bg-slate-100 dark:bg-[#1E2430] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {record.mode === 'bot' && record.botId ? (
                        <BotEmblem botId={record.botId} className="w-7 h-7" />
                      ) : (
                        <Users className="w-5 h-5 text-slate-600 dark:text-slate-300" />
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className={`text-xs font-semibold uppercase tracking-wider ${outcomeClass}`}>
                          {outcomeText}
                        </span>
                        <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                          ·
                        </span>
                        <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {record.opponentName}
                        </h3>
                        {record.opponentSub && (
                          <span className="font-mono text-xs tabular-nums text-slate-500 dark:text-slate-400">
                            {record.opponentSub}
                          </span>
                        )}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="text-slate-700 dark:text-slate-300">
                          {record.resultLabel}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {fullMoves} {fullMoves === 1 ? 'move' : 'moves'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {record.cardsEnabled
                            ? `Chaos (${record.tilesTriggered} ${record.tilesTriggered === 1 ? 'tile' : 'tiles'})`
                            : 'Classic'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{modeShortLabel(record)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatPlayedDate(record.playedAt)}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onReviewGame(record)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-xs font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Review</span>
                    </button>

                    {record.pgn && (
                      <button
                        type="button"
                        onClick={() => handleCopyPgn(record)}
                        title="Copy PGN"
                        aria-label="Copy PGN"
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        {copiedId === record.id ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>PGN</span>
                          </>
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteGame(record.id)}
                      title="Delete saved game"
                      aria-label="Delete saved game"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-300 dark:hover:border-rose-800 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
