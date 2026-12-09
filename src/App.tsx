import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import {
  ArrowLeftRight,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  ChevronUp,
  Copy,
  Crown,
  EyeOff,
  Flag,
  Heart,
  Lock,
  Moon,
  MoveUpRight,
  RotateCcw,
  Share2,
  Skull,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Undo2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { BOARD_THEMES } from './data/themes';
import {
  computeBotMove,
  evaluatePositionAccurate,
  getBotById,
  getMaterialSummary,
  type EvalResult,
} from './engine/chessEngine';
import {
  ALL_TILE_EFFECT_IDS,
  TILE_EFFECTS,
  applyFalseFloor,
  applyPawnAscension,
  applyPhantomWarp,
  applyPoisonPerish,
  applyReinforce,
  applyShatterHex,
  executeChosenOneMove,
  flipFenTurn,
  generateBoardTraps,
  generateMidMatchDrop,
  generateSeed,
  getChaosLegalMoves,
  pickLineBarrierAxis,
} from './engine/traps';
import {
  TIME_CONTROLS,
  type BoardThemeId,
  type BoardTrap,
  type ChosenOneBuff,
  type GameState,
  type LineBarrier,
  type MatchConfig,
  type MatchSetup,
  type MoveRecord,
  type PieceKillEvent,
  type PieceStyleId,
  type PoisonCurse,
  type SavedGameOutcome,
  type SavedGameRecord,
  type ShadowCloak,
  type Snapshot,
  type StasisLock,
  type TileEffectId,
  type TimeControlId,
  type TriggeredTileEvent,
  type WardShield,
} from './types/chess';
import {
  appendGameHistory,
  buildPgnFromMoves,
  clearGameHistory,
  deleteGameHistoryEntry,
  loadGameHistory,
} from './utils/history';
import { decodeDuelFromHash, encodeDuelLink } from './utils/linkDuel';
import { soundEngine } from './utils/sound';
import {
  applyMatchResultToStats,
  applyTileTriggerToStats,
  loadPlayerStats,
  resetPlayerStats,
  type PlayerStats,
} from './utils/stats';
import {
  ServerlessP2PClient,
  type P2PConnectionStatus,
  type P2PMessage,
} from './utils/webrtcP2P';
import { BotEmblem } from './components/BotEmblem';
import { BotsView } from './components/BotsView';
import { ChessBoard } from './components/ChessBoard';
import { ChessPiece } from './components/ChessPiece';
import { EvalBar } from './components/EvalBar';
import { FirstTimeIntro } from './components/FirstTimeIntro';
import { HistoryView } from './components/HistoryView';
import { MultiplayerView } from './components/MultiplayerView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { pickRandomKillStyle } from './components/PieceKillAnimation';
import { SplashScreen } from './components/SplashScreen';
import { TileArtwork } from './components/TileArtwork';
import { TilesConfigView } from './components/TilesConfigView';

type NavTab = 'play' | 'bots' | 'cards' | 'multiplayer' | 'history';

interface DealingState {
  active: boolean;
  batchTiles: BoardTrap[];
  baseVisibleCount: number;
  placedInBatch: number;
  activeIndex: number;
  isStamping: boolean;
}

const PREFS_KEY = 'gambit_prefs_v2';
const LEGACY_PREFS_KEY = 'gambit_prefs_v1';

interface StoredPrefs {
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  darkMode: boolean;
  soundOn: boolean;
  showArrow: boolean;
  boardSide: 'left' | 'right';
  botId: string;
}

function loadPrefs(): StoredPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StoredPrefs>;
      return {
        themeId: parsed.themeId && BOARD_THEMES[parsed.themeId] ? parsed.themeId : 'nordic',
        pieceStyle: parsed.pieceStyle === 'staunton' ? 'staunton' : 'architectural',
        darkMode: parsed.darkMode !== false,
        soundOn: parsed.soundOn !== false,
        showArrow: parsed.showArrow !== false,
        boardSide: parsed.boardSide === 'left' ? 'left' : 'right',
        botId: parsed.botId || 'club-1200',
      };
    }
    const legacyRaw = localStorage.getItem(LEGACY_PREFS_KEY);
    if (legacyRaw) {
      const parsed = JSON.parse(legacyRaw) as Partial<StoredPrefs>;
      return {
        themeId: parsed.themeId && BOARD_THEMES[parsed.themeId] ? parsed.themeId : 'nordic',
        pieceStyle: parsed.pieceStyle === 'staunton' ? 'staunton' : 'architectural',
        darkMode: true,
        soundOn: parsed.soundOn !== false,
        showArrow: parsed.showArrow !== false,
        boardSide: 'right',
        botId: parsed.botId || 'club-1200',
      };
    }
  } catch {
    // ignore
  }
  return {
    themeId: 'nordic',
    pieceStyle: 'architectural',
    darkMode: true,
    soundOn: true,
    showArrow: true,
    boardSide: 'right',
    botId: 'club-1200',
  };
}

const SAVED_BOT_GAME_KEY = 'chaos_chess_saved_bot_game_v1';
const INTRO_SEEN_KEY = 'chaos_chess_intro_seen_v1';

function hasSeenIntro(): boolean {
  try {
    return localStorage.getItem(INTRO_SEEN_KEY) === '1';
  } catch {
    return true;
  }
}

