import React, { useState } from 'react';
import {
  ArrowDownToLine,
  ArrowRight,
  Bot,
  ChevronLeft,
  Crown,
  Heart,
  Skull,
  SlidersHorizontal,
  Users,
} from 'lucide-react';
import type { PieceStyleId, TileEffectId } from '../types/chess';
import { ChessPiece } from './ChessPiece';

interface FirstTimeIntroProps {
  pieceStyle: PieceStyleId;
  onStartPlaying: () => void;
  onCustomizeMatch: () => void;
}

const FEATURED_TILES: Array<{
  id: TileEffectId;
  name: string;
  kind: 'Boon' | 'Hazard';
  detail: string;
  Icon: React.ComponentType<{ className?: string }>;
  iconColorClass: string;
}> = [
  {
    id: 'chosen_one',
    name: 'Chosen One',
    kind: 'Boon',
    detail: 'Move like a Queen on your next turn.',
    Icon: Crown,
    iconColorClass: 'text-amber-600 dark:text-amber-400',
  },
  {
    id: 'aegis_ward',
    name: 'Extra Life',
    kind: 'Boon',
    detail: 'Survive one capture or hazard (lost on check).',
    Icon: Heart,
    iconColorClass: 'text-[#0F766E] dark:text-teal-400',
  },
  {
    id: 'false_floor',
    name: 'False Floor',
    kind: 'Hazard',
    detail: 'Floor collapses—the landing piece falls and is lost.',
    Icon: ArrowDownToLine,
    iconColorClass: 'text-red-600 dark:text-red-400',
  },
  {
    id: 'poison_curse',
    name: 'Poison',
    kind: 'Hazard',
    detail: 'Curses a piece to perish in 3 turns.',
    Icon: Skull,
    iconColorClass: 'text-rose-600 dark:text-rose-400',
  },
];

const TOTAL_STEPS = 3;

