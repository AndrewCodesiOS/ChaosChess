import type { Color, PieceSymbol, Square } from 'chess.js';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

export type GameMode = 'bot' | 'local' | 'link' | 'p2p';

export type BoardThemeId = 'nordic' | 'sage' | 'obsidian';

export type PieceStyleId = 'architectural' | 'staunton';

export type TimeControlId = 'untimed' | '3+2' | '5+0' | '10+0';

export interface TimeControlDef {
  id: TimeControlId;
  label: string;
  initialMs: number;
  incrementMs: number;
}

export const TIME_CONTROLS: Record<TimeControlId, TimeControlDef> = {
  untimed: { id: 'untimed', label: 'Untimed', initialMs: 0, incrementMs: 0 },
  '3+2': { id: '3+2', label: '3+2 Blitz', initialMs: 3 * 60 * 1000, incrementMs: 2000 },
  '5+0': { id: '5+0', label: '5+0 Blitz', initialMs: 5 * 60 * 1000, incrementMs: 0 },
  '10+0': { id: '10+0', label: '10+0 Rapid', initialMs: 10 * 60 * 1000, incrementMs: 0 },
};

export type TileEffectId =
  | 'false_floor'
  | 'stasis_snare'
  | 'phantom_warp'
  | 'shatter_hex'
  | 'poison_curse'
  | 'line_barrier'
  | 'chosen_one'
  | 'shadow_cloak'
  | 'tempo_surge'
  | 'aegis_ward'
  | 'pawn_ascension'
  | 'reinforce';

// Backwards-compatible alias
export type TrapCardId = TileEffectId;

export type TileKind = 'boon' | 'hazard';
export type CardKind = TileKind;

export type TileVisibility = 'hidden' | 'revealed';
export type CardVisibility = TileVisibility;

export interface TileEffectDef {
  id: TileEffectId;
  name: string;
  kind: TileKind;
  summary: string;
  ruleDetail: string;
  accentHex: string;
}

export type TrapCardDef = TileEffectDef;

export interface BoardTile {
  square: Square;
  cardId: TileEffectId;
  triggered: boolean;
  triggeredBy?: Color;
}

export type BoardTrap = BoardTile;

export interface StasisLock {
  square: Square;
  color: Color;
  expiresAfterPly: number;
}

export interface WardShield {
  square: Square;
  color: Color;
}

export interface LineBarrier {
  axis: 'file' | 'rank';
  target: string; // 'a'..'h' for file, '1'..'8' for rank
  blockedColor: Color;
  expiresAfterPly: number;
}

export interface ShadowCloak {
  square: Square;
  color: Color;
  expiresAfterPly: number;
}

export interface ChosenOneBuff {
  square: Square;
  color: Color;
  expiresAfterPly: number;
}

export interface PoisonCurse {
  square: Square;
  color: Color;
  turnsRemaining: number;
}

export interface ChaosLegalMove {
  from: Square;
  to: Square;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  isChosenOneMove?: boolean;
}

export interface TriggeredTileEvent {
  id: string;
  cardId: TileEffectId;
  square: Square;
  secondarySquare?: Square;
  byColor: Color;
  piece: PieceSymbol;
  resultPiece?: PieceSymbol;
  wardBroken?: boolean;
  hazardBlockedByExtraLife?: boolean;
  barrierAxis?: 'file' | 'rank';
  barrierTarget?: string;
  fizzled?: boolean;
  outcomeText: string;
  ply: number;
}

export type TriggeredCardEvent = TriggeredTileEvent;

export type PieceKillStyle =
  | 'topple_fade'
  | 'slice_horizontal'
  | 'slice_vertical'
  | 'explode'
  | 'shatter_glass';

export interface PieceKillEvent {
  id: string;
  square: Square;
  piece: PieceSymbol;
  color: Color;
  style: PieceKillStyle;
}

