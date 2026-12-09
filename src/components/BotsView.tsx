import React, { useState } from 'react';
import type { Color } from 'chess.js';
import { Check } from 'lucide-react';
import { BOT_PROFILES } from '../engine/chessEngine';
import { TIME_CONTROLS, type BotProfile, type TimeControlId } from '../types/chess';
import type { PlayerStats } from '../utils/stats';
import { BotEmblem } from './BotEmblem';

interface BotsViewProps {
  selectedBotId: string;
  cardsEnabled: boolean;
  timeControl: TimeControlId;
  stats: PlayerStats;
  onStartBotMatch: (
    botId: string,
    playerColor: Color,
    withCards: boolean,
    timeControl: TimeControlId
  ) => void;
}

function openingLabel(bookMaxPly: number): string {
  if (bookMaxPly <= 2) return 'Intuitive openings';
  if (bookMaxPly <= 4) return 'Basic openings';
  if (bookMaxPly <= 8) return 'Club openings';
  if (bookMaxPly <= 10) return 'Sharp repertoire';
  if (bookMaxPly <= 12) return 'Master repertoire';
  return 'Complete repertoire';
}

const CLOCK_IDS: TimeControlId[] = ['untimed', '3+2', '5+0', '10+0'];

export const BotsView: React.FC<BotsViewProps> = ({
  selectedBotId,
  cardsEnabled,
  timeControl,
  stats,
  onStartBotMatch,
}) => {
  const [playAs, setPlayAs] = useState<Color>('w');
  const [useCards, setUseCards] = useState<boolean>(cardsEnabled);
  const [clockId, setClockId] = useState<TimeControlId>(timeControl);

  const defeatedCount = BOT_PROFILES.filter((b) => {
    const rec = stats.defeatedBots[b.id];
    return Boolean(rec && (rec.classic || rec.chaos));
  }).length;

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-8">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-7 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Opponents of the Board
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Climb six calibrated ELO tiers—from The Initiate to the floating white-gloved{' '}
            <span className="text-slate-900 dark:text-slate-100 font-medium">Game Master</span> who
            arms Chaos Chess’s mystery tiles. Everything runs 100% locally offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            <button
              type="button"
              onClick={() => setPlayAs('w')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                playAs === 'w'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              White
            </button>
            <button
              type="button"
              onClick={() => setPlayAs('b')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                playAs === 'b'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Black
            </button>
          </div>

          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {CLOCK_IDS.map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => setClockId(cid)}
                className={`px-2.5 py-1.5 font-mono text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  clockId === cid
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
                title={TIME_CONTROLS[cid].label}
              >
                {cid === 'untimed' ? 'Untimed' : cid}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setUseCards((v) => !v)}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              useCards
                ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            {useCards ? 'Tile Effects: On' : 'Classic Rules'}
          </button>
        </div>
      </div>

      {/* Personal Offline Record Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-4 py-3 text-xs text-slate-600 dark:text-slate-300">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="font-semibold text-slate-900 dark:text-slate-100">Your Record</span>
          <span className="font-mono">
            {stats.wins}W – {stats.losses}L – {stats.draws}D
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>
            Streak <strong className="font-mono text-slate-900 dark:text-slate-100">{stats.currentStreak}</strong>
            {stats.bestStreak > 0 && (
              <span className="text-slate-500 dark:text-slate-400"> (best {stats.bestStreak})</span>
            )}
          </span>
          <span className="text-slate-400" aria-hidden="true">·</span>
          <span>
            Tiles triggered <strong className="font-mono text-slate-900 dark:text-slate-100">{stats.tilesTriggered}</strong>
          </span>
        </div>

        <span className="font-mono text-xs text-[#0F766E] dark:text-teal-400 font-semibold">
          Ladder {defeatedCount}/{BOT_PROFILES.length} defeated
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {BOT_PROFILES.map((bot: BotProfile) => {
          const isCurrent = bot.id === selectedBotId;
          const isGameMaster = bot.id === 'master-2100';
          const record = stats.defeatedBots[bot.id];

          return (
            <div
              key={bot.id}
              className={`flex flex-col justify-between rounded-xl border p-5 sm:p-6 transition-colors ${
                isGameMaster
                  ? 'bg-slate-50 dark:bg-[#171C26] border-slate-400 dark:border-slate-600 shadow-md'
                  : isCurrent
                    ? 'bg-white dark:bg-[#151921] border-[#0F766E] dark:border-teal-500/70'
                    : 'bg-white dark:bg-[#151921] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start gap-3.5">
                  <div
                    className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 ${
                      isGameMaster
                        ? 'bg-slate-900 border-slate-700'
                        : 'bg-slate-100 dark:bg-[#1E2430] border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <BotEmblem
                      botId={bot.id}
                      className={`w-9 h-9 ${isGameMaster ? 'animate-master-hand-idle' : ''}`}
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline justify-between gap-2">
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {bot.name}
                      </h2>
                      <span className="font-mono text-xs font-semibold text-[#0F766E] dark:text-teal-400 shrink-0">
                        {bot.elo} ELO
                      </span>
                    </div>

                    <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                      <span>{bot.tier}</span>
                      <span aria-hidden="true">·</span>
                      <span>{bot.quiescence ? 'Tactical search' : 'Surface search'}</span>
                    </div>
                  </div>
                </div>

                <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {bot.description}
                </p>

                {/* Defeat checklist status */}
                <div className="mt-3.5 flex items-center gap-3 text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 ${
                      record?.classic
                        ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {record?.classic && <Check className="w-3 h-3" />}
                    <span>Classic {record?.classic ? 'beaten' : 'unbeaten'}</span>
                  </span>
                  <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      record?.chaos
                        ? 'text-teal-600 dark:text-teal-400 font-medium'
                        : 'text-slate-400 dark:text-slate-500'
                    }`}
                  >
                    {record?.chaos && <Check className="w-3 h-3" />}
                    <span>Chaos {record?.chaos ? 'beaten' : 'unbeaten'}</span>
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {openingLabel(bot.bookMaxPly)}
                </span>
                <button
                  type="button"
                  onClick={() => onStartBotMatch(bot.id, playAs, useCards, clockId)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium transition-opacity whitespace-nowrap cursor-pointer ${
                    isGameMaster
                      ? 'bg-[#0F766E] text-white hover:bg-[#0D655E]'
                      : 'bg-[#111418] dark:bg-slate-100 text-white dark:text-[#111418] hover:opacity-90'
                  }`}
                >
                  {isGameMaster ? 'Challenge Game Master' : `Play ${bot.name}`}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          Tile-aware offline engine
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Chaos Chess’s built-in engine combines PeSTO tapered evaluation, alpha-beta pruning,
          quiescence capture search, and an ECO opening book. On Revealed boards, stronger bots
          actively chase Boons and sidestep Hazards—while Hidden mystery tiles remain genuinely
          unknown to both sides.
        </p>
      </div>
    </section>
  );
};
