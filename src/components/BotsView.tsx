import React from 'react';
import type { Color } from 'chess.js';
import { Check, Lock } from 'lucide-react';
import { getBossDef } from '../engine/bosses';
import { BOSS_PROFILES, BOT_PROFILES } from '../engine/chessEngine';
import {
  TIME_CONTROLS,
  type BotProfile,
  type MatchSetup,
  type TimeControlId,
} from '../types/chess';
import type { PlayerStats } from '../utils/stats';
import { BotEmblem } from './BotEmblem';
import { MatchReadyBar } from './MatchReadyBar';

interface BotsViewProps {
  setup: MatchSetup;
  stats: PlayerStats;
  onUpdateSetup: (patch: Partial<MatchSetup>) => void;
  onOpenTiles: () => void;
  onStartMatch: () => void;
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
  setup,
  stats,
  onUpdateSetup,
  onOpenTiles,
  onStartMatch,
}) => {
  const defeatedBotsCount = BOT_PROFILES.filter((b) => {
    const rec = stats.defeatedBots[b.id];
    return Boolean(rec && (rec.classic || rec.chaos));
  }).length;

  const defeatedBossesCount = BOSS_PROFILES.filter((b) => {
    const rec = stats.defeatedBots[b.id];
    return Boolean(rec && (rec.classic || rec.chaos));
  }).length;

  const selectedBoss = getBossDef(setup.botId);

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-8">
      {/* Header + Compact Side / Clock / Tiles Controls */}
      <div className="space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="max-w-xl">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
              Choose an Opponent
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              Climb the standard bot ladder or challenge a Boss with unique match rules, then press Start Match.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              {(['w', 'b'] as Color[]).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => onUpdateSetup({ playerColor: side })}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    setup.playerColor === side
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {side === 'w' ? 'White' : 'Black'}
                </button>
              ))}
            </div>

            <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              {CLOCK_IDS.map((cid) => (
                <button
                  key={cid}
                  type="button"
                  onClick={() => onUpdateSetup({ timeControl: cid })}
                  className={`px-2.5 py-1.5 font-mono text-xs tabular-nums font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    setup.timeControl === cid
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                  title={TIME_CONTROLS[cid].label}
                >
                  {cid === 'untimed' ? 'Untimed' : cid}
                </button>
              ))}
            </div>

            {selectedBoss ? (
              <span
                title="Boss encounters automatically configure hidden Chaos tiles"
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-[#0F766E]/60 bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300 whitespace-nowrap"
              >
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Chaos Auto ({selectedBoss.tilePreset.cardCount})</span>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => onUpdateSetup({ cardsEnabled: !setup.cardsEnabled })}
                className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
                  setup.cardsEnabled
                    ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {setup.cardsEnabled ? `Tiles: ${setup.cardCount}` : 'Tiles: Off'}
              </button>
            )}
          </div>
        </div>

        {/* Shared Match Ready Bar */}
        <MatchReadyBar
          setup={setup}
          context="bots"
          onSwitchCompanion={onOpenTiles}
          onStartMatch={onStartMatch}
        />

        {/* Quiet Record Line */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200/80 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
            <span className="font-medium text-slate-700 dark:text-slate-200">Record</span>
            <span className="font-mono tabular-nums">
              {stats.wins}W – {stats.losses}L – {stats.draws}D
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Streak <strong className="font-mono tabular-nums text-slate-800 dark:text-slate-100">{stats.currentStreak}</strong>
              {stats.bestStreak > 0 && ` (best ${stats.bestStreak})`}
            </span>
          </div>
          <div className="flex items-center gap-2 font-mono tabular-nums font-medium">
            <span className="text-[#0F766E] dark:text-teal-400">
              {defeatedBotsCount}/{BOT_PROFILES.length} bots
            </span>
            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
            <span className="text-amber-600 dark:text-amber-400">
              {defeatedBossesCount}/{BOSS_PROFILES.length} bosses
            </span>
          </div>
        </div>
      </div>

      {/* Standard Ladder Section */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Standard Ladder
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Calibrated rating tiers from 400 to 2100 without boss abilities.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {BOT_PROFILES.map((bot: BotProfile) => {
            const isSelected = bot.id === setup.botId;
            const isGameMaster = bot.id === 'master-2100';
            const record = stats.defeatedBots[bot.id];

            return (
              <div
                key={bot.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => onUpdateSetup({ botId: bot.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onUpdateSetup({ botId: bot.id });
                  }
                }}
                className={`flex flex-col justify-between rounded-xl border p-5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  isSelected
                    ? 'bg-teal-50/40 dark:bg-teal-950/20 border-[#0F766E] dark:border-teal-500/80'
                    : isGameMaster
                      ? 'bg-slate-50 dark:bg-[#171C26] border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                      : 'bg-white dark:bg-[#151921] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start gap-3.5">
                    <div
                      className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                        isGameMaster
                          ? 'bg-slate-900 border-slate-700'
                          : 'bg-slate-100 dark:bg-[#1E2430] border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      <BotEmblem
                        botId={bot.id}
                        className={`w-8 h-8 ${isGameMaster ? 'animate-master-hand-idle' : ''}`}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-baseline justify-between gap-2">
                        <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                          {bot.name}
                        </h3>
                        <span className="font-mono text-xs tabular-nums font-semibold text-[#0F766E] dark:text-teal-400 shrink-0">
                          {bot.elo}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span>{bot.tier}</span>
                        <span aria-hidden="true">·</span>
                        <span>{openingLabel(bot.bookMaxPly)}</span>
                      </div>
                    </div>
                  </div>

                  <p className="mt-3.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {bot.description}
                  </p>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={
                        record?.classic
                          ? 'text-emerald-600 dark:text-emerald-400 font-medium'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {record?.classic ? 'Classic ✓' : 'Classic'}
                    </span>
                    <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                    <span
                      className={
                        record?.chaos
                          ? 'text-teal-600 dark:text-teal-400 font-medium'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {record?.chaos ? 'Chaos ✓' : 'Chaos'}
                    </span>
                  </div>

                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-teal-400 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      <span>Selected</span>
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Select
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Boss Encounters Section */}
      <div className="space-y-4 pt-2 border-t border-slate-200/80 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-1">
          <h2 className="font-display text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50">
            Boss Encounters
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Chaos-only encounters—each Boss automatically sets its own hidden tile deck, Passive rule, Signature ability, and AI strategy.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {BOSS_PROFILES.map((bossBot: BotProfile) => {
            const isSelected = bossBot.id === setup.botId;
            const boss = bossBot.boss!;
            const record = stats.defeatedBots[bossBot.id];

            return (
              <div
                key={bossBot.id}
                role="button"
                tabIndex={0}
                aria-pressed={isSelected}
                onClick={() => onUpdateSetup({ botId: bossBot.id })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onUpdateSetup({ botId: bossBot.id });
                  }
                }}
                className={`flex flex-col justify-between rounded-xl border p-5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E] ${
                  isSelected
                    ? 'bg-teal-50/40 dark:bg-teal-950/20 border-[#0F766E] dark:border-teal-500/80'
                    : 'bg-white dark:bg-[#151921] border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div>
                  <div className="flex items-start gap-3.5">
                    <div className="w-12 h-12 rounded-xl border border-slate-700 bg-slate-900 flex items-center justify-center shrink-0">
                      <BotEmblem botId={bossBot.id} className="w-9 h-9" />
                    </div>

                    <div className="flex-1 min-w-0">
                      <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 truncate">
                        {bossBot.name}
                      </h3>

                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400">
                        <span style={{ color: boss.accentHex }} className="font-medium">
                          {boss.title}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{boss.aiStyleName}</span>
                      </div>
                    </div>
                  </div>

                  {/* Structured Abilities Dossier */}
                  <dl className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-2.5 text-xs leading-relaxed">
                    <div>
                      <dt className="font-semibold text-slate-800 dark:text-slate-100">
                        Passive — {boss.passiveName}
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {boss.passiveSummary}
                      </dd>
                    </div>

                    <div>
                      <dt className="font-semibold text-slate-800 dark:text-slate-100">
                        Signature — {boss.signatureName}{' '}
                        <span className="font-mono tabular-nums font-normal text-slate-500 dark:text-slate-400">
                          ({boss.signatureMaxCharges}×)
                        </span>
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {boss.signatureSummary}{' '}
                        <span className="text-slate-500 dark:text-slate-400">
                          {boss.signatureCondition}
                        </span>
                      </dd>
                    </div>

                    <div>
                      <dt className="font-semibold text-slate-800 dark:text-slate-100">
                        Strategy — {boss.aiStyleName}
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {boss.aiStyleSummary}
                      </dd>
                    </div>

                    <div>
                      <dt className="font-semibold text-slate-800 dark:text-slate-100">
                        Chaos Board — {boss.tilePreset.deckLabel}
                      </dt>
                      <dd className="mt-0.5 text-slate-600 dark:text-slate-300">
                        {boss.tilePreset.cardCount} hidden mystery tiles
                        {boss.tilePreset.midMatchDrops ? ' + mid-match drops' : ''} (auto-configured).
                      </dd>
                    </div>
                  </dl>
                </div>

                <div className="mt-4 pt-3.5 border-t border-slate-200/70 dark:border-slate-800/80 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 text-[11px]">
                    <span
                      className={
                        record?.chaos || record?.classic
                          ? 'text-teal-600 dark:text-teal-400 font-medium'
                          : 'text-slate-400 dark:text-slate-500'
                      }
                    >
                      {record?.chaos || record?.classic ? 'Defeated ✓' : 'Chaos only'}
                    </span>
                  </div>

                  {isSelected ? (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#0F766E] dark:text-teal-400 whitespace-nowrap">
                      <Check className="w-3.5 h-3.5" />
                      <span>Selected</span>
                    </span>
                  ) : (
                    <span className="text-xs font-medium text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Select
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