export type BossId =
  | 'boss-illusionist'
  | 'boss-storywalker'
  | 'boss-shapeshifter'
  | 'boss-overseer';

export interface BossTilePreset {
  deckLabel: string;
  cardCount: number;
  enabledCardIds: TileEffectId[];
  midMatchDrops: boolean;
}

export interface BossAbilityDef {
  id: BossId;
  title: string;
  accentHex: string;
  passiveName: string;
  passiveSummary: string;
  signatureName: string;
  signatureCondition: string;
  signatureSummary: string;
  signatureMaxCharges: number;
  aiStyleName: string;
  aiStyleSummary: string;
  tilePreset: BossTilePreset;
}

export interface BossMatchState {
  bossId: BossId;
  bossColor: Color;
  bossTurnsTaken: number;
  signatureChargesLeft: number;
  lastLostPiece: PieceSymbol | null;
  wasInCheckBeforeTurn: boolean;
}

export interface BossAbilityEvent {
  id: string;
  bossId: BossId;
  kind: 'passive' | 'signature';
  abilityName: string;
  square?: Square;
  secondarySquare?: Square;
  outcomeText: string;
  ply: number;
}

export interface BotProfile {
  id: string;
  name: string;
  elo: number;
  tier: string;
  description: string;
  depth: number;
  timeBudgetMs: number;
  quiescence: boolean;
  noiseCp: number;
  blunderRate: number;
  bookMaxPly: number;
  isBoss?: boolean;
  boss?: BossAbilityDef;
}

export interface MatchConfig {
  mode: GameMode;
  botId: string;
  playerColor: Color;
  autoFlipLocal: boolean;
  cardsEnabled: boolean;
  cardVisibility: TileVisibility;
  enabledCardIds: TileEffectId[];
  cardCount: number;
  midMatchDrops: boolean;
  timeControl: TimeControlId;
  seed: string;
}

export interface MatchSetup {
  botId: string;
  playerColor: Color;
  timeControl: TimeControlId;
  cardsEnabled: boolean;
  cardVisibility: TileVisibility;
  cardCount: number;
  midMatchDrops: boolean;
  enabledCardIds: TileEffectId[];
}

export interface BoardTheme {
  id: BoardThemeId;
  name: string;
  lightSquare: string;
  darkSquare: string;
  coordLight: string;
  coordDark: string;
  selected: string;
  lastMoveLight: string;
  lastMoveDark: string;
}

export interface MoveRecord {
  san: string;
  from: Square;
  to: Square;
  color: Color;
  piece: PieceSymbol;
  captured?: PieceSymbol;
  promotion?: PieceSymbol;
  cardTriggered?: TileEffectId;
  wardBroken?: boolean;
  bossTriggered?: 'passive' | 'signature';
}

export interface Snapshot {
  fen: string;
  traps: BoardTrap[];
  stasisLock: StasisLock | null;
  wards: WardShield[];
  lineBarrier: LineBarrier | null;
  shadowCloak: ShadowCloak | null;
  chosenOne: ChosenOneBuff | null;
  poisonedPieces: PoisonCurse[];
  lastMove: { from: Square; to: Square } | null;
  moves: MoveRecord[];
  uciTokens: string[];
  events: TriggeredTileEvent[];
  bossState?: BossMatchState | null;
  bossEvents?: BossAbilityEvent[];
}

export type SavedGameOutcome = 'win' | 'loss' | 'draw' | 'finished';

export interface SavedGameRecord {
  id: string;
  playedAt: number;
  mode: GameMode;
  botId?: string;
  opponentName: string;
  opponentSub?: string;
  playerColor: Color;
  outcome: SavedGameOutcome;
  resultLabel: string;
  moveCount: number;
  tilesTriggered: number;
  cardsEnabled: boolean;
  cardCount: number;
  cardVisibility: TileVisibility;
  timeControl: TimeControlId;
  pgn: string;
  config: MatchConfig;
  timeline: Snapshot[];
}