function markIntroSeen() {
  try {
    localStorage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

interface SavedBotMatch {
  v: 1;
  savedAt: number;
  config: MatchConfig;
  timeline: Snapshot[];
  clocks: { w: number; b: number } | null;
  orientation: Color;
}

function clearSavedBotMatch() {
  try {
    localStorage.removeItem(SAVED_BOT_GAME_KEY);
  } catch {
    // ignore storage errors
  }
}

function persistBotMatchState(state: {
  config: MatchConfig;
  timeline: Snapshot[];
  clocks: { w: number; b: number } | null;
  orientation: Color;
  gameState: GameState;
  isArchivedReview: boolean;
}) {
  if (state.isArchivedReview) return;
  if (state.config.mode !== 'bot') return;
  if (state.gameState !== 'PLAYING' || state.timeline.length <= 1) {
    clearSavedBotMatch();
    return;
  }
  try {
    const payload: SavedBotMatch = {
      v: 1,
      savedAt: Date.now(),
      config: state.config,
      timeline: state.timeline,
      clocks: state.clocks,
      orientation: state.orientation,
    };
    localStorage.setItem(SAVED_BOT_GAME_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

function loadSavedBotMatch(): SavedBotMatch | null {
  try {
    if (typeof window !== 'undefined' && decodeDuelFromHash(window.location.hash)) {
      return null;
    }
    const raw = localStorage.getItem(SAVED_BOT_GAME_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw) as Partial<SavedBotMatch>;
    if (
      parsed?.v !== 1 ||
      !parsed.config ||
      parsed.config.mode !== 'bot' ||
      !Array.isArray(parsed.timeline) ||
      parsed.timeline.length <= 1
    ) {
      clearSavedBotMatch();
      return null;
    }

    const sanitizedTimeline: Snapshot[] = [];
    for (const snap of parsed.timeline) {
      if (!snap || typeof snap.fen !== 'string') {
        clearSavedBotMatch();
        return null;
      }
      sanitizedTimeline.push({
        fen: snap.fen,
        traps: Array.isArray(snap.traps) ? snap.traps : [],
        stasisLock: snap.stasisLock ?? null,
        wards: Array.isArray(snap.wards) ? snap.wards : [],
        lineBarrier: snap.lineBarrier ?? null,
        shadowCloak: snap.shadowCloak ?? null,
        chosenOne: snap.chosenOne ?? null,
        poisonedPieces: Array.isArray(snap.poisonedPieces) ? snap.poisonedPieces : [],
        lastMove: snap.lastMove ?? null,
        moves: Array.isArray(snap.moves) ? snap.moves : [],
        uciTokens: Array.isArray(snap.uciTokens) ? snap.uciTokens : [],
        events: Array.isArray(snap.events) ? snap.events : [],
      });
    }

    const latestSnap = sanitizedTimeline[sanitizedTimeline.length - 1];
    const checkBoard = new Chess(latestSnap.fen);
    if (checkBoard.isGameOver()) {
      clearSavedBotMatch();
      return null;
    }

    const rawCfg = parsed.config;
    const validCardIds = Array.isArray(rawCfg.enabledCardIds)
      ? rawCfg.enabledCardIds.filter((id): id is TileEffectId => id in TILE_EFFECTS)
      : [];
    const timeControl: TimeControlId =
      rawCfg.timeControl && rawCfg.timeControl in TIME_CONTROLS ? rawCfg.timeControl : 'untimed';
    const playerColor: Color = rawCfg.playerColor === 'b' ? 'b' : 'w';

    const sanitizedConfig: MatchConfig = {
      mode: 'bot',
      botId: typeof rawCfg.botId === 'string' && rawCfg.botId ? rawCfg.botId : 'club-1200',
      playerColor,
      autoFlipLocal: Boolean(rawCfg.autoFlipLocal),
      cardsEnabled: Boolean(rawCfg.cardsEnabled),
      cardVisibility: rawCfg.cardVisibility === 'revealed' ? 'revealed' : 'hidden',
      enabledCardIds: validCardIds.length > 0 ? validCardIds : [...ALL_TILE_EFFECT_IDS],
      cardCount:
        typeof rawCfg.cardCount === 'number' && Number.isFinite(rawCfg.cardCount)
          ? Math.max(2, Math.min(16, Math.round(rawCfg.cardCount)))
          : 4,
      midMatchDrops: Boolean(rawCfg.midMatchDrops),
      timeControl,
      seed: typeof rawCfg.seed === 'string' && rawCfg.seed ? rawCfg.seed : generateSeed(),
    };

    const tc = TIME_CONTROLS[timeControl] ?? TIME_CONTROLS.untimed;
    let clocks: { w: number; b: number } | null = null;
    if (tc.initialMs > 0) {
      if (
        parsed.clocks &&
        typeof parsed.clocks.w === 'number' &&
        typeof parsed.clocks.b === 'number' &&
        parsed.clocks.w > 0 &&
        parsed.clocks.b > 0
      ) {
        clocks = { w: parsed.clocks.w, b: parsed.clocks.b };
      } else {
        clocks = { w: tc.initialMs, b: tc.initialMs };
      }
    }

    const orientation: Color =
      parsed.orientation === 'w' || parsed.orientation === 'b' ? parsed.orientation : playerColor;

    return {
      v: 1,
      savedAt: typeof parsed.savedAt === 'number' ? parsed.savedAt : Date.now(),
      config: sanitizedConfig,
      timeline: sanitizedTimeline,
      clocks,
      orientation,
    };
  } catch {
    clearSavedBotMatch();
    return null;
  }
}

function makeInitialSnapshot(traps: BoardTrap[]): Snapshot {
  return {
    fen: new Chess().fen(),
    traps,
    stasisLock: null,
    wards: [],
    lineBarrier: null,
    shadowCloak: null,
    chosenOne: null,
    poisonedPieces: [],
    lastMove: null,
    moves: [],
    uciTokens: [],
    events: [],
  };
}

function formatClock(ms: number): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.ceil(clamped / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);
  const restoredMatch = useMemo(() => loadSavedBotMatch(), []);

  // Navigation & visual preferences
  const [activeTab, setActiveTab] = useState<NavTab>('play');
  const [showSplash, setShowSplash] = useState<boolean>(true);
  const [showIntro, setShowIntro] = useState<boolean>(false);
  const pendingFirstTimeIntroRef = useRef<boolean>(
    !hasSeenIntro() &&
      !restoredMatch &&
      !(typeof window !== 'undefined' && decodeDuelFromHash(window.location.hash))
  );
  const [darkMode, setDarkMode] = useState<boolean>(initialPrefs.darkMode);
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>(initialPrefs.themeId);
  const [pieceStyle, setPieceStyle] = useState<PieceStyleId>(initialPrefs.pieceStyle);
  const [soundOn, setSoundOn] = useState<boolean>(initialPrefs.soundOn);
  const [showArrow, setShowArrow] = useState<boolean>(initialPrefs.showArrow);
  const [boardSide, setBoardSide] = useState<'left' | 'right'>(initialPrefs.boardSide);
  const [showAppearance, setShowAppearance] = useState<boolean>(false);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
    if (pendingFirstTimeIntroRef.current) {
      pendingFirstTimeIntroRef.current = false;
      setShowIntro(true);
    }
  }, []);

  const handleCloseIntro = useCallback((goToSetup: boolean) => {
    markIntroSeen();
    setShowIntro(false);
    if (goToSetup) {
      setActiveTab('bots');
    }
  }, []);

  // Personal offline stats & saved game history
  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const [history, setHistory] = useState<SavedGameRecord[]>(() => loadGameHistory());
  const [isArchivedReview, setIsArchivedReview] = useState<boolean>(false);
  const matchRecordedRef = useRef<boolean>(false);

  // Match configuration (restored automatically if an in-progress bot match was saved)
  const [config, setConfig] = useState<MatchConfig>(
    () =>
      restoredMatch?.config ?? {
        mode: 'bot',
        botId: initialPrefs.botId,
        playerColor: 'w',
        autoFlipLocal: true,
        cardsEnabled: false,
        cardVisibility: 'hidden',
        enabledCardIds: [...ALL_TILE_EFFECT_IDS],
        cardCount: 4,
        midMatchDrops: false,
        timeControl: 'untimed',
        seed: generateSeed(),
      }
  );

  // Shared pre-match draft shared between Bots & Tiles tabs so picking both before starting never interrupts an active game
  const [setup, setSetup] = useState<MatchSetup>(() => {
    const base = restoredMatch?.config;
    return {
      botId: base?.botId ?? initialPrefs.botId,
      playerColor: base?.playerColor ?? 'w',
      timeControl: base?.timeControl ?? 'untimed',
      cardsEnabled: base?.cardsEnabled ?? false,
      cardVisibility: base?.cardVisibility ?? 'hidden',
      cardCount: base?.cardCount ?? 4,
      midMatchDrops: base?.midMatchDrops ?? false,
      enabledCardIds: base?.enabledCardIds ?? [...ALL_TILE_EFFECT_IDS],
    };
  });

  const handleUpdateSetup = useCallback((patch: Partial<MatchSetup>) => {
    setSetup((prev) => ({ ...prev, ...patch }));
  }, []);

  // Complete move timeline (index 0 = starting position, last index = live game state)
  const [timeline, setTimeline] = useState<Snapshot[]>(
    () => restoredMatch?.timeline ?? [makeInitialSnapshot([])]
  );
  const [viewPly, setViewPly] = useState<number>(() =>
    restoredMatch ? restoredMatch.timeline.length - 1 : 0
  );

  const [gameState, setGameState] = useState<GameState>('PLAYING');
  const [orientation, setOrientation] = useState<Color>(() => restoredMatch?.orientation ?? 'w');
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [timedOutBy, setTimedOutBy] = useState<Color | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState<boolean>(false);

  // Optional chess clocks (null when Untimed)
  const [clocks, setClocks] = useState<{ w: number; b: number } | null>(
    () => restoredMatch?.clocks ?? null
  );

  const [activeReveal, setActiveReveal] = useState<TriggeredTileEvent | null>(null);
  const [expandedEffect, setExpandedEffect] = useState<boolean>(false);
  const [activeAnimation, setActiveAnimation] = useState<TriggeredTileEvent | null>(null);
  const [activeKills, setActiveKills] = useState<PieceKillEvent[]>([]);
  const [gmReactionId, setGmReactionId] = useState<string | null>(null);
  const [dealingState, setDealingState] = useState<DealingState>({
    active: false,
    batchTiles: [],
    baseVisibleCount: 0,
    placedInBatch: 0,
    activeIndex: -1,
    isStamping: false,
  });
  const dealTimersRef = useRef<number[]>([]);
  const moveListRef = useRef<HTMLDivElement | null>(null);
  const [statusHint, setStatusHint] = useState<string | null>(() => {
    if (!restoredMatch) return null;
    const latestMoves = restoredMatch.timeline[restoredMatch.timeline.length - 1].moves.length;
    const moveNum = Math.max(1, Math.ceil(latestMoves / 2));
    return `Resumed saved match vs ${getBotById(restoredMatch.config.botId).name} (Move ${moveNum}).`;
  });
  const [linkCopied, setLinkCopied] = useState(false);
  const [pgnCopied, setPgnCopied] = useState(false);

  // Serverless WebRTC P2P
  const p2pRef = useRef<ServerlessP2PClient | null>(null);
  const [p2pStatus, setP2pStatus] = useState<P2PConnectionStatus>('idle');
  const [p2pMyColor, setP2pMyColor] = useState<Color>('w');

  // Persist visual preferences & sync dark class
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    soundEngine.enabled = soundOn;
    try {
      const data: StoredPrefs = {
        themeId: boardThemeId,
        pieceStyle,
        darkMode,
        soundOn,
        showArrow,
        boardSide,
        botId: config.botId,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota
    }
  }, [darkMode, boardThemeId, pieceStyle, soundOn, showArrow, boardSide, config.botId]);

  // Keep latest match state in a ref so unload/background listeners always flush live clocks
  const latestMatchRef = useRef({
    config,
    timeline,
    clocks,
    orientation,
    gameState,
    isArchivedReview,
  });
  latestMatchRef.current = {
    config,
    timeline,
    clocks,
    orientation,
    gameState,
    isArchivedReview,
  };

  // Auto-save in-progress bot match whenever moves, orientation, config, or game state change
  useEffect(() => {
    persistBotMatchState(latestMatchRef.current);
  }, [config, timeline, orientation, gameState, isArchivedReview]);

  // Flush exact live clocks & state when tab/PWA is backgrounded, refreshed, or closed
  useEffect(() => {
    const flushSavedBotMatch = () => {
      persistBotMatchState(latestMatchRef.current);
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        flushSavedBotMatch();
      }
    };
    window.addEventListener('pagehide', flushSavedBotMatch);
    window.addEventListener('beforeunload', flushSavedBotMatch);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('pagehide', flushSavedBotMatch);
      window.removeEventListener('beforeunload', flushSavedBotMatch);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, []);

  // Live snapshot (always latest move) vs Displayed snapshot (can scrub backward/forward)
  const livePly = timeline.length - 1;
  const clampedViewPly = Math.max(0, Math.min(viewPly, livePly));
  const isReviewingHistory = clampedViewPly < livePly;

  const liveSnap = timeline[livePly];
  const viewedSnap = timeline[clampedViewPly];

  const liveChess = useMemo(() => new Chess(liveSnap.fen), [liveSnap.fen]);
  const viewedChess = useMemo(() => new Chess(viewedSnap.fen), [viewedSnap.fen]);

  const currentTurn = liveChess.turn();
  const material = useMemo(() => getMaterialSummary(viewedChess), [viewedChess]);
  const activeBot = useMemo(() => getBotById(config.botId), [config.botId]);
  const boardTheme = BOARD_THEMES[boardThemeId];
  const isCardsLocked = gameState === 'PLAYING' && livePly > 0;

  // Accurate live evaluation for the viewed position (cached per FEN for instant move scrubbing)
  const evalCacheRef = useRef<Map<string, EvalResult>>(new Map());
  const [liveEval, setLiveEval] = useState<EvalResult>({ cp: 15, mateIn: null });

  useEffect(() => {
    const fenKey = viewedSnap.fen;
    const cached = evalCacheRef.current.get(fenKey);
    if (cached) {
      setLiveEval(cached);
      return;
    }

    let cancelled = false;
    evaluatePositionAccurate(fenKey).then((result) => {
      if (cancelled) return;
      if (evalCacheRef.current.size > 160) {
        evalCacheRef.current.clear();
      }
      evalCacheRef.current.set(fenKey, result);
      setLiveEval(result);
    });

    return () => {
      cancelled = true;
    };
  }, [viewedSnap.fen]);

  // Chess clock countdown (ticks once the first move has been played)
  useEffect(() => {
    if (
      !clocks ||
      config.timeControl === 'untimed' ||
      gameState !== 'PLAYING' ||
      dealingState.active ||
      showSplash ||
      showIntro ||
      livePly === 0
    ) {
      return;
    }

    let lastTick = performance.now();
    const timer = window.setInterval(() => {
      const now = performance.now();
      const dt = now - lastTick;
      lastTick = now;

      setClocks((prev) => {
        if (!prev) return null;
        const remaining = Math.max(0, prev[currentTurn] - dt);
        if (remaining <= 0) {
          window.clearInterval(timer);
          setTimedOutBy(currentTurn);
          setGameState('GAME_OVER');
          setShowGameOverModal(true);
          soundEngine.playTimeout();
          return { ...prev, [currentTurn]: 0 };
        }
        return { ...prev, [currentTurn]: remaining };
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [
    clocks !== null,
    config.timeControl,
    currentTurn,
    dealingState.active,
    gameState,
    livePly,
    showIntro,
    showSplash,
  ]);

  // Record finished match into personal stats (bot games) and full Game History (all modes)
  useEffect(() => {
    if (gameState !== 'GAME_OVER' || matchRecordedRef.current || isArchivedReview) return;
    if (livePly === 0) return;

    matchRecordedRef.current = true;

    let winnerColor: Color | null = null;
    let resultLabel = 'Match complete';

    if (timedOutBy) {
      winnerColor = timedOutBy === 'w' ? 'b' : 'w';
      resultLabel = `${winnerColor === 'w' ? 'White' : 'Black'} wins on time`;
    } else if (resignedBy) {
      winnerColor = resignedBy === 'w' ? 'b' : 'w';
      resultLabel = `${winnerColor === 'w' ? 'White' : 'Black'} wins by resignation`;
    } else if (liveChess.isCheckmate()) {
      winnerColor = currentTurn === 'w' ? 'b' : 'w';
      resultLabel = `Checkmate — ${winnerColor === 'w' ? 'White' : 'Black'} wins`;
    } else if (liveChess.isStalemate()) {
      resultLabel = 'Draw by stalemate';
    } else if (liveChess.isThreefoldRepetition()) {
      resultLabel = 'Draw by repetition';
    } else if (liveChess.isInsufficientMaterial()) {
      resultLabel = 'Draw — insufficient material';
    } else if (liveChess.isDraw()) {
      resultLabel = 'Match drawn';
    }

    let outcome: SavedGameOutcome = 'finished';
    if (config.mode === 'bot') {
      const botOutcome: 'win' | 'loss' | 'draw' =
        winnerColor === null ? 'draw' : winnerColor === config.playerColor ? 'win' : 'loss';
      outcome = botOutcome;

      const playerMoves = liveSnap.moves.filter((m) => m.color === config.playerColor).length;
      const playerCaptures = liveSnap.moves.filter(
        (m) => m.color === config.playerColor && Boolean(m.captured)
      ).length;

      setStats((prev) =>
        applyMatchResultToStats(prev, {
          outcome: botOutcome,
          botId: config.botId,
          isChaos: config.cardsEnabled,
          playerMoves,
          playerCaptures,
        })
      );
    } else if (config.mode === 'p2p') {
      outcome = winnerColor === null ? 'draw' : winnerColor === p2pMyColor ? 'win' : 'loss';
    } else {
      outcome = winnerColor === null ? 'draw' : 'finished';
    }

    const bot = config.mode === 'bot' ? getBotById(config.botId) : null;
    const opponentName = bot
      ? bot.name
      : config.mode === 'local'
        ? 'Pass & Play'
        : config.mode === 'link'
          ? 'Link Duel'
          : 'Live Opponent';
    const opponentSub = bot ? `${bot.elo}` : undefined;

    const savedRecord: SavedGameRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      playedAt: Date.now(),
      mode: config.mode,
      botId: bot?.id,
      opponentName,
      opponentSub,
      playerColor: config.mode === 'p2p' ? p2pMyColor : config.playerColor,
      outcome,
      resultLabel,
      moveCount: liveSnap.moves.length,
      tilesTriggered: liveSnap.events.length,
      cardsEnabled: config.cardsEnabled,
      cardCount: config.cardCount,
      cardVisibility: config.cardVisibility,
      timeControl: config.timeControl,
      pgn: buildPgnFromMoves(liveSnap.moves),
      config,
      timeline,
    };

    setHistory((prev) => appendGameHistory(prev, savedRecord));
  }, [
    config,
    currentTurn,
    gameState,
    isArchivedReview,
    liveChess,
    livePly,
    liveSnap.events.length,
    liveSnap.moves,
    p2pMyColor,
    resignedBy,
    timedOutBy,
    timeline,
  ]);

  // Keyboard arrow navigation (Left/Right/Up/Down/Home/End)
  useEffect(() => {
    if (activeTab !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setViewPly((p) => Math.max(0, p - 1));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setViewPly((p) => Math.min(livePly, p + 1));
      } else if (e.key === 'Home' || e.key === 'ArrowUp') {
        e.preventDefault();
        setViewPly(0);
      } else if (e.key === 'End' || e.key === 'ArrowDown') {
        e.preventDefault();
        setViewPly(livePly);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeTab, livePly]);

  // Clear transient status hint (pause timer while splash/intro covers screen)
  useEffect(() => {
    if (!statusHint || showSplash || showIntro) return;
    const t = window.setTimeout(() => setStatusHint(null), 3200);
    return () => window.clearTimeout(t);
  }, [showIntro, showSplash, statusHint]);

  // Auto-dismiss triggered tile reveal banner after 6.5s (pauses while expanded so user can read comfortably)
  useEffect(() => {
    if (!activeReveal || expandedEffect) return;
    const t = window.setTimeout(() => setActiveReveal(null), 6500);
    return () => window.clearTimeout(t);
  }, [activeReveal, expandedEffect]);

  // Auto-clear square animation overlay after animation finishes (False Floor runs longer for visibility)
  useEffect(() => {
    if (!activeAnimation) return;
    const durationMs = activeAnimation.cardId === 'false_floor' ? 2050 : 1320;
    const t = window.setTimeout(() => setActiveAnimation(null), durationMs);
    return () => window.clearTimeout(t);
  }, [activeAnimation]);

  // Auto-clear RNG piece kill animations after ~1.6s
  useEffect(() => {
    if (activeKills.length === 0) return;
    const t = window.setTimeout(() => setActiveKills([]), 1620);
    return () => window.clearTimeout(t);
  }, [activeKills]);

  // Auto-clear Game Master hazard reaction overlay
  useEffect(() => {
    if (!gmReactionId) return;
    const t = window.setTimeout(() => setGmReactionId(null), 1150);
    return () => window.clearTimeout(t);
  }, [gmReactionId]);

  const clearDealTimers = useCallback(() => {
    for (const id of dealTimersRef.current) {
      window.clearTimeout(id);
    }
    dealTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearDealTimers();
  }, [clearDealTimers]);

  const runDealingChoreography = useCallback(
    (batchTiles: BoardTrap[], baseVisibleCount: number) => {
      clearDealTimers();

      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (batchTiles.length === 0 || prefersReducedMotion) {
        setDealingState({
          active: false,
          batchTiles,
          baseVisibleCount,
          placedInBatch: batchTiles.length,
          activeIndex: batchTiles.length,
          isStamping: false,
        });
        return;
      }

      const count = batchTiles.length;
      const stepMs = count <= 4 ? 235 : count <= 8 ? 175 : 115;
      const stampOffset = count >= 8 ? 60 : 95;
      const liftOffset = count >= 8 ? 45 : 75;

      setDealingState({
        active: true,
        batchTiles,
        baseVisibleCount,
        placedInBatch: 0,
        activeIndex: -1,
        isStamping: false,
      });

      for (let i = 0; i < count; i++) {
        const moveAt = 40 + i * stepMs;
        const stampAt = moveAt + stampOffset;
        const liftAt = stampAt + liftOffset;

        dealTimersRef.current.push(
          window.setTimeout(() => {
            setDealingState((prev) => ({
              ...prev,
              active: true,
              activeIndex: i,
              isStamping: false,
            }));
          }, moveAt)
        );

        dealTimersRef.current.push(
          window.setTimeout(() => {
            soundEngine.playTilePlace(i);
            setDealingState((prev) => ({
              ...prev,
              active: true,
              placedInBatch: i + 1,
              activeIndex: i,
              isStamping: true,
            }));
          }, stampAt)
        );

        dealTimersRef.current.push(
          window.setTimeout(() => {
            setDealingState((prev) => ({
              ...prev,
              isStamping: false,
            }));
          }, liftAt)
        );
      }

      const exitAt = 40 + count * stepMs + 50;
      const doneAt = exitAt + 190;

      dealTimersRef.current.push(
        window.setTimeout(() => {
          setDealingState((prev) => ({
            ...prev,
            active: true,
            placedInBatch: count,
            activeIndex: count,
            isStamping: false,
          }));
        }, exitAt)
      );

      dealTimersRef.current.push(
        window.setTimeout(() => {
          setDealingState((prev) => ({
            ...prev,
            active: false,
            placedInBatch: count,
            activeIndex: count,
            isStamping: false,
          }));
        }, doneAt)
      );
    },
    [clearDealTimers]
  );

  /**
   * Executes a move cleanly on an explicit snapshot, applying Extra Life,
   * Chosen One, Line Barrier, Shadow Cloak, and all 12 King-immune Tile Effects deterministically.
   */
  const applyMoveToState = useCallback(
    (
      state: Snapshot,
      from: Square,
      to: Square,
      promotion: PieceSymbol | undefined,
      matchCfg: MatchConfig
    ): {
      ok: boolean;
      next?: Snapshot & {
        triggeredEvent: TriggeredTileEvent | null;
        kills: PieceKillEvent[];
        droppedTiles: BoardTrap[];
        sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover';
        isGameOver: boolean;
      };
    } => {
      const board = new Chess(state.fen);
      const movingColor = board.turn();
      const oppColor: Color = movingColor === 'w' ? 'b' : 'w';
      const targetPiece = board.get(to);
      const nextPly = state.moves.length + 1;

      const legalMoves = getChaosLegalMoves(board, {
        stasisLock: state.stasisLock,
        lineBarrier: state.lineBarrier,
        shadowCloak: state.shadowCloak,
        chosenOne: state.chosenOne,
      });

      const matching = legalMoves.find(
        (m) =>
          m.from === from &&
          m.to === to &&
          (!m.promotion || m.promotion === (promotion || 'q'))
      );
      if (!matching) {
        return { ok: false };
      }

      const pieceNames: Record<PieceSymbol, string> = {
        p: 'Pawn',
        n: 'Knight',
        b: 'Bishop',
        r: 'Rook',
        q: 'Queen',
        k: 'King',
      };

      const nextBarrierBase =
        state.lineBarrier && nextPly >= state.lineBarrier.expiresAfterPly
          ? null
          : state.lineBarrier;
      const nextCloakBase =
        state.shadowCloak && nextPly >= state.shadowCloak.expiresAfterPly
          ? null
          : state.shadowCloak;
      const nextChosenBase =
        state.chosenOne &&
        (state.chosenOne.color === movingColor || nextPly >= state.chosenOne.expiresAfterPly)
          ? null
          : state.chosenOne;

      // Check Extra Life interception on enemy capture
      const wardIndex = state.wards.findIndex(
        (w) => w.square === to && targetPiece && w.color === targetPiece.color
      );
      if (wardIndex !== -1) {
        let nextWards = state.wards.filter((_, idx) => idx !== wardIndex);
        const nextFen = flipFenTurn(board.fen(), oppColor);
        board.load(nextFen);
        let nextLock =
          state.stasisLock && nextPly >= state.stasisLock.expiresAfterPly
            ? null
            : state.stasisLock;
        let nextCloak = nextCloakBase;
        let nextChosen = nextChosenBase;

        const record: MoveRecord = {
          san: `${matching.piece === 'p' ? '' : matching.piece.toUpperCase()}×${to} (Life)`,
          from,
          to,
          color: movingColor,
          piece: matching.piece,
          wardBroken: true,
        };
        const evt: TriggeredTileEvent = {
          id: `${nextPly}-extralife`,
          cardId: 'aegis_ward',
          square: to,
          byColor: targetPiece ? targetPiece.color : oppColor,
          piece: targetPiece ? targetPiece.type : matching.piece,
          wardBroken: true,
          outcomeText: `Extra Life on ${to} absorbed the capture and shattered!`,
          ply: nextPly,
        };

        // Tick existing poisons belonging to the player whose turn just ended
        const nextPoisoned: PoisonCurse[] = [];
        const poisonNotes: string[] = [];
        const bounceKills: PieceKillEvent[] = [];
        for (const curse of state.poisonedPieces) {
          const occupant = board.get(curse.square);
          if (!occupant || occupant.color !== curse.color || occupant.type === 'k') continue;
          if (curse.color !== movingColor) {
            nextPoisoned.push(curse);
            continue;
          }
          const remaining = curse.turnsRemaining - 1;
          if (remaining > 0) {
            nextPoisoned.push({ ...curse, turnsRemaining: remaining });
          } else {
            const lifeIdx = nextWards.findIndex(
              (w) => w.square === curse.square && w.color === curse.color
            );
            if (lifeIdx !== -1) {
              nextWards = nextWards.filter((_, idx) => idx !== lifeIdx);
              poisonNotes.push(
                `Extra Life on ${curse.square} shattered to cure the ${pieceNames[occupant.type]} of Poison!`
              );
            } else {
              const perished = applyPoisonPerish(board, curse.square, curse.color);
              if (perished) {
                if (nextLock?.square === curse.square) nextLock = null;
                if (nextCloak?.square === curse.square) nextCloak = null;
                if (nextChosen?.square === curse.square) nextChosen = null;
                bounceKills.push({
                  id: `${nextPly}-kill-poison-${curse.square}-${Date.now()}`,
                  square: curse.square,
                  piece: perished,
                  color: curse.color,
                  style: pickRandomKillStyle(),
                });
                poisonNotes.push(
                  `Poison claimed the ${pieceNames[perished]} on ${curse.square} after 3 turns!`
                );
              } else {
                nextPoisoned.push({ ...curse, turnsRemaining: 1 });
              }
            }
          }
        }
        if (poisonNotes.length > 0) {
          evt.outcomeText = `${evt.outcomeText} ${poisonNotes.join(' ')}`;
        }

        const isOverAfterBounce = board.isGameOver();

        return {
          ok: true,
          next: {
            fen: board.fen(),
            traps: state.traps,
            stasisLock: nextLock,
            wards: nextWards,
            lineBarrier: nextBarrierBase,
            shadowCloak: nextCloak,
            chosenOne: nextChosen,
            poisonedPieces: nextPoisoned,
            moves: [...state.moves, record],
            uciTokens: [...state.uciTokens, `ward:${from}${to}`],
            events: [evt, ...state.events],
            lastMove: { from, to },
            triggeredEvent: evt,
            kills: bounceKills,
            droppedTiles: [],
            sound: isOverAfterBounce ? 'gameover' : 'tile',
            isGameOver: isOverAfterBounce,
          },
        };
      }

      // Execute either Chosen One Queen-ray move or standard chess.js move
      let executed: {
        piece: PieceSymbol;
        captured?: PieceSymbol;
        promotion?: PieceSymbol;
        san: string;
        isEnPassant?: boolean;
      } | null = null;

      if (matching.isChosenOneMove) {
        executed = executeChosenOneMove(board, from, to, promotion);
      } else {
        const std = board.move({
          from,
          to,
          promotion: matching.promotion ? promotion || 'q' : undefined,
        });
        if (std) {
          executed = {
            piece: std.piece,
            captured: std.captured,
            promotion: std.promotion,
            san: std.san,
            isEnPassant: std.flags.includes('e'),
          };
        }
      }

      if (!executed) return { ok: false };

      const kills: PieceKillEvent[] = [];
      if (executed.captured) {
        const capturedSquare = (
          executed.isEnPassant ? `${to[0]}${from[1]}` : to
        ) as Square;
        kills.push({
          id: `${nextPly}-kill-cap-${capturedSquare}-${Date.now()}`,
          square: capturedSquare,
          piece: executed.captured,
          color: oppColor,
          style: pickRandomKillStyle(),
        });
      }

      let nextWards = state.wards
        .filter((w) => w.square !== to)
        .map((w) => (w.square === from ? { ...w, square: to } : w));

      let existingPoisons: PoisonCurse[] = state.poisonedPieces
        .filter((p) => p.square !== to)
        .map((p) => (p.square === from ? { ...p, square: to } : p));
      let newlyAppliedPoison: PoisonCurse | null = null;

      let nextLock =
        state.stasisLock && nextPly >= state.stasisLock.expiresAfterPly
          ? null
          : state.stasisLock;
      if (nextLock && nextLock.square === to) {
        nextLock = null;
      }

      let nextLineBarrier = nextBarrierBase;
      let nextShadowCloak = nextCloakBase;
      if (nextShadowCloak && nextShadowCloak.square === from) {
        nextShadowCloak = { ...nextShadowCloak, square: to };
      }
      let nextChosenOne = nextChosenBase;
      if (nextChosenOne && nextChosenOne.square === to) {
        nextChosenOne = null;
      }

      let nextTraps = state.traps;
      let triggeredEvent: TriggeredTileEvent | null = null;
      let sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover' = executed.captured
        ? 'capture'
        : 'move';

      // Kings are completely immune to Tile Effects (stepping with a King leaves the tile untouched)
      if (matchCfg.cardsEnabled && executed.piece !== 'k') {
        const trapIdx = state.traps.findIndex((t) => t.square === to && !t.triggered);
        if (trapIdx !== -1) {
          const trap = state.traps[trapIdx];
          nextTraps = state.traps.map((t, i) =>
            i === trapIdx ? { ...t, triggered: true, triggeredBy: movingColor } : t
          );

          const tileDef = TILE_EFFECTS[trap.cardId];
          const extraLifeIdx = nextWards.findIndex(
            (w) => w.square === to && w.color === movingColor
          );

          // Extra Life absorbs any Tile Hazard!
          if (tileDef.kind === 'hazard' && extraLifeIdx !== -1) {
            nextWards = nextWards.filter((_, idx) => idx !== extraLifeIdx);
            triggeredEvent = {
              id: `${nextPly}-life-block-${Date.now()}`,
              cardId: trap.cardId,
              square: to,
              byColor: movingColor,
              piece: executed.piece,
              wardBroken: true,
              hazardBlockedByExtraLife: true,
              outcomeText: `Extra Life shattered to save the ${pieceNames[executed.piece]} from ${tileDef.name}!`,
              ply: nextPly,
            };
            sound = 'tile';
          } else {
            let outcomeText = tileDef.summary;
            let secondarySquare: Square | undefined;
            let resultPiece: PieceSymbol | undefined;
            let barrierAxis: 'file' | 'rank' | undefined;
            let barrierTarget: string | undefined;
            let fizzled = false;

            if (trap.cardId === 'false_floor') {
              const dropped = applyFalseFloor(board, to, movingColor, executed.piece);
              if (dropped) {
                nextWards = nextWards.filter((w) => w.square !== to);
                existingPoisons = existingPoisons.filter((p) => p.square !== to);
                outcomeText = `False Floor collapsed! The ${pieceNames[executed.piece]} fell through the board and was lost.`;
              } else {
                fizzled = true;
                outcomeText = `False Floor crumbled, but the ${pieceNames[executed.piece]} clung to the ledge to shield its King.`;
              }
            } else if (trap.cardId === 'line_barrier') {
              const axis = pickLineBarrierAxis(`${matchCfg.seed}:barrier:${nextPly}:${to}`);
              const target = axis === 'file' ? to[0] : to[1];
              barrierAxis = axis;
              barrierTarget = target;
              nextLineBarrier = {
                axis,
                target,
                blockedColor: oppColor,
                expiresAfterPly: nextPly + 1,
              };
              const lineDesc = axis === 'file' ? `file ${target.toUpperCase()}` : `rank ${target}`;
              outcomeText = `Line Barrier sealed ${lineDesc}—enemy pieces cannot land along it next turn!`;
            } else if (trap.cardId === 'chosen_one') {
              if (executed.piece === 'q') {
                nextWards = [
                  ...nextWards.filter((w) => w.square !== to),
                  { square: to, color: movingColor },
                ];
                outcomeText = `Chosen One blessed the Queen with an Extra Life shield!`;
              } else {
                nextChosenOne = {
                  square: to,
                  color: movingColor,
                  expiresAfterPly: nextPly + 2,
                };
                outcomeText = `Chosen One crowned the ${pieceNames[executed.piece]}—it moves like a Queen on its owner’s next turn!`;
              }
            } else if (trap.cardId === 'shadow_cloak') {
              nextShadowCloak = {
                square: to,
                color: movingColor,
                expiresAfterPly: nextPly + 1,
              };
              outcomeText = `Shadow Cloak veiled the ${pieceNames[executed.piece]}—enemy pieces cannot capture it next turn.`;
            } else if (trap.cardId === 'tempo_surge') {
              if (!board.inCheck() && !board.isGameOver()) {
                const surgedFen = flipFenTurn(board.fen(), movingColor);
                board.load(surgedFen);
                outcomeText = `${movingColor === 'w' ? 'White' : 'Black'} triggered Tempo Surge and moves again!`;
              } else {
                fizzled = true;
                outcomeText = `Tempo Surge fizzled while the opponent King is in check.`;
              }
            } else if (trap.cardId === 'stasis_snare') {
              nextLock = {
                square: to,
                color: movingColor,
                expiresAfterPly: nextPly + 2,
              };
              outcomeText = `Stasis Snare froze the ${pieceNames[executed.piece]} in place for its owner’s next turn.`;
            } else if (trap.cardId === 'aegis_ward') {
              nextWards = [
                ...nextWards.filter((w) => w.square !== to),
                { square: to, color: movingColor },
              ];
              outcomeText = `Extra Life shields the ${pieceNames[executed.piece]} against the next capture or Tile Hazard.`;
            } else if (trap.cardId === 'phantom_warp') {
              const dest = applyPhantomWarp(
                board,
                to,
                movingColor,
                executed.piece,
                `${matchCfg.seed}:${nextPly}:${to}`
              );
              if (dest) {
                secondarySquare = dest;
                nextWards = nextWards.map((w) => (w.square === to ? { ...w, square: dest } : w));
                existingPoisons = existingPoisons.map((p) =>
                  p.square === to ? { ...p, square: dest } : p
                );
                outcomeText = `Phantom Warp pulled the ${pieceNames[executed.piece]} back to its home ranks.`;
              } else {
                fizzled = true;
                outcomeText = `Phantom Warp flickered—no safe home square was open.`;
              }
            } else if (trap.cardId === 'shatter_hex') {
              const res = applyShatterHex(board, to, movingColor, executed.piece);
              if (res?.kind === 'demoted') {
                resultPiece = res.newPiece;
                outcomeText = `Shatter Hex cracked the ${pieceNames[executed.piece]} down into a ${pieceNames[res.newPiece]}!`;
              } else if (res?.kind === 'pushed_back') {
                secondarySquare = res.square;
                nextWards = nextWards.map((w) =>
                  w.square === to ? { ...w, square: res.square } : w
                );
                existingPoisons = existingPoisons.map((p) =>
                  p.square === to ? { ...p, square: res.square } : p
                );
                outcomeText = `Shatter Hex knocked the Pawn back one rank!`;
              } else {
                fizzled = true;
                outcomeText = `The ${pieceNames[executed.piece]} resisted Shatter Hex.`;
              }
            } else if (trap.cardId === 'poison_curse') {
              existingPoisons = existingPoisons.filter((p) => p.square !== to);
              newlyAppliedPoison = {
                square: to,
                color: movingColor,
                turnsRemaining: 3,
              };
              outcomeText = `Poison infected the ${pieceNames[executed.piece]} on ${to}—it will perish at the end of 3 of its owner’s turns!`;
            } else if (trap.cardId === 'pawn_ascension') {
              const res = applyPawnAscension(board, to, movingColor, executed.piece);
              if (res?.kind === 'upgraded') {
                resultPiece = res.newPiece;
                outcomeText = `Ascension upgraded the ${pieceNames[executed.piece]} into a ${pieceNames[res.newPiece]}!`;
              } else if (res?.kind === 'warded') {
                nextWards = [
                  ...nextWards.filter((w) => w.square !== to),
                  { square: to, color: movingColor },
                ];
                outcomeText = `Ascension granted an Extra Life to the ${pieceNames[executed.piece]}!`;
              } else {
                fizzled = true;
                outcomeText = `Ascension could not transform the piece safely.`;
              }
            } else if (trap.cardId === 'reinforce') {
              const spawnedSq = applyReinforce(
                board,
                to,
                movingColor,
                executed.piece,
                `${matchCfg.seed}:reinf:${nextPly}:${to}`
              );
              if (spawnedSq) {
                secondarySquare = spawnedSq;
                outcomeText = `Reinforce rallied a fresh friendly Pawn onto the board!`;
              } else {
                fizzled = true;
                outcomeText = `Reinforce found no open square to summon a Pawn.`;
              }
            }

            triggeredEvent = {
              id: `${nextPly}-${trap.cardId}-${Date.now()}`,
              cardId: trap.cardId,
              square: to,
              secondarySquare,
              byColor: movingColor,
              piece: executed.piece,
              resultPiece,
              barrierAxis,
              barrierTarget,
              fizzled,
              outcomeText,
              ply: nextPly,
            };
            sound = 'tile';
          }
        }
      }

      // Tick existing Poison curses belonging to the moving player at the end of their turn
      const tickedPoisons: PoisonCurse[] = [];
      const poisonResolutionEvents: TriggeredTileEvent[] = [];

      for (const curse of existingPoisons) {
        const occupant = board.get(curse.square);
        if (!occupant || occupant.color !== curse.color || occupant.type === 'k') {
          continue;
        }
        if (curse.color !== movingColor) {
          tickedPoisons.push(curse);
          continue;
        }

        const remaining = curse.turnsRemaining - 1;
        if (remaining > 0) {
          tickedPoisons.push({ ...curse, turnsRemaining: remaining });
        } else {
          const extraLifeIdx = nextWards.findIndex(
            (w) => w.square === curse.square && w.color === curse.color
          );
          if (extraLifeIdx !== -1) {
            nextWards = nextWards.filter((_, idx) => idx !== extraLifeIdx);
            poisonResolutionEvents.push({
              id: `${nextPly}-poison-cured-${curse.square}-${Date.now()}`,
              cardId: 'poison_curse',
              square: curse.square,
              byColor: curse.color,
              piece: occupant.type,
              wardBroken: true,
              hazardBlockedByExtraLife: true,
              outcomeText: `Extra Life on ${curse.square} shattered to cure the ${pieceNames[occupant.type]} of Poison!`,
              ply: nextPly,
            });
            sound = 'tile';
          } else {
            const perished = applyPoisonPerish(board, curse.square, curse.color);
            if (perished) {
              if (nextLock?.square === curse.square) nextLock = null;
              if (nextShadowCloak?.square === curse.square) nextShadowCloak = null;
              if (nextChosenOne?.square === curse.square) nextChosenOne = null;
              kills.push({
                id: `${nextPly}-kill-poison-${curse.square}-${Date.now()}`,
                square: curse.square,
                piece: perished,
                color: curse.color,
                style: pickRandomKillStyle(),
              });
              poisonResolutionEvents.push({
                id: `${nextPly}-poison-perish-${curse.square}-${Date.now()}`,
                cardId: 'poison_curse',
                square: curse.square,
                byColor: curse.color,
                piece: perished,
                outcomeText: `Poison claimed the ${pieceNames[perished]} on ${curse.square} after 3 turns!`,
                ply: nextPly,
              });
              sound = 'tile';
            } else {
              // Pinned protecting its King — stays cursed at 1 turn remaining until safe
              tickedPoisons.push({ ...curse, turnsRemaining: 1 });
            }
          }
        }
      }

      const nextPoisoned = newlyAppliedPoison
        ? [...tickedPoisons, newlyAppliedPoison]
        : tickedPoisons;

      if (poisonResolutionEvents.length > 0) {
        if (triggeredEvent) {
          triggeredEvent = {
            ...triggeredEvent,
            outcomeText: `${triggeredEvent.outcomeText} ${poisonResolutionEvents
              .map((e) => e.outcomeText)
              .join(' ')}`,
          };
        } else {
          triggeredEvent = poisonResolutionEvents[0];
        }
      }

      const isOver = board.isGameOver();

      // Game Master Mid-Match Drops every 10 full moves (ply 20, 40, 60...)
      let droppedTiles: BoardTrap[] = [];
      if (matchCfg.cardsEnabled && matchCfg.midMatchDrops && !isOver && nextPly > 0 && nextPly % 20 === 0) {
        droppedTiles = generateMidMatchDrop(
          matchCfg.seed,
          nextPly,
          nextTraps,
          board,
          matchCfg.enabledCardIds
        );
        if (droppedTiles.length > 0) {
          nextTraps = [...nextTraps, ...droppedTiles];
        }
      }

      if (isOver) {
        sound = 'gameover';
      } else if (board.inCheck() && sound !== 'tile') {
        sound = 'check';
      }

      const record: MoveRecord = {
        san: executed.san,
        from,
        to,
        color: movingColor,
        piece: executed.piece,
        captured: executed.captured,
        promotion: executed.promotion,
        cardTriggered: triggeredEvent?.cardId,
      };

      const token = `${from}${to}${executed.promotion ? executed.promotion : ''}`;

      return {
        ok: true,
        next: {
          fen: board.fen(),
          traps: nextTraps,
          stasisLock: nextLock,
          wards: nextWards,
          lineBarrier: nextLineBarrier,
          shadowCloak: nextShadowCloak,
          chosenOne: nextChosenOne,
          poisonedPieces: nextPoisoned,
          moves: [...state.moves, record],
          uciTokens: [...state.uciTokens, token],
          events: triggeredEvent ? [triggeredEvent, ...state.events] : state.events,
          lastMove: { from, to },
          triggeredEvent,
          kills,
          droppedTiles,
          sound,
          isGameOver: isOver,
        },
      };
    },
    []
  );

  // Start / reset a match with a given MatchConfig
  const startMatch = useCallback(
    (nextCfg: MatchConfig) => {
      clearDealTimers();
      matchRecordedRef.current = false;
      setIsArchivedReview(false);
      if (nextCfg.mode === 'bot') {
        clearSavedBotMatch();
      }

      const initialTraps = nextCfg.cardsEnabled
        ? generateBoardTraps(nextCfg.seed, nextCfg.enabledCardIds, nextCfg.cardCount)
        : [];

      const tc = TIME_CONTROLS[nextCfg.timeControl] ?? TIME_CONTROLS.untimed;

      setConfig(nextCfg);
      setTimeline([makeInitialSnapshot(initialTraps)]);
      setViewPly(0);
      setActiveReveal(null);
      setExpandedEffect(false);
      setActiveAnimation(null);
      setActiveKills([]);
      setGmReactionId(null);
      setResignedBy(null);
      setTimedOutBy(null);
      setShowGameOverModal(false);
      setBotThinking(false);
      setClocks(tc.initialMs > 0 ? { w: tc.initialMs, b: tc.initialMs } : null);
      setGameState('PLAYING');
      setOrientation(nextCfg.mode === 'local' ? 'w' : nextCfg.playerColor);
      setActiveTab('play');

      if (nextCfg.mode !== 'link' && window.location.hash.includes('duel=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      if (nextCfg.cardsEnabled && initialTraps.length > 0) {
        runDealingChoreography(initialTraps, 0);
      } else {
        setDealingState({
          active: false,
          batchTiles: [],
          baseVisibleCount: 0,
          placedInBatch: 0,
          activeIndex: 0,
          isStamping: false,
        });
      }
    },
    [clearDealTimers, runDealingChoreography]
  );

  // Load incoming #duel=... hash on initial boot and build complete scrubbable timeline
  useEffect(() => {
    const payload = decodeDuelFromHash(window.location.hash);
    if (!payload) return;

    const matchCfg: MatchConfig = {
      mode: 'link',
      botId: config.botId,
      playerColor: payload.hostColor,
      autoFlipLocal: false,
      cardsEnabled: payload.cards,
      cardVisibility: payload.vis,
      enabledCardIds: payload.deck.length > 0 ? payload.deck : [...ALL_TILE_EFFECT_IDS],
      cardCount: payload.count || 4,
      midMatchDrops: Boolean(payload.drops),
      timeControl: 'untimed',
      seed: payload.seed,
    };

    const initialTraps = matchCfg.cardsEnabled
      ? generateBoardTraps(matchCfg.seed, matchCfg.enabledCardIds, matchCfg.cardCount)
      : [];

    const builtTimeline: Snapshot[] = [makeInitialSnapshot(initialTraps)];
    let valid = true;

    for (const token of payload.moves) {
      const raw = token.startsWith('ward:') ? token.slice(5) : token;
      const from = raw.slice(0, 2) as Square;
      const to = raw.slice(2, 4) as Square;
      const promo = raw.length === 5 ? (raw[4] as PieceSymbol) : undefined;
      const res = applyMoveToState(builtTimeline[builtTimeline.length - 1], from, to, promo, matchCfg);
      if (!res.ok || !res.next) {
        valid = false;
        break;
      }
      builtTimeline.push({
        fen: res.next.fen,
        traps: res.next.traps,
        stasisLock: res.next.stasisLock,
        wards: res.next.wards,
        lineBarrier: res.next.lineBarrier,
        shadowCloak: res.next.shadowCloak,
        chosenOne: res.next.chosenOne,
        poisonedPieces: res.next.poisonedPieces,
        lastMove: res.next.lastMove,
        moves: res.next.moves,
        uciTokens: res.next.uciTokens,
        events: res.next.events,
      });
    }

    if (!valid) {
      setStatusHint('Incoming duel link failed move-legality verification and was rejected.');
      return;
    }

    const latest = builtTimeline[builtTimeline.length - 1];
    const verifiedChess = new Chess(latest.fen);
    setConfig(matchCfg);
    setTimeline(builtTimeline);
    setViewPly(builtTimeline.length - 1);
    setOrientation(verifiedChess.turn());
    setGameState(verifiedChess.isGameOver() ? 'GAME_OVER' : 'PLAYING');
    setShowGameOverModal(verifiedChess.isGameOver());
    setStatusHint(
      `Link Duel verified (${latest.moves.length} ${latest.moves.length === 1 ? 'move' : 'moves'}). ${verifiedChess.turn() === 'w' ? 'White' : 'Black'} to move.`
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Commit a move from user, bot, or P2P peer
  const commitMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol, isRemote = false): boolean => {
      if (gameState !== 'PLAYING') return false;

      const currentLive = timeline[timeline.length - 1];
      const moverColor = new Chess(currentLive.fen).turn();
      const res = applyMoveToState(currentLive, from, to, promotion, config);
      if (!res.ok || !res.next) return false;

      const nextSnapshot: Snapshot = {
        fen: res.next.fen,
        traps: res.next.traps,
        stasisLock: res.next.stasisLock,
        wards: res.next.wards,
        lineBarrier: res.next.lineBarrier,
        shadowCloak: res.next.shadowCloak,
        chosenOne: res.next.chosenOne,
        poisonedPieces: res.next.poisonedPieces,
        lastMove: res.next.lastMove,
        moves: res.next.moves,
        uciTokens: res.next.uciTokens,
        events: res.next.events,
      };

      const nextTimeline = [...timeline, nextSnapshot];
      setTimeline(nextTimeline);
      setViewPly(nextTimeline.length - 1);

      // Apply clock increment to the player who just moved
      const tc = TIME_CONTROLS[config.timeControl];
      if (tc && tc.incrementMs > 0) {
        setClocks((prev) =>
          prev ? { ...prev, [moverColor]: prev[moverColor] + tc.incrementMs } : null
        );
      }

      if (res.next.kills.length > 0) {
        setActiveKills(res.next.kills);
      }

      if (res.next.triggeredEvent) {
        const evt = res.next.triggeredEvent;
        setActiveReveal(evt);
        setExpandedEffect(false);
        setActiveAnimation(evt);
        setStats((prev) => applyTileTriggerToStats(prev));

        // Brief Game Master hand reaction on dramatic unblocked Hazards
        if (
          !evt.wardBroken &&
          !evt.fizzled &&
          (evt.cardId === 'false_floor' ||
            evt.cardId === 'shatter_hex' ||
            evt.cardId === 'poison_curse')
        ) {
          setGmReactionId(evt.id);
        }
      }

      if (res.next.droppedTiles.length > 0) {
        const baseCount = res.next.traps.length - res.next.droppedTiles.length;
        runDealingChoreography(res.next.droppedTiles, baseCount);
        setStatusHint('Game Master dropped 2 fresh mystery tiles onto the board.');
      }

      if (res.next.sound === 'gameover') soundEngine.playGameOver();
      else if (res.next.sound === 'tile' && res.next.triggeredEvent) {
        const def = TILE_EFFECTS[res.next.triggeredEvent.cardId];
        soundEngine.playTileEffect(res.next.triggeredEvent.cardId, def.kind === 'boon');
      } else if (res.next.sound === 'check') soundEngine.playCheck();
      else if (res.next.sound === 'capture') soundEngine.playCapture();
      else soundEngine.playMove();

      if (res.next.isGameOver) {
        setGameState('GAME_OVER');
        setShowGameOverModal(true);
      } else if (config.mode === 'local' && config.autoFlipLocal) {
        const nextTurn = new Chess(res.next.fen).turn();
        setOrientation(nextTurn);
      }

      if (config.mode === 'p2p' && !isRemote) {
        p2pRef.current?.send({ type: 'move', from, to, promotion });
      }

      if (config.mode === 'link') {
        const nextUrl = encodeDuelLink({
          v: 1,
          moves: res.next.uciTokens,
          seed: config.seed,
          cards: config.cardsEnabled,
          vis: config.cardVisibility,
          deck: config.enabledCardIds,
          count: config.cardCount,
          drops: config.midMatchDrops,
          hostColor: config.playerColor,
        });
        window.history.replaceState(null, '', nextUrl);
      }

      return true;
    },
    [applyMoveToState, config, gameState, runDealingChoreography, timeline]
  );

  // Keep latest P2P message handler bound
  const p2pHandlerRef = useRef<(msg: P2PMessage) => void>(() => {});
  p2pHandlerRef.current = (msg: P2PMessage) => {
    if (msg.type === 'init') {
      const guestColor: Color = msg.hostColor === 'w' ? 'b' : 'w';
      setP2pMyColor(guestColor);
      startMatch({
        mode: 'p2p',
        botId: config.botId,
        playerColor: guestColor,
        autoFlipLocal: false,
        cardsEnabled: msg.cardsEnabled,
        cardVisibility: msg.cardVisibility,
        enabledCardIds: msg.enabledCardIds,
        cardCount: msg.cardCount,
        midMatchDrops: Boolean(msg.midMatchDrops),
        timeControl: 'untimed',
        seed: msg.seed,
      });
      setStatusHint('Connected live via P2P. Match ready.');
    } else if (msg.type === 'move') {
      commitMove(msg.from, msg.to, msg.promotion, true);
    } else if (msg.type === 'resign') {
      setResignedBy(msg.color);
      setGameState('GAME_OVER');
      setShowGameOverModal(true);
      soundEngine.playGameOver();
    } else if (msg.type === 'rematch') {
      startMatch({ ...config, seed: msg.seed });
      setStatusHint('Opponent started a rematch.');
    }
  };

  const ensureP2PClient = useCallback(() => {
    if (!p2pRef.current) {
      p2pRef.current = new ServerlessP2PClient();
    }
    p2pRef.current.setHandlers(
      (msg) => p2pHandlerRef.current(msg),
      (status) => setP2pStatus(status)
    );
    return p2pRef.current;
  }, []);

  useEffect(() => {
    return () => {
      p2pRef.current?.close();
    };
  }, []);

  const pendingHostInitRef = useRef<MatchConfig | null>(null);
  useEffect(() => {
    if (p2pStatus === 'connected' && pendingHostInitRef.current) {
      const hostCfg = pendingHostInitRef.current;
      pendingHostInitRef.current = null;
      p2pRef.current?.send({
        type: 'init',
        hostColor: hostCfg.playerColor,
        seed: hostCfg.seed,
        cardsEnabled: hostCfg.cardsEnabled,
        cardVisibility: hostCfg.cardVisibility,
        enabledCardIds: hostCfg.enabledCardIds,
        cardCount: hostCfg.cardCount,
        midMatchDrops: hostCfg.midMatchDrops,
      });
      startMatch(hostCfg);
      setStatusHint('Connected live. Match ready.');
    }
  }, [p2pStatus, startMatch]);

  // Bot turn runner (tile-aware on Revealed boards, deliberately paced so players can follow moves & tile triggers)
  useEffect(() => {
    if (
      gameState !== 'PLAYING' ||
      config.mode !== 'bot' ||
      dealingState.active ||
      showSplash ||
      showIntro
    ) {
      return;
    }
    if (currentTurn === config.playerColor) return;

    let cancelled = false;
    setBotThinking(true);

    const lastMoveRec = liveSnap.moves[liveSnap.moves.length - 1];
    const lastMoveTriggeredTile = Boolean(
      lastMoveRec?.cardTriggered ||
        (liveSnap.events[0] && liveSnap.events[0].ply === liveSnap.moves.length)
    );
    const lastWasFalseFloor = Boolean(
      liveSnap.events[0]?.cardId === 'false_floor' &&
        liveSnap.events[0].ply === liveSnap.moves.length
    );
    const isBotDoubleTurn = Boolean(lastMoveRec && lastMoveRec.color === currentTurn);

    // Extra breathing room after False Floor falls, tile triggers, captures/kills, and Tempo Surge double-turns
    const preDelayMs = lastWasFalseFloor
      ? 2300
      : isBotDoubleTurn
        ? 2100
        : lastMoveTriggeredTile
          ? 1850
          : lastMoveRec?.captured
            ? 1450
            : liveSnap.moves.length === 0
              ? 500
              : 750;

    const revealedTraps =
      config.cardsEnabled && config.cardVisibility === 'revealed'
        ? liveSnap.traps.filter((t) => !t.triggered)
        : undefined;

    const delayTimer = window.setTimeout(() => {
      if (cancelled) return;
      computeBotMove({
        fen: liveSnap.fen,
        historySan: liveSnap.moves.map((m) => m.san),
        profile: activeBot,
        stasisLock: liveSnap.stasisLock,
        lineBarrier: liveSnap.lineBarrier,
        shadowCloak: liveSnap.shadowCloak,
        chosenOne: liveSnap.chosenOne,
        revealedTraps,
        wards: liveSnap.wards,
      }).then((move) => {
        if (cancelled) return;
        setBotThinking(false);
        if (move) {
          commitMove(move.from, move.to, move.promotion);
        }
      });
    }, preDelayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(delayTimer);
    };
  }, [
    activeBot,
    commitMove,
    config.cardVisibility,
    config.cardsEnabled,
    config.mode,
    config.playerColor,
    currentTurn,
    dealingState.active,
    gameState,
    liveSnap.chosenOne,
    liveSnap.events,
    liveSnap.fen,
    liveSnap.lineBarrier,
    liveSnap.moves,
    liveSnap.shadowCloak,
    liveSnap.stasisLock,
    liveSnap.traps,
    liveSnap.wards,
    showIntro,
    showSplash,
  ]);

  const canInteract = useMemo(() => {
    if (gameState !== 'PLAYING' || botThinking || isReviewingHistory || dealingState.active) {
      return false;
    }
    if (config.mode === 'bot') return currentTurn === config.playerColor;
    if (config.mode === 'p2p') return p2pStatus === 'connected' && currentTurn === p2pMyColor;
    return true;
  }, [
    botThinking,
    config.mode,
    config.playerColor,
    currentTurn,
    dealingState.active,
    gameState,
    isReviewingHistory,
    p2pMyColor,
    p2pStatus,
  ]);

  // Undo handler (pops 2 plies vs bot so it returns cleanly to player's turn)
  const handleUndo = () => {
    if (config.mode === 'p2p' || livePly === 0 || botThinking) return;
    const stepsBack =
      config.mode === 'bot' && currentTurn === config.playerColor && livePly >= 2 ? 2 : 1;
    const targetPly = Math.max(0, livePly - stepsBack);
    setTimeline((prev) => prev.slice(0, targetPly + 1));
    setViewPly(targetPly);
    setGameState('PLAYING');
    setShowGameOverModal(false);
    setResignedBy(null);
    setTimedOutBy(null);
    setActiveReveal(null);
    setExpandedEffect(false);
    setActiveKills([]);
  };

  const handleResign = () => {
    if (gameState !== 'PLAYING') return;
    const resigningColor =
      config.mode === 'bot'
        ? config.playerColor
        : config.mode === 'p2p'
          ? p2pMyColor
          : currentTurn;
    setResignedBy(resigningColor);
    setGameState('GAME_OVER');
    setShowGameOverModal(true);
    soundEngine.playGameOver();
    if (config.mode === 'p2p') {
      p2pRef.current?.send({ type: 'resign', color: resigningColor });
    }
  };

  const handlePlayAgain = () => {
    const newSeed = generateSeed();
    if (config.mode === 'p2p' && p2pStatus === 'connected') {
      p2pRef.current?.send({ type: 'rematch', seed: newSeed });
    }
    startMatch({ ...config, seed: newSeed });
  };

  const handleStartConfiguredMatch = useCallback(() => {
    startMatch({
      mode: 'bot',
      botId: setup.botId,
      playerColor: setup.playerColor,
      autoFlipLocal: config.autoFlipLocal,
      cardsEnabled: setup.cardsEnabled,
      cardVisibility: setup.cardVisibility,
      enabledCardIds: setup.enabledCardIds,
      cardCount: setup.cardCount,
      midMatchDrops: setup.midMatchDrops,
      timeControl: setup.timeControl,
      seed: generateSeed(),
    });
  }, [config.autoFlipLocal, setup, startMatch]);

  const handleCleanBoard = useCallback(() => {
    setSetup((prev) => ({
      ...prev,
      playerColor: 'w',
      cardsEnabled: false,
      timeControl: 'untimed',
    }));
    startMatch({
      ...config,
      mode: 'bot',
      playerColor: 'w',
      cardsEnabled: false,
      timeControl: 'untimed',
      seed: generateSeed(),
    });
  }, [config, startMatch]);

  const handleLoadHistoryGame = useCallback(
    (record: SavedGameRecord) => {
      clearDealTimers();
      matchRecordedRef.current = true;
      setIsArchivedReview(true);
      setConfig(record.config);
      setTimeline(record.timeline);
      setViewPly(record.timeline.length - 1);
      setActiveReveal(null);
      setExpandedEffect(false);
      setActiveAnimation(null);
      setActiveKills([]);
      setGmReactionId(null);
      setResignedBy(null);
      setTimedOutBy(null);
      setShowGameOverModal(false);
      setBotThinking(false);
      setClocks(null);
      setGameState('GAME_OVER');
      setOrientation(record.config.mode === 'local' ? 'w' : record.playerColor);
      setDealingState({
        active: false,
        batchTiles: [],
        baseVisibleCount: 0,
        placedInBatch: 0,
        activeIndex: 0,
        isStamping: false,
      });
      setStatusHint(
        `Reviewing saved match vs ${record.opponentName} (${record.resultLabel}). Use arrows or move list to step through.`
      );
      setActiveTab('play');
    },
    [clearDealTimers]
  );

  const handleDeleteHistoryGame = useCallback((id: string) => {
    setHistory((prev) => deleteGameHistoryEntry(prev, id));
  }, []);

  const handleClearHistory = useCallback(() => {
    setHistory(clearGameHistory());
  }, []);

  const handleResetStats = useCallback(() => {
    setStats(resetPlayerStats());
  }, []);

  const handleCopyPgn = async () => {
    try {
      await navigator.clipboard.writeText(buildPgnFromMoves(liveSnap.moves));
      setPgnCopied(true);
      setTimeout(() => setPgnCopied(false), 1800);
    } catch {
      setStatusHint('Could not access clipboard to copy moves.');
    }
  };

  const handleShareLinkDuel = async () => {
    const url = encodeDuelLink({
      v: 1,
      moves: liveSnap.uciTokens,
      seed: config.seed,
      cards: config.cardsEnabled,
      vis: config.cardVisibility,
      deck: config.enabledCardIds,
      count: config.cardCount,
      drops: config.midMatchDrops,
      hostColor: config.playerColor,
    });

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Chaos Chess — Your Turn',
          text: `Move ${liveSnap.moves.length} played (${liveSnap.moves[liveSnap.moves.length - 1]?.san ?? 'Start'}). Tap to reply:`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }

    try {
      await navigator.clipboard.writeText(url);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      setStatusHint('Copy the URL from your browser address bar to send your move.');
    }
  };

  const gameOverSummary = useMemo(() => {
    if (timedOutBy) {
      const winner = timedOutBy === 'w' ? 'Black' : 'White';
      return {
        title: `${winner} wins on time`,
        detail: `${timedOutBy === 'w' ? 'White' : 'Black'}’s clock expired after ${liveSnap.moves.length} moves.`,
      };
    }
    if (resignedBy) {
      const winner = resignedBy === 'w' ? 'Black' : 'White';
      return {
        title: `${winner} wins by resignation`,
        detail: `${resignedBy === 'w' ? 'White' : 'Black'} resigned after ${liveSnap.moves.length} moves.`,
      };
    }
    if (liveChess.isCheckmate()) {
      const winner = currentTurn === 'w' ? 'Black' : 'White';
      return {
        title: `Checkmate — ${winner} wins`,
        detail: `Decisive mate delivered in ${Math.ceil(liveSnap.moves.length / 2)} full moves.`,
      };
    }
    if (liveChess.isStalemate()) {
      return { title: 'Draw by stalemate', detail: 'No legal moves remain and the King is not in check.' };
    }
    if (liveChess.isThreefoldRepetition()) {
      return { title: 'Draw by repetition', detail: 'The same board position occurred three times.' };
    }
    if (liveChess.isInsufficientMaterial()) {
      return { title: 'Draw — insufficient material', detail: 'Neither side has enough pieces to force checkmate.' };
    }
    if (liveChess.isDraw()) {
      return { title: 'Match drawn', detail: 'Ended under standard 50-move draw rules.' };
    }
    return { title: 'Match complete', detail: '' };
  }, [currentTurn, liveChess, liveSnap.moves.length, resignedBy, timedOutBy]);

  const viewedMoveLabel = useMemo(() => {
    if (clampedViewPly === 0) return 'Starting position';
    const rec = liveSnap.moves[clampedViewPly - 1];
    if (!rec) return '';
    const moveNum = Math.ceil(clampedViewPly / 2);
    return rec.color === 'w' ? `${moveNum}. ${rec.san}` : `${moveNum}... ${rec.san}`;
  }, [clampedViewPly, liveSnap.moves]);

  const topColor: Color = orientation === 'w' ? 'b' : 'w';
  const bottomColor: Color = orientation;

  const labelForSide = (side: Color): { name: string; sub: string; shortSub: string } => {
    if (config.mode === 'bot') {
      if (side === config.playerColor) {
        const sideLabel = side === 'w' ? 'White' : 'Black';
        return { name: 'You', sub: sideLabel, shortSub: sideLabel };
      }
      return {
        name: activeBot.name,
        sub: `${activeBot.elo} ELO · ${activeBot.tier}`,
        shortSub: `${activeBot.elo}`,
      };
    }
    if (config.mode === 'p2p') {
      return side === p2pMyColor
        ? { name: 'You', sub: 'Live Match', shortSub: 'Live' }
        : { name: 'Opponent', sub: 'Live Match', shortSub: 'Live' };
    }
    if (config.mode === 'link') {
      return {
        name: side === 'w' ? 'White' : 'Black',
        sub: 'Link Duel',
        shortSub: 'Link',
      };
    }
    return {
      name: side === 'w' ? 'Player 1 (White)' : 'Player 2 (Black)',
      sub: 'Pass & Play',
      shortSub: 'Local',
    };
  };

  const remainingTrapsCount = viewedSnap.traps.filter((t) => !t.triggered).length;

  const renderPlayerStrip = (side: Color) => {
    const info = labelForSide(side);
    const captured = side === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = side === 'w' ? material.whiteAdvantage : -material.whiteAdvantage;
    const isTurn = !isReviewingHistory && gameState === 'PLAYING' && currentTurn === side;
    const isBotSide = config.mode === 'bot' && side !== config.playerColor;
    const sideMs = clocks ? clocks[side] : null;
    const lowClock = sideMs !== null && sideMs <= 30_000;
    const critClock = sideMs !== null && sideMs <= 10_000;

    return (
      <div className="@container flex items-center justify-between gap-2 py-1 px-0.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
              isBotSide && activeBot.id === 'master-2100'
                ? 'bg-slate-900 border-slate-600'
                : side === 'w'
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-[#151921] border-slate-700 text-slate-100'
            } ${isTurn ? 'ring-2 ring-[#0F766E] dark:ring-teal-400' : ''}`}
          >
            {isBotSide ? (
              <BotEmblem botId={activeBot.id} className="w-5 h-5" />
            ) : (
              <ChessPiece
                type="k"
                color={side}
                styleId={pieceStyle}
                className="w-5 h-5"
              />
            )}
          </div>
          <div className="min-w-0 flex flex-col justify-center overflow-hidden">
            <div className="flex items-center gap-1.5 flex-nowrap overflow-hidden">
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate shrink-0">
                {info.name}
              </span>
              <span className="hidden @[310px]:inline text-xs text-slate-500 dark:text-slate-400 truncate">
                {info.sub}
              </span>
              <span className="inline @[310px]:hidden text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
                {info.shortSub}
              </span>
            </div>
            {(captured.length > 0 || adv > 0) && (
              <div className="flex items-center gap-0.5 h-3.5 min-w-0 overflow-hidden mt-0.5">
                {captured.map((p, idx) => (
                  <span key={`${p}-${idx}`} className="w-3.5 h-3.5 inline-block shrink-0">
                    <ChessPiece
                      type={p}
                      color={side === 'w' ? 'b' : 'w'}
                      styleId={pieceStyle}
                      className="w-full h-full"
                    />
                  </span>
                ))}
                {adv > 0 && (
                  <span className="ml-0.5 font-mono text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                    +{adv}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs font-medium text-right shrink-0 whitespace-nowrap">
          {sideMs !== null && (
            <span
              className={`font-mono px-1.5 py-0.5 rounded border ${
                critClock
                  ? 'border-red-500/80 bg-red-500/15 text-red-600 dark:text-red-400 font-semibold'
                  : lowClock
                    ? 'border-amber-500/70 bg-amber-500/12 text-amber-600 dark:text-amber-400 font-semibold'
                    : isTurn
                      ? 'border-[#0F766E]/60 bg-[#0F766E]/10 text-slate-900 dark:text-slate-100 font-semibold'
                      : 'border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400'
              }`}
            >
              {formatClock(sideMs)}
            </span>
          )}
          {isReviewingHistory ? (
            <span className="text-amber-600 dark:text-amber-400">Reviewing</span>
          ) : isTurn ? (
            <span className="text-[#0F766E] dark:text-teal-400">
              {botThinking && config.mode === 'bot' && side !== config.playerColor
                ? 'Thinking...'
                : 'To move'}
            </span>
          ) : (
            <span className="text-slate-400 dark:text-slate-500">Waiting</span>
          )}
        </div>
      </div>
    );
  };

  const hasActiveBoardStatus =
    config.cardsEnabled &&
    (viewedSnap.wards.length > 0 ||
      viewedSnap.poisonedPieces.length > 0 ||
      Boolean(viewedSnap.chosenOne) ||
      Boolean(viewedSnap.shadowCloak) ||
      Boolean(viewedSnap.lineBarrier) ||
      Boolean(viewedSnap.stasisLock));

  const reviewedMoveEvent =
    isReviewingHistory || isArchivedReview
      ? viewedSnap.events.find((e) => e.ply === clampedViewPly) ?? null
      : null;
  const latestTileEvent = viewedSnap.events[0] ?? null;

  const showDockTicker = Boolean(
    reviewedMoveEvent || activeReveal || statusHint || hasActiveBoardStatus || config.cardsEnabled
  );

  // Paired move history rows for the Landscape sidebar interactive move log
  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNum: number;
      white?: { san: string; ply: number; cardTriggered?: TileEffectId; wardBroken?: boolean };
      black?: { san: string; ply: number; cardTriggered?: TileEffectId; wardBroken?: boolean };
    }> = [];
    for (let i = 0; i < liveSnap.moves.length; i += 2) {
      const w = liveSnap.moves[i];
      const b = liveSnap.moves[i + 1];
      pairs.push({
        moveNum: Math.floor(i / 2) + 1,
        white: w
          ? { san: w.san, ply: i + 1, cardTriggered: w.cardTriggered, wardBroken: w.wardBroken }
          : undefined,
        black: b
          ? { san: b.san, ply: i + 2, cardTriggered: b.cardTriggered, wardBroken: b.wardBroken }
          : undefined,
      });
    }
    return pairs;
  }, [liveSnap.moves]);

  // Keep the landscape move log scrolled to the latest move
  useEffect(() => {
    const el = moveListRef.current;
    if (!el) return;
    el.scrollTop = el.scrollHeight;
  }, [liveSnap.moves.length]);

  const renderAppearancePopover = (positionClass: string) =>
    showAppearance ? (
      <div
        className={`absolute ${positionClass} z-30 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151921]/95 backdrop-blur-md p-3.5 shadow-xl space-y-3 animate-subtle-pop`}
      >
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800 dark:text-slate-100">
            Appearance
          </span>
          <button
            type="button"
            onClick={() => setShowAppearance(false)}
            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label="Close appearance menu"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Board</span>
          <div className="flex items-center gap-1.5">
            {(Object.keys(BOARD_THEMES) as BoardThemeId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setBoardThemeId(id)}
                aria-label={`Select ${BOARD_THEMES[id].name} board theme`}
                className={`w-6 h-6 rounded border overflow-hidden grid grid-cols-2 cursor-pointer ${
                  boardThemeId === id
                    ? 'ring-2 ring-[#0F766E] dark:ring-teal-400 border-transparent'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              >
                <span style={{ backgroundColor: BOARD_THEMES[id].lightSquare }} />
                <span style={{ backgroundColor: BOARD_THEMES[id].darkSquare }} />
              </button>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 dark:text-slate-400">Pieces</span>
          <div className="inline-flex items-center p-0.5 rounded-md bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => setPieceStyle('architectural')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                pieceStyle === 'architectural'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Arch
            </button>
            <button
              type="button"
              onClick={() => setPieceStyle('staunton')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                pieceStyle === 'staunton'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Staunton
            </button>
          </div>
        </div>
        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2">
          <button
            type="button"
            onClick={() => {
              setShowAppearance(false);
              setShowIntro(true);
            }}
            className="w-full px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            How to play
          </button>
          <PWAInstallButton compact />
        </div>
      </div>
    ) : null;

  const renderDockTicker = () => {
    if (!showDockTicker) return null;
    const featuredEvent = reviewedMoveEvent ?? (!isReviewingHistory ? activeReveal : null);
    const featuredDef = featuredEvent ? TILE_EFFECTS[featuredEvent.cardId] : null;
    const latestDef = latestTileEvent ? TILE_EFFECTS[latestTileEvent.cardId] : null;

    return (
      <div
        role="status"
        aria-live="polite"
        className={`rounded-lg px-2 py-1.5 text-[11px] @[300px]:text-xs transition-colors ${
          featuredEvent
            ? featuredEvent.hazardBlockedByExtraLife || featuredDef?.kind === 'boon'
              ? 'bg-teal-500/12 border border-teal-500/35 text-slate-800 dark:text-slate-100 animate-subtle-pop'
              : 'bg-rose-500/12 border border-rose-500/35 text-slate-800 dark:text-slate-100 animate-subtle-pop'
            : 'bg-slate-100/80 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-700/70 text-slate-600 dark:text-slate-300'
        }`}
      >
        {featuredEvent && featuredDef ? (
          <div className="space-y-1">
            <div className="flex items-start gap-2 min-w-0">
              <button
                type="button"
                onClick={() => setExpandedEffect((e) => !e)}
                aria-expanded={expandedEffect}
                className="flex-1 flex items-start gap-2 min-w-0 text-left cursor-pointer"
              >
                <div className="w-6 h-6 shrink-0 rounded bg-white/80 dark:bg-[#151921] border border-slate-200 dark:border-slate-700 flex items-center justify-center mt-0.5">
                  <TileArtwork
                    id={
                      featuredEvent.hazardBlockedByExtraLife
                        ? 'aegis_ward'
                        : featuredEvent.cardId
                    }
                    className="w-5 h-5"
                  />
                </div>
                <div className="flex-1 min-w-0 leading-snug">
                  <p className={expandedEffect ? '' : 'line-clamp-2'}>
                    {reviewedMoveEvent && (
                      <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1.5">
                        {viewedMoveLabel}
                      </span>
                    )}
                    <strong className="font-semibold text-slate-900 dark:text-white mr-1">
                      {featuredEvent.hazardBlockedByExtraLife
                        ? 'Extra Life:'
                        : `${featuredDef.name}:`}
                    </strong>
                    <span>{featuredEvent.outcomeText}</span>
                  </p>
                </div>
                <span className="p-0.5 text-slate-500 dark:text-slate-400 shrink-0 mt-0.5">
                  {expandedEffect ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </span>
              </button>
              {!reviewedMoveEvent && (
                <button
                  type="button"
                  onClick={() => {
                    setActiveReveal(null);
                    setExpandedEffect(false);
                  }}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer mt-0.5"
                  aria-label="Dismiss tile alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {expandedEffect && (
              <p className="pl-8 pr-2 pt-1 border-t border-slate-300/50 dark:border-slate-700/60 text-[11px] leading-relaxed text-slate-700 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100 mr-1">
                  Rule:
                </span>
                {featuredDef.ruleDetail}
              </p>
            )}
          </div>
        ) : statusHint ? (
          <div className="flex items-center justify-between gap-2 min-w-0">
            <span className="leading-snug text-slate-700 dark:text-slate-200">
              {statusHint}
            </span>
            <button
              type="button"
              onClick={() => setStatusHint(null)}
              className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer"
              aria-label="Dismiss hint"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        ) : hasActiveBoardStatus ? (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 leading-snug">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5">
                {viewedSnap.wards.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300">
                    <Heart className="w-3 h-3 shrink-0" />
                    <span>Extra Life: {viewedSnap.wards.map((w) => w.square).join(', ')}</span>
                  </span>
                )}
                {viewedSnap.poisonedPieces.length > 0 && (
                  <span className="inline-flex items-center gap-1 font-medium text-lime-700 dark:text-lime-400">
                    <Skull className="w-3 h-3 shrink-0" />
                    <span>
                      Poison:{' '}
                      {viewedSnap.poisonedPieces
                        .map((p) => `${p.square} (${p.turnsRemaining}t)`)
                        .join(', ')}
                    </span>
                  </span>
                )}
                {viewedSnap.chosenOne && (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-300">
                    <Crown className="w-3 h-3 shrink-0" />
                    <span>Chosen One: {viewedSnap.chosenOne.square} (Queen move)</span>
                  </span>
                )}
                {viewedSnap.shadowCloak && (
                  <span className="inline-flex items-center gap-1 font-medium text-indigo-700 dark:text-indigo-300">
                    <EyeOff className="w-3 h-3 shrink-0" />
                    <span>Shadow Cloak: {viewedSnap.shadowCloak.square}</span>
                  </span>
                )}
                {viewedSnap.lineBarrier && (
                  <span className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-300">
                    <span>
                      Line Barrier:{' '}
                      {viewedSnap.lineBarrier.axis === 'file'
                        ? `File ${viewedSnap.lineBarrier.target.toUpperCase()}`
                        : `Rank ${viewedSnap.lineBarrier.target}`}
                    </span>
                  </span>
                )}
                {viewedSnap.stasisLock && (
                  <span className="inline-flex items-center gap-1 font-medium text-sky-700 dark:text-sky-300">
                    <Lock className="w-3 h-3 shrink-0" />
                    <span>Frozen: {viewedSnap.stasisLock.square}</span>
                  </span>
                )}
              </div>

              {latestTileEvent && latestDef && (
                <button
                  type="button"
                  onClick={() => setExpandedEffect((e) => !e)}
                  aria-expanded={expandedEffect}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white cursor-pointer shrink-0"
                >
                  <span>Last: {latestDef.name}</span>
                  {expandedEffect ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}
            </div>

            {expandedEffect && latestTileEvent && latestDef && (
              <div className="pt-1 border-t border-slate-200/80 dark:border-slate-700/70 space-y-0.5 text-[11px] leading-relaxed">
                <p className="text-slate-800 dark:text-slate-100">
                  <strong className="font-semibold mr-1">
                    {latestTileEvent.hazardBlockedByExtraLife
                      ? 'Extra Life:'
                      : `${latestDef.name}:`}
                  </strong>
                  {latestTileEvent.outcomeText}
                </p>
                <p className="text-slate-500 dark:text-slate-400">
                  {latestDef.ruleDetail}
                </p>
              </div>
            )}
          </div>
        ) : latestTileEvent && latestDef ? (
          <button
            type="button"
            onClick={() => setExpandedEffect((e) => !e)}
            aria-expanded={expandedEffect}
            className="w-full text-left cursor-pointer space-y-1"
          >
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-5 h-5 shrink-0 flex items-center justify-center opacity-85">
                <TileArtwork
                  id={
                    latestTileEvent.hazardBlockedByExtraLife
                      ? 'aegis_ward'
                      : latestTileEvent.cardId
                  }
                  className="w-4 h-4"
                />
              </div>
              <p
                className={`flex-1 min-w-0 leading-snug ${
                  expandedEffect ? '' : 'truncate'
                }`}
              >
                <span className="font-medium text-slate-700 dark:text-slate-200 mr-1">
                  Last tile · {latestDef.name}:
                </span>
                <span>{latestTileEvent.outcomeText}</span>
              </p>
              <span className="text-slate-400 shrink-0">
                {expandedEffect ? (
                  <ChevronUp className="w-3.5 h-3.5" />
                ) : (
                  <ChevronDown className="w-3.5 h-3.5" />
                )}
              </span>
            </div>
            {expandedEffect && (
              <p className="pl-7 pr-2 pt-1 border-t border-slate-200/80 dark:border-slate-700/70 text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                <span className="font-medium text-slate-700 dark:text-slate-200 mr-1">
                  Rule:
                </span>
                {latestDef.ruleDetail}
              </p>
            )}
          </button>
        ) : (
          <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400 leading-snug">
            <span className="truncate">
              {remainingTrapsCount} {config.cardVisibility === 'hidden' ? 'mystery' : 'revealed'}{' '}
              {remainingTrapsCount === 1 ? 'tile' : 'tiles'} armed · Kings immune
            </span>
          </div>
        )}
      </div>
    );
  };

  const renderPlaybackAndControls = () => (
    <>
      {/* Row A: Move Playback + Current Move */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setViewPly(0)}
            disabled={clampedViewPly === 0}
            title="First move (Home)"
            aria-label="Jump to start of game"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <ChevronsLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewPly((p) => Math.max(0, p - 1))}
            disabled={clampedViewPly === 0}
            title="Previous move (Left Arrow)"
            aria-label="Previous move"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewPly((p) => Math.min(livePly, p + 1))}
            disabled={clampedViewPly >= livePly}
            title="Next move (Right Arrow)"
            aria-label="Next move"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewPly(livePly)}
            disabled={clampedViewPly >= livePly}
            title="Latest move (End)"
            aria-label="Jump to latest move"
            className={`p-1.5 rounded-md border disabled:opacity-35 cursor-pointer transition-colors ${
              isReviewingHistory
                ? 'border-amber-500/80 bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25'
                : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
            }`}
          >
            <ChevronsRight className="w-3.5 h-3.5" />
          </button>
        </div>

        <span className="font-mono text-xs text-slate-700 dark:text-slate-200 truncate">
          {viewedMoveLabel}
        </span>
      </div>

      {/* Row B: Match Actions · Locked/Unlocked Tiles */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 pt-1.5 border-t border-slate-100 dark:border-slate-800">
        <div className="flex flex-wrap items-center gap-1 @[300px]:gap-1.5">
          {gameState !== 'GAME_OVER' && (
            <button
              type="button"
              onClick={handleUndo}
              disabled={livePly === 0 || config.mode === 'p2p' || botThinking || isArchivedReview}
              title="Undo move"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Undo2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[290px]:inline">Undo</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            title="Flip board"
            className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden @[290px]:inline">Flip</span>
          </button>

          {gameState === 'GAME_OVER' ? (
            <>
              <button
                type="button"
                onClick={handlePlayAgain}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Rematch</span>
              </button>
              <button
                type="button"
                onClick={handleCleanBoard}
                title="Return to a clean starting board"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Home</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={handleResign}
              title="Resign match"
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Flag className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden @[295px]:inline">Resign</span>
            </button>
          )}

          {config.mode === 'link' && (
            <button
              type="button"
              onClick={handleShareLinkDuel}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] cursor-pointer whitespace-nowrap shrink-0"
            >
              {linkCopied ? (
                <Check className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Share2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="hidden @[315px]:inline">
                {linkCopied ? 'Copied' : 'Send'}
              </span>
            </button>
          )}
        </div>

        {/* Tile Effects Mode Button — Locked once the match starts until Game Over */}
        <button
          type="button"
          disabled={isCardsLocked}
          onClick={() => {
            if (isCardsLocked) return;
            const nextEnabled = !config.cardsEnabled;
            setSetup((prev) => ({ ...prev, cardsEnabled: nextEnabled }));
            startMatch({
              ...config,
              cardsEnabled: nextEnabled,
              seed: generateSeed(),
            });
          }}
          title={
            isCardsLocked
              ? 'Tile Effects are locked until this game ends'
              : config.cardsEnabled
                ? 'Switch to Classic Chess'
                : 'Enable Mystery Tile Effects'
          }
          className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            isCardsLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
          } ${
            config.cardsEnabled
              ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
              : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          {isCardsLocked ? (
            <Lock className="w-3.5 h-3.5 shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
          <span className="hidden @[320px]:inline">
            {config.cardsEnabled ? `Tiles (${remainingTrapsCount})` : 'Tiles: Off'}
          </span>
          <span className="inline @[320px]:hidden">
            {config.cardsEnabled ? `(${remainingTrapsCount})` : 'Off'}
          </span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-dvh h-dvh flex flex-col bg-[#F4F5F7] dark:bg-[#0E1116] text-[#111418] dark:text-[#F1F5F9] transition-colors overflow-hidden">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F4F5F7]/90 dark:bg-[#0E1116]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-12 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chaos Chess
          </button>

          <nav
            aria-label="Primary navigation"
            className="flex items-center gap-5 sm:gap-7 text-sm font-medium overflow-x-auto"
          >
            {(
              [
                { id: 'play', label: 'Board' },
                { id: 'bots', label: 'Bots' },
                { id: 'cards', label: 'Tiles' },
                { id: 'multiplayer', label: 'Two-Player' },
                { id: 'history', label: 'History' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                  activeTab === item.id
                    ? 'border-[#0F766E] dark:border-teal-400 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="hidden sm:flex items-center justify-end min-w-[96px] shrink-0">
            {(activeTab === 'bots' || activeTab === 'cards') && (
              <button
                type="button"
                onClick={handleStartConfiguredMatch}
                className="px-3.5 py-1.5 rounded-lg bg-[#0F766E] hover:bg-[#0D655E] text-xs font-medium text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Start Match
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Router */}
      <main className="flex-1 min-h-0 overflow-y-auto">
        {activeTab === 'bots' && (
          <BotsView
            setup={setup}
            stats={stats}
            onUpdateSetup={handleUpdateSetup}
            onOpenTiles={() => setActiveTab('cards')}
            onStartMatch={handleStartConfiguredMatch}
          />
        )}

        {activeTab === 'cards' && (
          <TilesConfigView
            setup={setup}
            pieceStyle={pieceStyle}
            onUpdateSetup={handleUpdateSetup}
            onOpenBots={() => setActiveTab('bots')}
            onStartMatch={handleStartConfiguredMatch}
          />
        )}

        {activeTab === 'multiplayer' && (
          <MultiplayerView
            cardsEnabled={config.cardsEnabled}
            timeControl={config.timeControl}
            p2pStatus={p2pStatus}
            onStartLocalMatch={(autoFlipLocal, withCards, timeControl: TimeControlId) => {
              startMatch({
                ...config,
                mode: 'local',
                autoFlipLocal,
                cardsEnabled: withCards,
                timeControl,
                seed: generateSeed(),
              });
            }}
            onStartLinkDuel={(hostColor, withCards) => {
              startMatch({
                ...config,
                mode: 'link',
                playerColor: hostColor,
                cardsEnabled: withCards,
                timeControl: 'untimed',
                seed: generateSeed(),
              });
            }}
            onCreateP2PHost={async (hostColor, withCards, timeControl: TimeControlId) => {
              const client = ensureP2PClient();
              setP2pMyColor(hostColor);
              pendingHostInitRef.current = {
                ...config,
                mode: 'p2p',
                playerColor: hostColor,
                cardsEnabled: withCards,
                timeControl,
                seed: generateSeed(),
              };
              return client.createHostOffer();
            }}
            onAcceptP2PAnswer={async (answerCode) => {
              const client = ensureP2PClient();
              await client.acceptGuestAnswer(answerCode);
            }}
            onJoinP2POffer={async (offerCode) => {
              const client = ensureP2PClient();
              return client.joinWithOffer(offerCode);
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryView
            stats={stats}
            history={history}
            pieceStyle={pieceStyle}
            onReviewGame={handleLoadHistoryGame}
            onDeleteGame={handleDeleteHistoryGame}
            onClearHistory={handleClearHistory}
            onResetStats={handleResetStats}
            onGoToBoard={() => setActiveTab('play')}
          />
        )}

        {activeTab === 'play' && (
          <div
            className={`min-h-full w-full max-w-[1320px] mx-auto px-2 sm:px-5 wide:px-5 py-1 sm:py-2 wide:py-2.5 flex flex-col items-center justify-center wide:gap-4 lg:gap-6 [--board-sq:min(calc(100dvh-72px),calc(100vw-324px),760px)] xl:[--board-sq:min(calc(100dvh-76px),calc(100vw-412px),800px)] ${
              boardSide === 'right' ? 'wide:flex-row-reverse' : 'wide:flex-row'
            }`}
          >
            {/* Primary Board Column: Full-height hero square in Landscape (wide:), balanced vertical stack in Portrait */}
            <div
              className={`w-full mx-auto wide:mx-0 flex flex-col wide:w-auto wide:max-w-none wide:shrink-0 ${
                showDockTicker
                  ? 'max-w-[min(100%,720px,calc(100dvh-180px))]'
                  : 'max-w-[min(100%,720px,calc(100dvh-140px))]'
              }`}
            >
              {/* Portrait-only Top Opponent Strip */}
              <div className="wide:hidden">{renderPlayerStrip(topColor)}</div>

              {/* Board Frame: [EvalBar] + [ChessBoard] (+ [Portrait Utility Rail]) */}
              <div className="relative flex items-stretch rounded-xl shadow-lg ring-1 ring-slate-900/10 dark:ring-white/10 bg-white dark:bg-[#151921]">
                {/* Left Side: Live Vertical Evaluation Bar */}
                <EvalBar evaluation={liveEval} orientation={orientation} />

                {/* Center: Square Chessboard (scales up to full available height in Landscape) */}
                <div className="flex-1 min-w-0 wide:flex-none wide:w-[var(--board-sq)] wide:h-[var(--board-sq)] wide:rounded-r-xl overflow-hidden">
                  <ChessBoard
                    chess={viewedChess}
                    orientation={orientation}
                    theme={boardTheme}
                    pieceStyle={pieceStyle}
                    interactive={canInteract}
                    isReviewingHistory={isReviewingHistory}
                    lastMove={viewedSnap.lastMove}
                    showLastMoveArrow={showArrow}
                    traps={
                      dealingState.active
                        ? viewedSnap.traps.slice(
                            0,
                            dealingState.baseVisibleCount + dealingState.placedInBatch
                          )
                        : viewedSnap.traps
                    }
                    cardsEnabled={config.cardsEnabled}
                    cardVisibility={config.cardVisibility}
                    stasisLock={viewedSnap.stasisLock}
                    wards={viewedSnap.wards}
                    lineBarrier={viewedSnap.lineBarrier}
                    shadowCloak={viewedSnap.shadowCloak}
                    chosenOne={viewedSnap.chosenOne}
                    poisonedPieces={viewedSnap.poisonedPieces}
                    activeAnimation={isReviewingHistory ? null : activeAnimation}
                    activeKills={isReviewingHistory ? [] : activeKills}
                    gmReactionId={isReviewingHistory ? null : gmReactionId}
                    dealingOverlay={
                      dealingState.active && !isReviewingHistory
                        ? {
                            tiles: dealingState.batchTiles,
                            activeIndex: dealingState.activeIndex,
                            isStamping: dealingState.isStamping,
                          }
                        : null
                    }
                    onAttemptMove={(from, to, promo) => commitMove(from, to, promo)}
                    onStatusHint={setStatusHint}
                  />
                </div>

                {/* Portrait-only Slim Right Utility Rail */}
                <div className="wide:hidden w-8 sm:w-9 shrink-0 flex flex-col items-center justify-between py-1.5 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] rounded-r-xl">
                  <div className="flex flex-col items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowArrow((a) => !a)}
                      title={showArrow ? 'Hide last-move arrow' : 'Show last-move arrow'}
                      aria-label={showArrow ? 'Hide last-move arrow' : 'Show last-move arrow'}
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        showArrow
                          ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <MoveUpRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundOn((s) => !s)}
                      title={soundOn ? 'Mute sound' : 'Unmute sound'}
                      aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDarkMode((d) => !d)}
                      title={darkMode ? 'Light mode' : 'Dark mode'}
                      aria-label={darkMode ? 'Light mode' : 'Dark mode'}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAppearance((v) => !v)}
                      title="Board & piece finish"
                      aria-label="Board and piece finish"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        showAppearance
                          ? 'text-[#0F766E] dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-col items-center gap-1">
                    {liveSnap.moves.length > 0 && (
                      <button
                        type="button"
                        onClick={handleCopyPgn}
                        title="Copy game PGN"
                        aria-label="Copy game PGN"
                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 cursor-pointer"
                      >
                        {pgnCopied ? (
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    )}
                  </div>
                </div>

                {/* Portrait Appearance Popover */}
                <div className="wide:hidden">
                  {renderAppearancePopover('right-10 sm:right-11 top-2')}
                </div>
              </div>

              {/* Portrait-only Bottom Player Strip ("You") */}
              <div className="wide:hidden">{renderPlayerStrip(bottomColor)}</div>

              {/* Portrait-only Compact Control Dock directly beneath "You" strip */}
              <div className="wide:hidden @container rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-2.5 py-2 space-y-1.5">
                {renderDockTicker()}
                {renderPlaybackAndControls()}
              </div>
            </div>

            {/* Landscape-only Right Command Panel (matches board height flush top-to-bottom) */}
            <aside
              aria-label="Match panel"
              className="hidden wide:flex flex-col w-[268px] lg:w-[308px] xl:w-[344px] h-[var(--board-sq)] shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] shadow-lg"
            >
              {/* 1. Top Opponent Strip */}
              <div className="shrink-0 px-3 py-2 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/35 rounded-t-xl">
                {renderPlayerStrip(topColor)}
              </div>

              {/* 2. Clickable / Expandable Tile Event & Active Effects Inspector */}
              {showDockTicker && (
                <div className="@container shrink-0 px-2.5 py-2 border-b border-slate-200/80 dark:border-slate-800">
                  {renderDockTicker()}
                </div>
              )}

              {/* 3. Scrollable Interactive 2-Column Move Log */}
              <div
                ref={moveListRef}
                className="flex-1 min-h-0 overflow-y-auto px-2.5 py-2"
              >
                {movePairs.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-3 py-4 text-xs text-slate-400 dark:text-slate-500">
                    <p className="font-medium text-slate-500 dark:text-slate-400">
                      {currentTurn === 'w' ? 'White to move' : 'Black to move'}
                    </p>
                    <p className="mt-1 text-[11px]">
                      Tap or drag a piece to start the match
                    </p>
                  </div>
                ) : (
                  <div className="space-y-0.5">
                    {movePairs.map((pair) => (
                      <div
                        key={pair.moveNum}
                        className="grid grid-cols-[2rem_1fr_1fr] items-center gap-1 font-mono text-xs"
                      >
                        <span className="text-[11px] text-slate-400 dark:text-slate-500 text-right pr-1 select-none">
                          {pair.moveNum}.
                        </span>
                        {pair.white ? (
                          <button
                            type="button"
                            onClick={() => setViewPly(pair.white!.ply)}
                            className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                              clampedViewPly === pair.white.ply
                                ? 'bg-[#0F766E]/15 text-[#0F766E] dark:text-teal-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="truncate">{pair.white.san}</span>
                            {(pair.white.cardTriggered || pair.white.wardBroken) && (
                              <Sparkles className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" />
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                        {pair.black ? (
                          <button
                            type="button"
                            onClick={() => setViewPly(pair.black!.ply)}
                            className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                              clampedViewPly === pair.black.ply
                                ? 'bg-[#0F766E]/15 text-[#0F766E] dark:text-teal-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="truncate">{pair.black.san}</span>
                            {(pair.black.cardTriggered || pair.black.wardBroken) && (
                              <Sparkles className="w-3 h-3 shrink-0 text-amber-500 dark:text-amber-400" />
                            )}
                          </button>
                        ) : (
                          <span />
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 4. Playback, Match Actions & Board Utilities */}
              <div className="@container relative shrink-0 px-2.5 py-2 border-t border-slate-200/80 dark:border-slate-800 space-y-2">
                {renderPlaybackAndControls()}

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setShowArrow((a) => !a)}
                      title={showArrow ? 'Hide last-move arrow' : 'Show last-move arrow'}
                      aria-label={showArrow ? 'Hide last-move arrow' : 'Show last-move arrow'}
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        showArrow
                          ? 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                      }`}
                    >
                      <MoveUpRight className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setSoundOn((s) => !s)}
                      title={soundOn ? 'Mute sound' : 'Unmute sound'}
                      aria-label={soundOn ? 'Mute sound' : 'Unmute sound'}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {soundOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setDarkMode((d) => !d)}
                      title={darkMode ? 'Light mode' : 'Dark mode'}
                      aria-label={darkMode ? 'Light mode' : 'Dark mode'}
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      {darkMode ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5" />}
                    </button>

                    <button
                      type="button"
                      onClick={() => setShowAppearance((v) => !v)}
                      title="Board & piece finish"
                      aria-label="Board and piece finish"
                      className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                        showAppearance
                          ? 'text-[#0F766E] dark:text-teal-400 bg-teal-50 dark:bg-teal-950/50'
                          : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                      }`}
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                    </button>

                    <button
                      type="button"
                      onClick={() => setBoardSide((s) => (s === 'right' ? 'left' : 'right'))}
                      title={
                        boardSide === 'right'
                          ? 'Move board to left side'
                          : 'Move board to right side'
                      }
                      aria-label={
                        boardSide === 'right'
                          ? 'Move board to left side'
                          : 'Move board to right side'
                      }
                      className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  {liveSnap.moves.length > 0 && (
                    <button
                      type="button"
                      onClick={handleCopyPgn}
                      title="Copy game PGN"
                      aria-label="Copy game PGN"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {pgnCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                          <span>Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>PGN</span>
                        </>
                      )}
                    </button>
                  )}
                </div>

                {/* Landscape Appearance Popover anchored cleanly above the utility bar */}
                {renderAppearancePopover(
                  boardSide === 'right' ? 'left-2 bottom-12' : 'right-2 bottom-12'
                )}
              </div>

              {/* 5. Bottom Player Strip ("You") */}
              <div className="shrink-0 px-3 py-2 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/35 rounded-b-xl">
                {renderPlayerStrip(bottomColor)}
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* End State / Victory Modal */}
      {gameState === 'GAME_OVER' && showGameOverModal && activeTab === 'play' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="gameover-title"
        >
          <div className="w-full max-w-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-6 text-center shadow-2xl animate-subtle-pop">
            <div className="w-16 h-16 mx-auto rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 dark:bg-[#1E2430] flex items-center justify-center shadow-sm">
              <ChessPiece type="k" color="w" styleId={pieceStyle} className="w-11 h-11" />
            </div>
            <h2
              id="gameover-title"
              className="mt-4 font-display text-2xl font-semibold text-slate-900 dark:text-slate-50"
            >
              {gameOverSummary.title}
            </h2>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              {gameOverSummary.detail}
            </p>
            <div className="mt-6 space-y-2.5">
              <button
                type="button"
                onClick={handlePlayAgain}
                className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer whitespace-nowrap"
              >
                Play Again
              </button>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowGameOverModal(false)}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Review Game
                </button>
                <button
                  type="button"
                  onClick={handleCleanBoard}
                  className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Home
                </button>
              </div>
              <button
                type="button"
                onClick={() => {
                  setShowGameOverModal(false);
                  setActiveTab('bots');
                }}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                Edit Bots &amp; Tiles
              </button>
            </div>
          </div>
        </div>
      )}

      {showIntro && !showSplash && (
        <FirstTimeIntro
          pieceStyle={pieceStyle}
          onStartPlaying={() => handleCloseIntro(false)}
          onCustomizeMatch={() => handleCloseIntro(true)}
        />
      )}

      {showSplash && (
        <SplashScreen pieceStyle={pieceStyle} onComplete={handleSplashComplete} />
      )}

      <OfflineIndicator />
    </div>
  );
}
