import React, { useState } from 'react';
import type { Color } from 'chess.js';
import { BOT_PROFILES } from '../engine/chessEngine';
import type { BotProfile } from '../types/chess';

interface BotsViewProps {
  selectedBotId: string;
  cardsEnabled: boolean;
  onStartBotMatch: (botId: string, playerColor: Color, withCards: boolean) => void;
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
            Calibrated chess opponents
          </h1>
          <p className="mt-2.5 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Six client-side bots tuned across search depth, quiescence tactics, opening book
            knowledge, and centipawn evaluation noise. Runs 100% locally offline with zero server
            calls.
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
          return (
            <div
              key={bot.id}
              className={`flex flex-col justify-between rounded-xl border p-6 transition-colors bg-white dark:bg-[#151921] ${
                isCurrent
                  ? 'border-[#0F766E] dark:border-teal-500/70'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-baseline justify-between gap-3">
                  <h2 className="font-display text-xl font-semibold text-slate-900 dark:text-slate-50">
                    {bot.name}
                  </h2>
                  <span className="font-mono text-sm font-semibold text-[#0F766E] dark:text-teal-400">
                    {bot.elo} ELO
                  </span>
                </div>

                <div className="mt-1 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>{bot.tier}</span>
                  <span aria-hidden="true">·</span>
                  <span>Depth {bot.depth}</span>
                  <span aria-hidden="true">·</span>
                  <span>{bot.quiescence ? 'Tactical search' : 'Surface search'}</span>
                </div>

                <p className="mt-4 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {bot.description}
                </p>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between gap-3">
                <span className="font-mono text-xs text-slate-500 dark:text-slate-400">
                  Book {bot.bookMaxPly} ply
                </span>
                <button
                  type="button"
                  onClick={() => onStartBotMatch(bot.id, playAs, useCards)}
                  className="px-4 py-2 rounded-lg bg-[#111418] dark:bg-slate-100 text-xs font-medium text-white dark:text-[#111418] hover:opacity-90 transition-opacity whitespace-nowrap cursor-pointer"
                >
                  Play {bot.name}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-6">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-100">
          How ELO calibration works in the browser
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
          Omen’s built-in engine combines PeSTO tapered middlegame/endgame piece-square tables,
          alpha-beta pruning, quiescence capture search, and an ECO opening book. Lower ratings
          introduce calibrated Gaussian evaluation noise and shallower horizons rather than random
          moves, giving realistic strength progression from roughly 400 to 2000+ ELO. Because
          engine calls sit behind a clean async interface, you can later drop in a static{' '}
          <span className="font-mono text-xs text-slate-800 dark:text-slate-200">
            stockfish.wasm
          </span>{' '}
          Web Worker (using <span className="font-mono text-xs">UCI_LimitStrength</span> and{' '}
          <span className="font-mono text-xs">UCI_Elo</span>) on GitHub Pages for FIDE-calibrated
          strength up to 3200 ELO.
        </p>
      </div>
    </section>
  );
};
