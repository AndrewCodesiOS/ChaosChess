import type { Color, PieceSymbol, Square } from 'chess.js';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'GAME_OVER';

export type GameMode = 'bot' | 'local' | 'link' | 'p2p';

export type BoardThemeId = 'nordic' | 'sage' | 'obsidian';

export type PieceStyleId = 'architectural' | 'staunton';

export type TileEffectId =
  | 'false_floor'
  | 'stasis_snare'
  | 'phantom_warp'
  | 'shatter_hex'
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

export interface TriggeredTileEvent {
  id: string;
  cardId: TileEffectId;
  square: Square;
  secondarySquare?: Square;
  byColor: Color;
  piece: PieceSymbol;
  resultPiece?: PieceSymbol;
  wardBroken?: boolean;
  fizzled?: boolean;
  outcomeText: string;
  ply: number;
}

export type TriggeredCardEvent = TriggeredTileEvent;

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
  seed: string;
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
}
