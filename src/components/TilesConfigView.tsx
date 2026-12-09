import React, { useEffect, useRef, useState } from 'react';
import type { PieceSymbol } from 'chess.js';
import { Play } from 'lucide-react';
import { ALL_TILE_EFFECT_IDS, TILE_EFFECTS } from '../engine/traps';
import type { PieceStyleId, TileEffectId, TileVisibility } from '../types/chess';
import { soundEngine } from '../utils/sound';
import { ChessPiece } from './ChessPiece';
import { TileArtwork } from './TileArtwork';
import { TileEffectAnimation } from './TileEffectAnimation';

export interface ChaosPreset {
  id: string;
  label: string;
  detail: string;
  cardsEnabled: boolean;
  tileCount: number;
  visibility: TileVisibility;
  midMatchDrops: boolean;
  pool: TileEffectId[];
}

interface TilesConfigViewProps {
  enabledTileIds: TileEffectId[];
  tileVisibility: TileVisibility;
  tileCount: number;
  midMatchDrops: boolean;
  pieceStyle: PieceStyleId;
  onToggleTile: (id: TileEffectId) => void;
  onSetTilePool: (ids: TileEffectId[]) => void;
  onChangeVisibility: (vis: TileVisibility) => void;
  onChangeCount: (count: number) => void;
  onToggleMidMatchDrops: () => void;
  onApplyPreset: (preset: ChaosPreset) => void;
  onLaunchTileMatch: () => void;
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

export const TilesConfigView: React.FC<TilesConfigViewProps> = ({
  enabledTileIds,
  tileVisibility,
  tileCount,
  midMatchDrops,
  pieceStyle,
  onToggleTile,
  onSetTilePool,
  onChangeVisibility,
  onChangeCount,
  onToggleMidMatchDrops,
  onApplyPreset,
  onLaunchTileMatch,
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
    timerRef.current = window.setTimeout(() => {
      setPreviewState((cur) => (cur?.id === id ? null : cur));
    }, 1200);
  };

  const hazardIds = ALL_TILE_EFFECT_IDS.filter((id) => TILE_EFFECTS[id].kind === 'hazard');
  const boonIds = ALL_TILE_EFFECT_IDS.filter((id) => TILE_EFFECTS[id].kind === 'boon');

  const presets: ChaosPreset[] = [
    {
      id: 'classic',
      label: 'Classic',
      detail: '0 tiles',
      cardsEnabled: false,
      tileCount: 4,
      visibility: 'hidden',
      midMatchDrops: false,
      pool: [...ALL_TILE_EFFECT_IDS],
    },
    {
      id: 'mystery-4',
      label: 'Mystery 4',
      detail: '4 hidden',
      cardsEnabled: true,
      tileCount: 4,
      visibility: 'hidden',
      midMatchDrops: false,
      pool: [...ALL_TILE_EFFECT_IDS],
    },
    {
      id: 'tactical-8',
      label: 'Tactical 8',
      detail: '8 revealed',
      cardsEnabled: true,
      tileCount: 8,
      visibility: 'revealed',
      midMatchDrops: false,
      pool: [...ALL_TILE_EFFECT_IDS],
    },
    {
      id: 'chaos-16',
      label: 'Chaos 16',
      detail: '16 + drops',
      cardsEnabled: true,
      tileCount: 16,
      visibility: 'hidden',
      midMatchDrops: true,
      pool: [...ALL_TILE_EFFECT_IDS],
    },
    {
      id: 'hazards-only',
      label: 'Hazards Only',
      detail: '8 hazards',
      cardsEnabled: true,
      tileCount: 8,
      visibility: 'hidden',
      midMatchDrops: false,
      pool: hazardIds,
    },
    {
      id: 'boons-only',
      label: 'Boons Only',
      detail: '8 boons',
      cardsEnabled: true,
      tileCount: 8,
      visibility: 'revealed',
      midMatchDrops: false,
      pool: boonIds,
    },
  ];

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-7">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 pb-6 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-2xl">
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Chaos Tile Effects
          </h1>
          <p className="mt-2 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            The Game Master stamps up to 16 symmetric mystery squares across ranks 3–6. Kings are
            always immune—customize the active pool or launch a quick preset below.
          </p>
        </div>

        <button
          type="button"
          onClick={onLaunchTileMatch}
          className="px-5 py-2.5 rounded-lg bg-[#0F766E] text-sm font-medium text-white hover:bg-[#0D655E] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Play Chaos Match
        </button>
      </div>

      {/* Quick Match Presets */}
      <div className="space-y-2.5">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          One-tap match presets
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onApplyPreset(preset)}
              className="flex flex-col items-start rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-3 py-2.5 text-left hover:border-[#0F766E] dark:hover:border-teal-500/70 transition-colors cursor-pointer"
            >
              <span className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {preset.label}
              </span>
              <span className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                {preset.detail}
              </span>
            </button>
          ))}
        </div>
      </div>

      {/* Game Master Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex flex-wrap items-center gap-5 sm:gap-6">
            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Mystery visibility
              </p>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
                <button
                  type="button"
                  onClick={() => onChangeVisibility('hidden')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tileVisibility === 'hidden'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Hidden Mystery
                </button>
                <button
                  type="button"
                  onClick={() => onChangeVisibility('revealed')}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                    tileVisibility === 'revealed'
                      ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  Revealed Icons
                </button>
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Armed tiles (symmetric pairs)
              </p>
              <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90">
                {[2, 4, 6, 8, 12, 16].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => onChangeCount(n)}
                    className={`px-2.5 sm:px-3 py-1.5 font-mono text-xs font-medium rounded-md transition-colors cursor-pointer ${
                      tileCount === n
                        ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                Pool filter
              </p>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => onSetTilePool([...ALL_TILE_EFFECT_IDS])}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  All ({ALL_TILE_EFFECT_IDS.length})
                </button>
                <button
                  type="button"
                  onClick={() => onSetTilePool(boonIds)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Boons ({boonIds.length})
                </button>
                <button
                  type="button"
                  onClick={() => onSetTilePool(hazardIds)}
                  className="px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                >
                  Hazards ({hazardIds.length})
                </button>
              </div>
            </div>
          </div>

          <div className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
            {enabledTileIds.length} of {ALL_TILE_EFFECT_IDS.length} enabled · Kings immune
          </div>
        </div>

        {/* Mid-Match Drops Toggle */}
        <div className="pt-3.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
              Game Master Mid-Match Drops
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Every 10 full moves, the floating hand returns to stamp 2 fresh symmetric tiles onto open middle squares.
            </p>
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={midMatchDrops}
            aria-label="Toggle Game Master Mid-Match Drops"
            onClick={onToggleMidMatchDrops}
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
              midMatchDrops ? 'bg-[#0F766E]' : 'bg-slate-300 dark:bg-slate-700'
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                midMatchDrops ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      {/* Tile Effect Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {ALL_TILE_EFFECT_IDS.map((id) => {
          const tile = TILE_EFFECTS[id];
          const active = enabledTileIds.includes(id);
          const isPreviewing = previewState?.id === id;
          const samplePiece = SAMPLE_PIECE_BY_EFFECT[id];

          return (
            <article
              key={id}
              className={`flex flex-col justify-between rounded-xl border p-4 sm:p-5 bg-white dark:bg-[#151921] transition-colors ${
                active
                  ? 'border-slate-300 dark:border-slate-700'
                  : 'border-slate-200 dark:border-slate-800/80 opacity-60'
              }`}
            >
              <div className="flex items-start gap-4">
                <button
                  type="button"
                  onClick={() => triggerPreview(id)}
                  title={`Preview ${tile.name} animation`}
                  aria-label={`Preview ${tile.name} animation`}
                  className="relative w-16 h-16 sm:w-[72px] sm:h-[72px] shrink-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#1E2430] flex items-center justify-center overflow-hidden cursor-pointer group"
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
                    <TileArtwork
                      id={id}
                      className="w-12 h-12 transition-transform duration-200 group-hover:scale-105"
                    />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-50 leading-snug">
                        {tile.name}
                      </h2>
                      <p className="mt-0.5 text-xs">
                        <span
                          className={
                            tile.kind === 'boon'
                              ? 'font-medium text-[#0F766E] dark:text-teal-400'
                              : 'font-medium text-rose-600 dark:text-rose-400'
                          }
                        >
                          {tile.kind === 'boon' ? 'Boon' : 'Hazard'}
                        </span>
                        <span className="text-slate-400 dark:text-slate-500"> · Non-King pieces</span>
                      </p>
                    </div>

                    <button
                      type="button"
                      role="switch"
                      aria-checked={active}
                      aria-label={`Toggle ${tile.name}`}
                      onClick={() => onToggleTile(id)}
                      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                        active ? 'bg-[#0F766E]' : 'bg-slate-300 dark:bg-slate-700'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition-transform ${
                          active ? 'translate-x-6' : 'translate-x-1'
                        }`}
                      />
                    </button>
                  </div>

                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    {tile.ruleDetail}
                  </p>
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/90 flex items-center justify-between gap-3">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {active ? 'In Game Master pool' : 'Disabled'}
                </span>
                <button
                  type="button"
                  onClick={() => triggerPreview(id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Preview animation</span>
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
};