export const FirstTimeIntro: React.FC<FirstTimeIntroProps> = ({
  pieceStyle,
  onStartPlaying,
  onCustomizeMatch,
}) => {
  const [step, setStep] = useState(0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="intro-heading"
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#F4F5F7]/92 dark:bg-[#0E1116]/92 backdrop-blur-sm p-4"
    >
      <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] shadow-2xl overflow-hidden animate-subtle-pop">
        {/* Top bar: step indicator + skip */}
        <div className="px-6 pt-5 pb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5" aria-label={`Step ${step + 1} of ${TOTAL_STEPS}`}>
            {[0, 1, 2].map((idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setStep(idx)}
                aria-label={`Go to intro step ${idx + 1}`}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  idx === step
                    ? 'w-7 bg-[#0F766E] dark:bg-teal-400'
                    : 'w-2 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600'
                }`}
              />
            ))}
          </div>

          <button
            type="button"
            onClick={onStartPlaying}
            className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer whitespace-nowrap"
          >
            Skip
          </button>
        </div>

        {/* Slide Body */}
        <div className="px-6 py-4 min-h-[300px] sm:min-h-[320px] flex flex-col justify-between">
          {step === 0 && (
            <div className="space-y-5">
              {/* Mini 4x2 Board Illustration */}
              <div className="mx-auto w-full max-w-[260px] rounded-xl border border-slate-200 dark:border-slate-700/80 overflow-hidden grid grid-cols-4 grid-rows-2 aspect-[2/1] shadow-sm">
                {[0, 1, 2, 3, 4, 5, 6, 7].map((i) => {
                  const row = Math.floor(i / 4);
                  const col = i % 4;
                  const isLight = (row + col) % 2 === 0;
                  return (
                    <div
                      key={i}
                      className={`relative flex items-center justify-center ${
                        isLight
                          ? 'bg-[#EEF1F4] dark:bg-[#262E3D]'
                          : 'bg-[#8CA0B3] dark:bg-[#171D28]'
                      }`}
                    >
                      {i === 0 && (
                        <ChessPiece type="k" color="b" styleId={pieceStyle} className="w-10 h-10" />
                      )}
                      {(i === 2 || i === 5) && (
                        <svg
                          viewBox="0 0 64 64"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          aria-hidden="true"
                        >
                          <rect
                            x="6.5"
                            y="6.5"
                            width="51"
                            height="51"
                            rx="6"
                            fill="none"
                            stroke={isLight ? '#0F172A' : '#F8FAFC'}
                            strokeOpacity={isLight ? 0.36 : 0.48}
                            strokeWidth="1.6"
                            strokeDasharray="4.6 3.5"
                            strokeLinecap="round"
                          />
                          <polygon
                            points="32,24 40,32 32,40 24,32"
                            fill="none"
                            stroke={isLight ? '#1E293B' : '#F8FAFC'}
                            strokeOpacity={isLight ? 0.6 : 0.7}
                            strokeWidth="1.6"
                          />
                        </svg>
                      )}
                      {i === 7 && (
                        <ChessPiece type="n" color="w" styleId={pieceStyle} className="w-10 h-10" />
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="text-center max-w-md mx-auto">
                <h2
                  id="intro-heading"
                  className="font-display text-2xl sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
                >
                  Classic chess, armed with mystery tiles.
                </h2>
                <p className="mt-2.5 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  Play pure classic chess or arm up to 16 symmetric mystery squares across the
                  middle ranks. Kings are always immune—every other piece triggers the square it
                  lands on.
                </p>
              </div>
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <div>
                <h2
                  id="intro-heading"
                  className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                >
                  Boons &amp; Hazards
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Here are 4 examples from the 12 tile effects—visit the Tiles tab to see and
                  customize them all.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {FEATURED_TILES.map((tile) => {
                  const Icon = tile.Icon;
                  return (
                    <div
                      key={tile.id}
                      className="flex items-start gap-3 rounded-xl border border-slate-200/90 dark:border-slate-800 bg-slate-50/70 dark:bg-[#11151D] p-3"
                    >
                      <div className="w-10 h-10 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#1A202B] flex items-center justify-center shrink-0">
                        <Icon className={`w-5 h-5 ${tile.iconColorClass}`} />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                            {tile.name}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              tile.kind === 'Boon'
                                ? 'text-[#0F766E] dark:text-teal-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {tile.kind}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-snug">
                          {tile.detail}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <div>
                <h2
                  id="intro-heading"
                  className="font-display text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-50"
                >
                  Ready whenever you are
                </h2>
                <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                  Everything runs locally offline—even mid-game matches save automatically if you
                  close the app.
                </p>
              </div>

              <div className="divide-y divide-slate-200/80 dark:divide-slate-800 border-y border-slate-200/80 dark:border-slate-800">
                <div className="py-3 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1E2430] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Bot className="w-5 h-5 text-[#0F766E] dark:text-teal-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Six offline bots
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Climb from The Initiate (400) up to the Game Master (2100).
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1E2430] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <SlidersHorizontal className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Pick your opponent &amp; tiles first
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Use the Bots and Tiles tabs to set up a match, then press Start Match.
                    </p>
                  </div>
                </div>

                <div className="py-3 flex items-center gap-3.5">
                  <div className="w-10 h-10 rounded-lg bg-slate-100 dark:bg-[#1E2430] border border-slate-200 dark:border-slate-700 flex items-center justify-center shrink-0">
                    <Users className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      Play a friend anytime
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-400">
                      Pass &amp; Play on one screen, share Link Duels, or connect two devices live.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-6 py-4 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-3">
          {step > 0 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s - 1)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Back</span>
            </button>
          ) : (
            <span className="text-xs text-slate-400 dark:text-slate-500 tabular-nums">
              1 of {TOTAL_STEPS}
            </span>
          )}

          {step < TOTAL_STEPS - 1 ? (
            <button
              type="button"
              onClick={() => setStep((s) => s + 1)}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
            >
              <span>Next</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onCustomizeMatch}
                className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Pick Bot &amp; Tiles
              </button>
              <button
                type="button"
                onClick={onStartPlaying}
                className="px-5 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-xs sm:text-sm font-medium text-white transition-colors cursor-pointer whitespace-nowrap"
              >
                Start Playing
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
