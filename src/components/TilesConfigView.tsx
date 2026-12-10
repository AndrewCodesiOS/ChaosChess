import React, { useEffect, useRef, useState } from 'react';
import type { PieceSymbol } from 'chess.js';
import { Lock, Play } from 'lucide-react';
import { getBossDef } from '../engine/bosses';
import { getBotById } from '../engine/chessEngine';
import { ALL_TILE_EFFECT_IDS, TILE_EFFECTS } from '../engine/traps';
import type { MatchSetup, PieceStyleId, TileEffectId } from '../types/chess';
import { soundEngine } from '../utils/sound';
import { ChessPiece } from './ChessPiece';
import { MatchReadyBar } from './MatchReadyBar';
import { TileArtwork } from './TileArtwork';
import { TileEffectAnimation } from './TileEffectAnimation';

interface TilesConfigViewProps {
  setup: MatchSetup;
  pieceStyle: PieceStyleId;
  onUpdateSetup: (patch: Partial<MatchSetup>) => void;
  onOpenBots: () => void;
  onStartMatch: () => void;
}

const SAMPLE_PIECE_BY_EFFECT: Record<TileEffectId, PieceSymbol> = {
  line_barrier: 'r',
  chosen_one: 'n',
  aegis_ward: 'r',
  shadow_cloak: 'q',
  tempo_surge: 'n',
  pawn_ascension: 'p',
  reinforce: 'b',
  false_floor: 'n',
  stasis_snare: 'b',
  phantom_warp: 'r',
  shatter_hex: 'q',
  poison_curse: 'b',
};

const TILE_MODES = [
  {
    id: 'off',
    label: 'Classic',
    detail: 'No mystery tiles',
    apply: { cardsEnabled: false, midMatchDrops: false },
  },
  {
    id: 'light',
    label: 'Light',
    detail: '4 tiles',
    apply: { cardsEnabled: true, cardCount: 4, midMatchDrops: false },
  },
  {
    id: 'standard',
    label: 'Standard',
    detail: '8 tiles',
    apply: { cardsEnabled: true, cardCount: 8, midMatchDrops: false },
  },
  {
    id: 'chaos',
    label: 'Full Chaos',
    detail: '16 tiles + drops',
    apply: { cardsEnabled: true, cardCount: 16, midMatchDrops: true },
  },
] as const;

