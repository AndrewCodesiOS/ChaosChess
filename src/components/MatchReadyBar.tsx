import React from 'react';
import { Play } from 'lucide-react';
import { getBotById } from '../engine/chessEngine';
import type { MatchSetup } from '../types/chess';
import { BotEmblem } from './BotEmblem';

interface MatchReadyBarProps {
  setup: MatchSetup;
  context: 'bots' | 'tiles';
  onSwitchCompanion: () => void;
  onStartMatch: () => void;
}

export const MatchReadyBar: React.FC<MatchReadyBarProps> = ({
  setup,
  context,
  onSwitchCompanion,
  onStartMatch,
}) => {
  const bot = getBotById(setup.botId);
  const isGameMaster = bot.id === 'master-2100';

  const sideLabel = setup.playerColor === 'w' ? 'White' : 'Black';
  const clockLabel = setup.timeControl === 'untimed' ? 'Untimed' : setup.timeControl;
  const tilesLabel = bot.boss
    ? `${bot.boss.tilePreset.cardCount} hidden tiles (auto)${
        bot.boss.tilePreset.midMatchDrops ? ' + drops' : ''
      }`
    : setup.cardsEnabled
      ? `${setup.cardCount} ${setup.cardVisibility === 'hidden' ? 'hidden' : 'revealed'} tiles${
          setup.midMatchDrops ? ' + drops' : ''
        }`
      : 'Classic (no tiles)';

  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3.5">
      <div className="flex items-center gap-3 min-w-0">
        <div
          className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 ${
            isGameMaster || bot.isBoss
              ? 'bg-slate-900 border-slate-700'
              : 'bg-slate-100 dark:bg-[#1E2430] border-slate-200 dark:border-slate-700'
          }`}
        >
          <BotEmblem botId={bot.id} className="w-7 h-7" />
        </div>

        <div className="min-w-0">
          <div className="flex items-baseline gap-2 min-w-0">
            <span className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
              vs {bot.name}
            </span>
            {!bot.isBoss && (
              <span className="font-mono text-xs tabular-nums text-[#0F766E] dark:text-teal-400 shrink-0">
                {bot.elo} ELO
              </span>
            )}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
            {bot.boss && (
              <>
                <span style={{ color: bot.boss.accentHex }} className="font-medium">
                  Boss: {bot.boss.passiveName}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{sideLabel}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{clockLabel}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                bot.boss || setup.cardsEnabled
                  ? 'text-slate-700 dark:text-slate-200 font-medium'
                  : 'text-slate-500 dark:text-slate-400'
              }
            >
              {tilesLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center justify-end gap-2.5 shrink-0">
        {!(context === 'bots' && bot.isBoss) && (
          <button
            type="button"
            onClick={onSwitchCompanion}
            className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {context === 'bots' ? 'Customize tiles' : 'Change bot'}
          </button>
        )}
        <button
          type="button"
          onClick={onStartMatch}
          className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          <span>Start Match</span>
        </button>
      </div>
    </div>
  );
};
