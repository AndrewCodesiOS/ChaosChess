import React, { useState } from 'react';
import type { Color } from 'chess.js';
import { BOT_PROFILES } from '../engine/chessEngine';
import type { BotProfile } from '../types/chess';
import { BotEmblem } from './BotEmblem';

interface BotsViewProps {
  selectedBotId: string;
  cardsEnabled: boolean;
  onStartBotMatch: (botId: string, playerColor: Color, withCards: boolean) => void;
}

function openingLabel(bookMaxPly: number): string {
  if (bookMaxPly <= 2) return 'Intuitive openings';
  if (bookMaxPly <= 4) return 'Basic openings';
  if (bookMaxPly <= 8) return 'Club openings';
  if (bookMaxPly <= 10) return 'Sharp repertoire';
  if (bookMaxPly <= 12) return 'Master repertoire';
  return 'Complete repertoire';
}

export const BotsView: React.FC<BotsViewProps> = ({
  selectedBotId,
  cardsEnabled,
  onStartBotMatch,
}) => {
  const [playAs, setPlayAs] = useState<Color>('w');
  const [useCards, setUseCards] = useState<boolean>(cardsEnabled);

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Opponents of the Board
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Climb six calibrated ELO tiers—from The Initiate to the floating white-gloved{' '}
            <span className="text-slate-900 dark:text-slate-100 font-medium">Game Master</span> who
            arms Omen’s mystery tiles. Everything runs 100% locally offline.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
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
              Play White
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
              Play Black
            </button>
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

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {BOT_PROFILES.map((bot: BotProfile) => {
          const isCurrent = bot.id === selectedBotId;
          const isGameMaster = bot.id === 'master-2100';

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
              </div>

              <div className="mt-5 pt-4 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {openingLabel(bot.bookMaxPly)}
                </span>
                <button
                  type="button"
                  onClick={() => onStartBotMatch(bot.id, playAs, useCards)}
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
          How ELO calibration works offline
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Omen’s built-in engine combines PeSTO tapered middlegame/endgame piece-square tables,
          alpha-beta pruning, quiescence capture search, and an ECO opening library. Lower tiers
          introduce calibrated evaluation noise and shallower horizons rather than random moves,
          building steadily up to the Game Master at 2100 ELO.
        </p>
      </div>
    </section>
  );
};