export const TilesConfigView: React.FC<TilesConfigViewProps> = ({
  setup,
  pieceStyle,
  onUpdateSetup,
  onOpenBots,
  onStartMatch,
}) => {
  const [previewState, setPreviewState] = useState<{ id: TileEffectId; run: number } | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const triggerPreview = (id: TileEffectId) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    const def = TILE_EFFECTS[id];
    soundEngine.playTileEffect(id, def.kind === 'boon');
    setPreviewState((prev) => ({ id, run: (prev?.run ?? 0) + 1 }));
    const durationMs = id === 'false_floor' ? 2000 : 1250;
    timerRef.current = window.setTimeout(() => {
      setPreviewState((cur) => (cur?.id === id ? null : cur));
    }, durationMs);
  };

  const selectedBoss = getBossDef(setup.botId);
  const selectedBot = getBotById(setup.botId);
  const isBossLocked = Boolean(selectedBoss);

  const effectiveCardsEnabled = selectedBoss ? true : setup.cardsEnabled;
  const effectiveEnabledIds = selectedBoss
    ? selectedBoss.tilePreset.enabledCardIds
    : setup.enabledCardIds;

  const hazardIds = ALL_TILE_EFFECT_IDS.filter((id) => TILE_EFFECTS[id].kind === 'hazard');
  const boonIds = ALL_TILE_EFFECT_IDS.filter((id) => TILE_EFFECTS[id].kind === 'boon');

  const activeModeId = !setup.cardsEnabled
    ? 'off'
    : setup.cardCount === 4 && !setup.midMatchDrops
      ? 'light'
      : setup.cardCount === 8 && !setup.midMatchDrops
        ? 'standard'
        : setup.cardCount === 16 && setup.midMatchDrops
          ? 'chaos'
          : 'custom';

  const handleToggleTile = (id: TileEffectId) => {
    if (isBossLocked) return;
    const exists = setup.enabledCardIds.includes(id);
    if (exists && setup.enabledCardIds.length === 1) return;
    const next = exists
      ? setup.enabledCardIds.filter((c) => c !== id)
      : [...setup.enabledCardIds, id];
    onUpdateSetup({
      cardsEnabled: true,
      enabledCardIds: next,
    });
  };

  const handleSetPool = (ids: TileEffectId[]) => {
    if (isBossLocked || ids.length === 0) return;
    onUpdateSetup({
      cardsEnabled: true,
      enabledCardIds: ids,
    });
  };

  const isAllPool = setup.enabledCardIds.length === ALL_TILE_EFFECT_IDS.length;
  const isBoonsPool =
    setup.enabledCardIds.length === boonIds.length &&
    boonIds.every((id) => setup.enabledCardIds.includes(id));
  const isHazardsPool =
    setup.enabledCardIds.length === hazardIds.length &&
    hazardIds.every((id) => setup.enabledCardIds.includes(id));

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="max-w-xl">
        <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
          Chaos Tiles
        </h1>
        <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
          Symmetric mystery squares placed across ranks 3–6. Kings are always immune.
        </p>
      </div>

      {/* Shared Match Ready Bar */}
      <MatchReadyBar
        setup={setup}
        context="tiles"
        onSwitchCompanion={onOpenBots}
        onStartMatch={onStartMatch}
      />

      {selectedBoss ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-200 flex items-center justify-center shrink-0 mt-0.5">
              <Lock className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {selectedBot.name} — {selectedBoss.tilePreset.deckLabel}
              </p>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Boss encounters always play in hidden Chaos mode with{' '}
                {selectedBoss.tilePreset.cardCount} hidden tiles
                {selectedBoss.tilePreset.midMatchDrops ? ' and mid-match drops' : ''}. No setup
                required — switch to a standard bot to customize tiles freely.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenBots}
            className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0"
          >
            Switch Bot
          </button>
        </div>
      ) : (
        <>
          {/* Simple 4-Option Tile Mode Picker */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            {TILE_MODES.map((mode) => {
              const selected = activeModeId === mode.id;
              return (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => onUpdateSetup(mode.apply)}
                  className={`flex flex-col items-start rounded-xl border px-4 py-3 text-left transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#0F766E] dark:border-teal-500/80 bg-teal-50/40 dark:bg-teal-950/20'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] hover:border-slate-300 dark:hover:border-slate-700'
                  }`}
                >
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {mode.label}
                  </span>
                  <span className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {mode.detail}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Compact Fine-Tune Strip (shown only when Chaos Tiles are active) */}
          {setup.cardsEnabled && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4 sm:gap-6">
                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Tiles
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
                    <button
                      type="button"
                      onClick={() => onUpdateSetup({ cardVisibility: 'hidden' })}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        setup.cardVisibility === 'hidden'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Hidden
                    </button>
                    <button
                      type="button"
                      onClick={() => onUpdateSetup({ cardVisibility: 'revealed' })}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                        setup.cardVisibility === 'revealed'
                          ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      Revealed
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Count
                  </span>
                  <div className="inline-flex items-center p-0.5 rounded-lg bg-slate-100 dark:bg-slate-800/90">
                    {[4, 8, 12, 16].map((n) => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => onUpdateSetup({ cardCount: n })}
                        className={`px-2.5 py-1.5 font-mono tabular-nums text-xs font-medium rounded-md transition-colors cursor-pointer ${
                          setup.cardCount === n
                            ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <span className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  Mid-match drops (+2 every 10 moves)
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={setup.midMatchDrops}
                  aria-label="Toggle Mid-Match Drops"
                  onClick={() => onUpdateSetup({ midMatchDrops: !setup.midMatchDrops })}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    setup.midMatchDrops ? 'bg-[#0F766E]' : 'bg-slate-300 dark:bg-slate-700'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                      setup.midMatchDrops ? 'translate-x-5' : 'translate-x-0.5'
                    }`}
                  />
                </button>
              </label>
            </div>
          )}
        </>
      )}

      {/* Tile Effects Pool */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/80 dark:border-slate-800">
          <div className="flex items-baseline gap-2">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {selectedBoss ? selectedBoss.tilePreset.deckLabel : 'Active Tile Effects'}
            </h2>
            <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
              {selectedBoss
                ? `${effectiveEnabledIds.length} of ${ALL_TILE_EFFECT_IDS.length} effects active · always hidden`
                : setup.cardsEnabled
                  ? `${setup.enabledCardIds.length} of ${ALL_TILE_EFFECT_IDS.length} enabled`
                  : 'Tap any tile to enable'}
            </span>
          </div>

          {!isBossLocked && (
            <div className="flex items-center gap-1 p-0.5 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
              <button
                type="button"
                onClick={() => handleSetPool([...ALL_TILE_EFFECT_IDS])}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  setup.cardsEnabled && isAllPool
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                All
              </button>
              <button
                type="button"
                onClick={() => handleSetPool(boonIds)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  setup.cardsEnabled && isBoonsPool
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Boons
              </button>
              <button
                type="button"
                onClick={() => handleSetPool(hazardIds)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  setup.cardsEnabled && isHazardsPool
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                Hazards
              </button>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ALL_TILE_EFFECT_IDS.map((id) => {
            const tile = TILE_EFFECTS[id];
            const active = effectiveCardsEnabled && effectiveEnabledIds.includes(id);
            const isPreviewing = previewState?.id === id;
            const samplePiece = SAMPLE_PIECE_BY_EFFECT[id];

            return (
              <article
                key={id}
                className={`flex items-start gap-3.5 rounded-xl border p-4 bg-white dark:bg-[#151921] transition-colors ${
                  active
                    ? 'border-slate-200 dark:border-slate-700/90'
                    : 'border-slate-200/70 dark:border-slate-800/70 opacity-60'
                }`}
              >
                <button
                  type="button"
                  onClick={() => triggerPreview(id)}
                  title={`Preview ${tile.name}`}
                  aria-label={`Preview ${tile.name} animation`}
                  className="relative w-14 h-14 shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#1E2430] flex items-center justify-center overflow-hidden cursor-pointer group"
                >
                  {isPreviewing ? (
                    <>
                      {id !== 'false_floor' && id !== 'phantom_warp' && (
                        <div className="w-[78%] h-[78%]">
                          <ChessPiece type={samplePiece} color="w" styleId={pieceStyle} />
                        </div>
                      )}
                      <TileEffectAnimation
                        key={`${id}-${previewState.run}`}
                        effectId={id}
                        role="primary"
                        piece={samplePiece}
                        color="w"
                        pieceStyle={pieceStyle}
                      />
                    </>
                  ) : (
                    <>
                      <TileArtwork
                        id={id}
                        className="w-10 h-10 transition-transform duration-200 group-hover:scale-105"
                      />
                      <span
                        aria-hidden="true"
                        className="absolute bottom-1 right-1 w-4 h-4 rounded bg-black/55 text-white flex items-center justify-center opacity-75 group-hover:opacity-100 transition-opacity"
                      >
                        <Play className="w-2.5 h-2.5 fill-current ml-0.5" />
                      </span>
                    </>
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                        {tile.name}
                      </h3>
                      <span
                        className={`text-[11px] font-medium ${
                          tile.kind === 'boon'
                            ? 'text-[#0F766E] dark:text-teal-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tile.kind === 'boon' ? 'Boon' : 'Hazard'}
                      </span>
                    </div>

                    {isBossLocked ? (
                      <span
                        className={`text-[11px] font-medium mt-0.5 shrink-0 ${
                          active
                            ? 'text-[#0F766E] dark:text-teal-400'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      >
                        {active ? 'In Deck' : 'Unused'}
                      </span>
                    ) : (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={active}
                        aria-label={`Toggle ${tile.name}`}
                        onClick={() => handleToggleTile(id)}
                        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer mt-0.5 ${
                          active ? 'bg-[#0F766E]' : 'bg-slate-300 dark:bg-slate-700'
                        }`}
                      >
                        <span
                          className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-sm transition-transform ${
                            active ? 'translate-x-5' : 'translate-x-0.5'
                          }`}
                        />
                      </button>
                    )}
                  </div>

                  <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tile.ruleDetail}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
