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
  ClipboardPaste,
  Copy,
  Crown,
  EyeOff,
  Flag,
  Flame,
  Handshake,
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
  generateBoardTraps,
  generateSeed,
  isChaosCheckmate,
} from './engine/traps';
import {
  applyChaosMove,
  extractSnapshot,
  makeInitialSnapshot,
  replayDuelTokens,
} from './engine/matchRules';
import {
  applyBossMatchConfig,
  createInitialBossState,
  getBossDef,
  isBossId,
} from './engine/bosses';
import { resolveQueuedPremove, type QueuedPremove } from './engine/premove';
import {
  TIME_CONTROLS,
  type BoardThemeId,
  type BoardTrap,
  type BossAbilityEvent,
  type BossId,
  type GameState,
  type MatchConfig,
  type MatchSetup,
  type PieceKillEvent,
  type PieceStyleId,
  type SavedGameOutcome,
  type SavedGameRecord,
  type Snapshot,
  type TileEffectId,
  type TimeControlId,
  type TriggeredTileEvent,
} from './types/chess';
import {
  appendGameHistory,
  buildPgnFromMoves,
  clearGameHistory,
  deleteGameHistoryEntry,
  loadGameHistory,
} from './utils/history';
import {
  decodeDuelFromHash,
  encodeDuelLink,
  getStoredLinkSeat,
  saveStoredLinkSeat,
} from './utils/linkDuel';
import { soundEngine } from './utils/sound';
import {
  applyMatchResultToStats,
  applyTileTriggerToStats,
  computeNextDailyStreak,
  getDailyStreakStatus,
  loadPlayerStats,
  recordDailyStreakCompletion,
  resetPlayerStats,
  type DailyStreakTransition,
  type PlayerStats,
} from './utils/stats';
import {
  clearSavedBotMatch,
  hasSeenIntro,
  loadPrefs,
  loadSavedBotMatch,
  markIntroSeen,
  persistBotMatchState,
  savePrefs,
} from './utils/storage';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  signInAsGuest,
  signInWithGoogle,
  signOutUser,
} from './firebase';
import {
  acceptLiveDraw,
  acceptLiveRematch,
  cancelWaitingRoom,
  clearLiveDrawOffer,
  commitLiveMove,
  createLiveRoom,
  declineLiveRematch,
  extractRoomCodeFromHash,
  flagLiveMatchTimeout,
  joinLiveRoom,
  loadLastRoomCode,
  offerLiveDraw,
  requestLiveRematch,
  resignLiveMatch,
  saveLastRoomCode,
  subscribeToLiveMatch,
  type LiveMatchDoc,
  type LiveMoveDoc,
  type LiveRematchDoc,
  type LiveRoomStatus,
} from './utils/firebaseLiveMatch';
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
  isMidMatch: boolean;
}

// Persistence, schema migrations, and initial snapshot helpers live in ./utils/storage and ./engine/matchRules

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
  const [splashPhase, setSplashPhase] = useState<'holding' | 'fading' | 'done'>('holding');
  const showSplash = splashPhase !== 'done';
  const [showIntro, setShowIntro] = useState<boolean>(false);
  const pendingFirstTimeIntroRef = useRef<boolean>(
    !hasSeenIntro() &&
      !restoredMatch &&
      !(
        typeof window !== 'undefined' &&
        (decodeDuelFromHash(window.location.hash) ||
          extractRoomCodeFromHash(window.location.hash))
      )
  );
  const [darkMode, setDarkMode] = useState<boolean>(initialPrefs.darkMode);
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>(initialPrefs.themeId);
  const [pieceStyle, setPieceStyle] = useState<PieceStyleId>(initialPrefs.pieceStyle);
  const [soundOn, setSoundOn] = useState<boolean>(initialPrefs.soundOn);
  const [showArrow, setShowArrow] = useState<boolean>(initialPrefs.showArrow);
  const [boardSide, setBoardSide] = useState<'left' | 'right'>(initialPrefs.boardSide);
  const [showAppearance, setShowAppearance] = useState<boolean>(false);

  const handleSplashRevealApp = useCallback(() => {
    setSplashPhase((prev) => (prev === 'holding' ? 'fading' : prev));
  }, []);

  const handleSplashComplete = useCallback(() => {
    setSplashPhase('done');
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
  const statsRef = useRef<PlayerStats>(stats);
  statsRef.current = stats;
  const dailyStreakStatus = useMemo(() => getDailyStreakStatus(stats), [stats]);
  const [lastMatchStreakNotice, setLastMatchStreakNotice] = useState<{
    kind: DailyStreakTransition | 'resigned';
    streak: number;
    isNewBest: boolean;
  } | null>(null);
  const [history, setHistory] = useState<SavedGameRecord[]>(() => loadGameHistory());
  const [isArchivedReview, setIsArchivedReview] = useState<boolean>(false);
  const matchRecordedRef = useRef<boolean>(false);

  // Match configuration (restored automatically if an in-progress bot match was saved)
  const initialBootConfig = useMemo<MatchConfig>(() => {
    if (restoredMatch?.config) {
      return restoredMatch.config;
    }
    return applyBossMatchConfig({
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
    });
  }, [initialPrefs.botId, restoredMatch]);

  const [config, setConfig] = useState<MatchConfig>(() => initialBootConfig);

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

  // Complete move timeline (index 0 = starting position, last index = live game state)
  const [timeline, setTimeline] = useState<Snapshot[]>(() => {
    if (restoredMatch?.timeline) {
      return restoredMatch.timeline;
    }
    const bootTraps = initialBootConfig.cardsEnabled
      ? generateBoardTraps(
          initialBootConfig.seed,
          initialBootConfig.enabledCardIds,
          initialBootConfig.cardCount
        )
      : [];
    return [
      makeInitialSnapshot(
        bootTraps,
        undefined,
        createInitialBossState(initialBootConfig.botId, initialBootConfig.playerColor)
      ),
    ];
  });
  const [viewPly, setViewPly] = useState<number>(() =>
    restoredMatch ? restoredMatch.timeline.length - 1 : 0
  );

  const [gameState, setGameState] = useState<GameState>('PLAYING');
  const [orientation, setOrientation] = useState<Color>(() => restoredMatch?.orientation ?? 'w');
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [timedOutBy, setTimedOutBy] = useState<Color | null>(null);
  const [drawAgreed, setDrawAgreed] = useState<boolean>(false);
  const [showResignConfirm, setShowResignConfirm] = useState<boolean>(false);
  const [localDrawOfferBy, setLocalDrawOfferBy] = useState<Color | null>(null);
  const [drawBusy, setDrawBusy] = useState<boolean>(false);
  const [queuedPremove, setQueuedPremove] = useState<QueuedPremove | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState<boolean>(false);
  const gameOverModalTimerRef = useRef<number | null>(null);

  const clearGameOverModalTimer = useCallback(() => {
    if (gameOverModalTimerRef.current !== null) {
      window.clearTimeout(gameOverModalTimerRef.current);
      gameOverModalTimerRef.current = null;
    }
  }, []);

  useEffect(() => clearGameOverModalTimer, [clearGameOverModalTimer]);

  // Optional chess clocks (null when Untimed)
  const [clocks, setClocks] = useState<{ w: number; b: number } | null>(
    () => restoredMatch?.clocks ?? null
  );

  const [activeReveal, setActiveReveal] = useState<TriggeredTileEvent | null>(null);
  const [expandedEffect, setExpandedEffect] = useState<boolean>(false);
  const [activeBossEvent, setActiveBossEvent] = useState<BossAbilityEvent | null>(null);
  const [expandedBoss, setExpandedBoss] = useState<boolean>(false);
  const [activeAnimation, setActiveAnimation] = useState<TriggeredTileEvent | null>(null);
  const [activeKills, setActiveKills] = useState<PieceKillEvent[]>([]);
  const [dealingState, setDealingState] = useState<DealingState>({
    active: false,
    batchTiles: [],
    baseVisibleCount: 0,
    placedInBatch: 0,
    activeIndex: -1,
    isStamping: false,
    isMidMatch: false,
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

  // Link Duel local seat ownership & Firebase Cloud Live Match
  const [linkMyColor, setLinkMyColor] = useState<Color>('w');
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [liveRoomCode, setLiveRoomCode] = useState<string | null>(null);
  const [liveMatchDoc, setLiveMatchDoc] = useState<LiveMatchDoc | null>(null);
  const [liveRematchDoc, setLiveRematchDoc] = useState<LiveRematchDoc | null>(null);
  const [rematchBusy, setRematchBusy] = useState<boolean>(false);
  const [liveRoomStatus, setLiveRoomStatus] = useState<'idle' | LiveRoomStatus>('idle');
  const [liveMyColor, setLiveMyColor] = useState<Color>('w');
  const [liveOpponentName, setLiveOpponentName] = useState<string>('Opponent');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [lastRoomCode, setLastRoomCode] = useState<string | null>(() => loadLastRoomCode());
  const [pendingInviteRoomCode, setPendingInviteRoomCode] = useState<string | null>(() =>
    typeof window !== 'undefined' ? extractRoomCodeFromHash(window.location.hash) : null
  );
  const initializedLiveKeyRef = useRef<string | null>(null);
  const joinedRematchRef = useRef<string | null>(null);

  // Persist visual preferences & sync dark class + PWA theme-color
  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) {
      themeMeta.setAttribute('content', darkMode ? '#0E1116' : '#F4F5F7');
    }
    soundEngine.enabled = soundOn;
    savePrefs({
      themeId: boardThemeId,
      pieceStyle,
      darkMode,
      soundOn,
      showArrow,
      boardSide,
      botId: config.botId,
    });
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
  const isBossMatch = config.mode === 'bot' && isBossId(config.botId);
  const isCardsLocked = isBossMatch || (gameState === 'PLAYING' && livePly > 0);

  // Accurate live evaluation for the viewed position (cached per FEN for instant move scrubbing)
  const evalCacheRef = useRef<Map<string, EvalResult>>(new Map());
  const [liveEval, setLiveEval] = useState<EvalResult>({ cp: 15, mateIn: null });

  useEffect(() => {
    if (showSplash) return;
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
  }, [showSplash, viewedSnap.fen]);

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
          if (config.mode === 'p2p' && liveRoomCode && currentTurn === liveMyColor) {
            void flagLiveMatchTimeout(liveRoomCode, currentTurn).catch(() => {
              // Ignore if opponent already closed the match
            });
          }
          return { ...prev, [currentTurn]: 0 };
        }
        return { ...prev, [currentTurn]: remaining };
      });
    }, 100);

    return () => window.clearInterval(timer);
  }, [
    clocks !== null,
    config.mode,
    config.timeControl,
    currentTurn,
    dealingState.active,
    gameState,
    liveMyColor,
    livePly,
    liveRoomCode,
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

    const isLiveCheckmate = isChaosCheckmate(liveChess, {
      stasisLock: liveSnap.stasisLock,
      lineBarrier: liveSnap.lineBarrier,
      shadowCloak: liveSnap.shadowCloak,
      chosenOne: liveSnap.chosenOne,
      wards: liveSnap.wards,
    });

    if (timedOutBy) {
      winnerColor = timedOutBy === 'w' ? 'b' : 'w';
      resultLabel = `${winnerColor === 'w' ? 'White' : 'Black'} wins on time`;
    } else if (resignedBy) {
      winnerColor = resignedBy === 'w' ? 'b' : 'w';
      resultLabel = `${winnerColor === 'w' ? 'White' : 'Black'} wins by resignation`;
    } else if (drawAgreed) {
      resultLabel = 'Draw by agreement';
    } else if (isLiveCheckmate) {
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

    const playedToCompletion = !resignedBy && livePly > 0;
    const completedAt = new Date();

    if (playedToCompletion) {
      const nextDaily = computeNextDailyStreak(statsRef.current, completedAt);
      setLastMatchStreakNotice({
        kind: nextDaily.transition,
        streak: nextDaily.dailyStreak,
        isNewBest: nextDaily.isNewBest,
      });
    } else if (resignedBy) {
      const currentDaily = getDailyStreakStatus(statsRef.current, completedAt);
      setLastMatchStreakNotice({
        kind: 'resigned',
        streak: currentDaily.activeStreak,
        isNewBest: false,
      });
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
          playedToCompletion,
          now: completedAt,
        })
      );
    } else {
      if (config.mode === 'p2p') {
        outcome = winnerColor === null ? 'draw' : winnerColor === liveMyColor ? 'win' : 'loss';
      } else {
        outcome = winnerColor === null ? 'draw' : 'finished';
      }
      if (playedToCompletion) {
        setStats((prev) => recordDailyStreakCompletion(prev, completedAt));
      }
    }

    const bot = config.mode === 'bot' ? getBotById(config.botId) : null;
    const opponentName = bot
      ? bot.name
      : config.mode === 'local'
        ? 'Pass & Play'
        : config.mode === 'link'
          ? 'Link Duel'
          : liveOpponentName || 'Live Opponent';
    const opponentSub = bot
      ? bot.isBoss
        ? 'Boss'
        : `${bot.elo}`
      : config.mode === 'p2p' && liveRoomCode
        ? `Room ${liveRoomCode}`
        : undefined;

    const savedRecord: SavedGameRecord = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      playedAt: Date.now(),
      mode: config.mode,
      botId: bot?.id,
      opponentName,
      opponentSub,
      playerColor: config.mode === 'p2p' ? liveMyColor : config.playerColor,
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
    drawAgreed,
    gameState,
    isArchivedReview,
    liveChess,
    liveMyColor,
    liveOpponentName,
    livePly,
    liveRoomCode,
    liveSnap,
    resignedBy,
    timedOutBy,
    timeline,
  ]);

  // Keyboard arrow navigation (Left/Right/Up/Down/Home/End) + Escape to cancel confirm/pre-move
  useEffect(() => {
    if (activeTab !== 'play') return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA')) return;

      if (e.key === 'Escape') {
        if (showResignConfirm) {
          e.preventDefault();
          setShowResignConfirm(false);
          return;
        }
        if (queuedPremove) {
          e.preventDefault();
          setQueuedPremove(null);
          return;
        }
      } else if (e.key === 'ArrowLeft') {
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
  }, [activeTab, livePly, queuedPremove, showResignConfirm]);

  // Clear transient status hint (pause timer while splash/intro or mid-match glove drop is active)
  useEffect(() => {
    if (!statusHint || showSplash || showIntro || dealingState.active) return;
    const t = window.setTimeout(() => setStatusHint(null), 3800);
    return () => window.clearTimeout(t);
  }, [dealingState.active, showIntro, showSplash, statusHint]);

  // Auto-dismiss triggered tile reveal banner after 6.5s (pauses while expanded so user can read comfortably)
  useEffect(() => {
    if (!activeReveal || expandedEffect) return;
    const t = window.setTimeout(() => setActiveReveal(null), 6500);
    return () => window.clearTimeout(t);
  }, [activeReveal, expandedEffect]);

  // Auto-dismiss live Boss ability callout after 7s unless dossier is expanded
  useEffect(() => {
    if (!activeBossEvent || expandedBoss) return;
    const t = window.setTimeout(() => setActiveBossEvent(null), 7000);
    return () => window.clearTimeout(t);
  }, [activeBossEvent, expandedBoss]);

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
    (batchTiles: BoardTrap[], baseVisibleCount: number, isMidMatch = false) => {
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
          isMidMatch,
        });
        return;
      }

      const count = batchTiles.length;
      const startOffset = isMidMatch ? 320 : 40;
      const stepMs = isMidMatch ? 820 : count <= 4 ? 235 : count <= 8 ? 175 : 115;
      const stampOffset = isMidMatch ? 360 : count >= 8 ? 60 : 95;
      const liftOffset = isMidMatch ? 240 : count >= 8 ? 45 : 75;

      setDealingState({
        active: true,
        batchTiles,
        baseVisibleCount,
        placedInBatch: 0,
        activeIndex: -1,
        isStamping: false,
        isMidMatch,
      });

      for (let i = 0; i < count; i++) {
        const moveAt = startOffset + i * stepMs;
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

      const exitAt = startOffset + count * stepMs + (isMidMatch ? 420 : 50);
      const doneAt = exitAt + (isMidMatch ? 340 : 190);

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

  const applyMoveToState = useCallback(
    (
      state: Snapshot,
      from: Square,
      to: Square,
      promotion: PieceSymbol | undefined,
      matchCfg: MatchConfig
    ) => applyChaosMove(state, from, to, promotion, matchCfg, { pickKillStyle: pickRandomKillStyle }),
    []
  );

  // Start / reset a match with a given MatchConfig
  const startMatch = useCallback(
    (nextCfg: MatchConfig) => {
      clearDealTimers();
      clearGameOverModalTimer();
      matchRecordedRef.current = false;
      setIsArchivedReview(false);
      if (nextCfg.mode === 'bot') {
        clearSavedBotMatch();
      }

      // Boss encounters always run in hidden Chaos mode with each Boss's curated tile loadout
      const effectiveCfg = applyBossMatchConfig(nextCfg);

      const initialTraps = effectiveCfg.cardsEnabled
        ? generateBoardTraps(effectiveCfg.seed, effectiveCfg.enabledCardIds, effectiveCfg.cardCount)
        : [];

      const initialBossState =
        effectiveCfg.mode === 'bot'
          ? createInitialBossState(effectiveCfg.botId, effectiveCfg.playerColor)
          : null;

      const tc = TIME_CONTROLS[effectiveCfg.timeControl] ?? TIME_CONTROLS.untimed;

      setConfig(effectiveCfg);
      setTimeline([makeInitialSnapshot(initialTraps, undefined, initialBossState)]);
      setViewPly(0);
      setActiveReveal(null);
      setExpandedEffect(false);
      setActiveBossEvent(null);
      setExpandedBoss(false);
      setActiveAnimation(null);
      setActiveKills([]);
      setResignedBy(null);
      setTimedOutBy(null);
      setDrawAgreed(false);
      setShowResignConfirm(false);
      setLocalDrawOfferBy(null);
      setDrawBusy(false);
      setQueuedPremove(null);
      setLiveRematchDoc(null);
      setRematchBusy(false);
      setLastMatchStreakNotice(null);
      setShowGameOverModal(false);
      setBotThinking(false);
      setClocks(tc.initialMs > 0 ? { w: tc.initialMs, b: tc.initialMs } : null);
      setGameState('PLAYING');
      setOrientation(effectiveCfg.mode === 'local' ? 'w' : effectiveCfg.playerColor);
      setActiveTab('play');

      if (effectiveCfg.mode !== 'link' && window.location.hash.includes('duel=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      if (effectiveCfg.cardsEnabled && initialTraps.length > 0) {
        runDealingChoreography(initialTraps, 0, false);
      } else {
        setDealingState({
          active: false,
          batchTiles: [],
          baseVisibleCount: 0,
          placedInBatch: 0,
          activeIndex: 0,
          isStamping: false,
          isMidMatch: false,
        });
      }
    },
    [clearDealTimers, clearGameOverModalTimer, runDealingChoreography]
  );

  const handleUpdateSetup = useCallback(
    (patch: Partial<MatchSetup>) => {
      const nextSetup: MatchSetup = { ...setup, ...patch };
      setSetup(nextSetup);

      const hasTilePatch =
        'cardsEnabled' in patch ||
        'cardCount' in patch ||
        'cardVisibility' in patch ||
        'enabledCardIds' in patch ||
        'midMatchDrops' in patch;

      // When the board is idle (before move 1 on a standard bot board), mirror Tiles-screen
      // edits directly onto the waiting board without leaving the Tiles tab.
      if (
        hasTilePatch &&
        livePly === 0 &&
        gameState === 'PLAYING' &&
        config.mode === 'bot' &&
        !isBossId(config.botId) &&
        !isArchivedReview
      ) {
        clearDealTimers();
        const nextSeed = generateSeed();
        const nextCfg: MatchConfig = {
          ...config,
          cardsEnabled: nextSetup.cardsEnabled,
          cardVisibility: nextSetup.cardVisibility,
          enabledCardIds: nextSetup.enabledCardIds,
          cardCount: nextSetup.cardCount,
          midMatchDrops: nextSetup.midMatchDrops,
          seed: nextSeed,
        };
        const nextTraps = nextCfg.cardsEnabled
          ? generateBoardTraps(nextCfg.seed, nextCfg.enabledCardIds, nextCfg.cardCount)
          : [];
        setConfig(nextCfg);
        setTimeline([
          makeInitialSnapshot(
            nextTraps,
            undefined,
            createInitialBossState(nextCfg.botId, nextCfg.playerColor)
          ),
        ]);
        setViewPly(0);
        setDealingState({
          active: false,
          batchTiles: [],
          baseVisibleCount: 0,
          placedInBatch: 0,
          activeIndex: 0,
          isStamping: false,
          isMidMatch: false,
        });
      }
    },
    [clearDealTimers, config, gameState, isArchivedReview, livePly, setup]
  );

  // Load a Link Duel from a URL hash, pasted URL, or chat message and lock this device to its seat
  const loadDuelFromString = useCallback(
    (rawInput: string): { ok: boolean; error?: string } => {
      const payload = decodeDuelFromHash(rawInput);
      if (!payload) {
        return {
          ok: false,
          error: 'No valid Link Duel code found. Copy the full link or message from your friend.',
        };
      }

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

      const { valid, timeline: builtTimeline, isGameOver } = replayDuelTokens(
        payload.moves,
        matchCfg,
        { pickKillStyle: pickRandomKillStyle }
      );

      if (!valid) {
        const errMsg = 'Incoming duel link failed move-legality verification and was rejected.';
        setStatusHint(errMsg);
        return { ok: false, error: errMsg };
      }

      const latest = builtTimeline[builtTimeline.length - 1];
      const verifiedChess = new Chess(latest.fen);
      const turnToPlay = verifiedChess.turn();
      const storedSeat = getStoredLinkSeat(payload.seed);
      const mySeat: Color = storedSeat ?? turnToPlay;
      saveStoredLinkSeat(payload.seed, mySeat);

      setLinkMyColor(mySeat);
      setConfig(matchCfg);
      setTimeline(builtTimeline);
      setViewPly(builtTimeline.length - 1);
      setOrientation(mySeat);
      setClocks(null);
      setTimedOutBy(null);
      setResignedBy(null);
      setActiveReveal(null);
      setActiveAnimation(null);
      setActiveKills([]);
      setActiveBossEvent(null);
      setGameState(isGameOver ? 'GAME_OVER' : 'PLAYING');
      setShowGameOverModal(isGameOver);
      setActiveTab('play');
      setShowIntro(false);

      const canonicalUrl = encodeDuelLink(payload);
      if (window.location.href !== canonicalUrl) {
        window.history.replaceState(null, '', canonicalUrl);
      }

      if (isGameOver) {
        setStatusHint('Link Duel finished.');
      } else if (turnToPlay === mySeat) {
        setStatusHint(
          `Your turn (${mySeat === 'w' ? 'White' : 'Black'}). Make your move, then tap Send.`
        );
      } else {
        setStatusHint(
          `Waiting for ${turnToPlay === 'w' ? 'White' : 'Black'}’s reply. Tap Paste when they send their move back.`
        );
      }
      return { ok: true };
    },
    [config.botId]
  );

  // Load incoming #duel=... hash on initial boot AND whenever the URL hash changes while open
  const loadDuelRef = useRef(loadDuelFromString);
  loadDuelRef.current = loadDuelFromString;

  useEffect(() => {
    const processHash = () => {
      if (window.location.hash.includes('duel=')) {
        loadDuelRef.current(window.location.hash);
        return;
      }
      const roomFromHash = extractRoomCodeFromHash(window.location.hash);
      if (roomFromHash) {
        setPendingInviteRoomCode(roomFromHash);
        setActiveTab('multiplayer');
        setShowIntro(false);
      }
    };
    processHash();
    window.addEventListener('hashchange', processHash);
    return () => window.removeEventListener('hashchange', processHash);
  }, []);

  // Commit a move from user, bot, or P2P peer
  const commitMove = useCallback(
    (from: Square, to: Square, promotion?: PieceSymbol, isRemote = false): boolean => {
      if (gameState !== 'PLAYING') return false;

      const currentLive = timeline[timeline.length - 1];
      const moverColor = new Chess(currentLive.fen).turn();
      if (config.mode === 'link' && moverColor !== linkMyColor) return false;
      const res = applyMoveToState(currentLive, from, to, promotion, config);
      if (!res.ok || !res.next) return false;

      const nextSnapshot = extractSnapshot(res.next);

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
      }

      if (res.next.bossEvent) {
        setActiveBossEvent(res.next.bossEvent);
      }

      if (res.next.droppedTiles.length > 0) {
        const baseCount = res.next.traps.length - res.next.droppedTiles.length;
        const droppedSquares = res.next.droppedTiles.map((t) => t.square);
        const sqList = droppedSquares.join(' and ');
        runDealingChoreography(res.next.droppedTiles, baseCount, true);
        setStatusHint(
          res.next.bossEvent?.abilityName === 'Living Chronicle'
            ? `The Storywalker inscribed ${droppedSquares.length} Fate Tiles on ${sqList}.`
            : `Game Master placed ${droppedSquares.length} new tiles on ${sqList}.`
        );
      }

      if (res.next.sound === 'gameover') soundEngine.playGameOver();
      else if (res.next.sound === 'tile' && res.next.triggeredEvent) {
        const def = TILE_EFFECTS[res.next.triggeredEvent.cardId];
        soundEngine.playTileEffect(res.next.triggeredEvent.cardId, def.kind === 'boon');
      } else if (res.next.bossEvent) {
        soundEngine.playTileEffect(
          res.next.bossEvent.kind === 'signature' ? 'chosen_one' : 'shadow_cloak',
          res.next.bossEvent.kind === 'signature'
        );
      } else if (res.next.sound === 'check') soundEngine.playCheck();
      else if (res.next.sound === 'capture') soundEngine.playCapture();
      else soundEngine.playMove();

      // Any move played clears a pending local draw offer
      setLocalDrawOfferBy(null);

      const nextChess = new Chess(res.next.fen);
      const nextTurn = nextChess.turn();
      const isCheckmate =
        res.next.isGameOver &&
        isChaosCheckmate(nextChess, {
          stasisLock: res.next.stasisLock,
          lineBarrier: res.next.lineBarrier,
          shadowCloak: res.next.shadowCloak,
          chosenOne: res.next.chosenOne,
          wards: res.next.wards,
        });

      if (res.next.isGameOver) {
        setGameState('GAME_OVER');
        setQueuedPremove(null);
        setShowResignConfirm(false);
        clearGameOverModalTimer();
        if (isCheckmate) {
          // Hold the board briefly so both players see the mating move and checkmated King before Game Over opens
          setStatusHint('Checkmate!');
          gameOverModalTimerRef.current = window.setTimeout(() => {
            gameOverModalTimerRef.current = null;
            setShowGameOverModal(true);
          }, 1800);
        } else {
          setShowGameOverModal(true);
        }
      }

      if (config.mode === 'p2p' && !isRemote && liveRoomCode && authUser) {
        const winner: '' | Color | 'draw' = res.next.isGameOver
          ? isCheckmate
            ? nextTurn === 'w'
              ? 'b'
              : 'w'
            : 'draw'
          : '';
        void commitLiveMove({
          roomCode: liveRoomCode,
          user: authUser,
          ply: nextTimeline.length - 1,
          color: moverColor,
          from,
          to,
          promotion,
          nextTurn,
          isGameOver: res.next.isGameOver,
          winner,
        }).catch((err) => {
          setStatusHint(
            err instanceof Error && err.message.toLowerCase().includes('quota')
              ? err.message
              : 'Could not sync move to cloud room. Check your connection.'
          );
        });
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
        if (!res.next.isGameOver) {
          if (nextTurn !== linkMyColor) {
            setStatusHint('Move ready — tap Send to share your turn with your opponent.');
          } else {
            setStatusHint('Bonus turn! Make your second move, then tap Send.');
          }
        }
      }

      return true;
    },
    [
      applyMoveToState,
      authUser,
      clearGameOverModalTimer,
      config,
      gameState,
      linkMyColor,
      liveRoomCode,
      runDealingChoreography,
      timeline,
    ]
  );

  // Firebase Auth readiness gate
  useEffect(() => {
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setAuthUser(user);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const handleJoinLiveRoomByCode = useCallback(
    async (rawCode: string) => {
      if (!authUser) {
        throw new Error('Sign in with Google or continue as Guest first.');
      }
      setLiveError(null);
      const { roomCode, myColor, match } = await joinLiveRoom(rawCode, authUser);
      initializedLiveKeyRef.current = null;
      joinedRematchRef.current = null;
      setLiveMyColor(myColor);
      setLiveRoomCode(roomCode);
      setLastRoomCode(roomCode);
      setLiveMatchDoc(match);
      setLiveRematchDoc(null);
      setLiveRoomStatus(match.status);
      setLiveOpponentName(
        match.hostUid === authUser.uid
          ? match.guestName || 'Opponent'
          : match.hostName || 'Opponent'
      );
      setPendingInviteRoomCode(null);
      if (window.location.hash.includes('room=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }
    },
    [authUser]
  );

  // Auto-join an invited #room=XXXXXX once authenticated
  useEffect(() => {
    if (!authReady || !authUser || !pendingInviteRoomCode) return;
    const code = pendingInviteRoomCode;
    setPendingInviteRoomCode(null);
    void handleJoinLiveRoomByCode(code).catch((err) => {
      setLiveError(err instanceof Error ? err.message : 'Could not join invited room.');
      setActiveTab('multiplayer');
    });
  }, [authReady, authUser, handleJoinLiveRoomByCode, pendingInviteRoomCode]);

  // Keep latest callbacks/state in a ref so the Firestore onSnapshot listener never churns
  const liveSyncRef = useRef({
    config,
    timeline,
    gameState,
    commitMove,
    startMatch,
    handleJoinLiveRoomByCode,
  });
  liveSyncRef.current = {
    config,
    timeline,
    gameState,
    commitMove,
    startMatch,
    handleJoinLiveRoomByCode,
  };

  const activeLiveConfigRef = useRef<MatchConfig | null>(null);

  // Real-time Firestore subscription for the active Live Match room
  const authUid = authUser?.uid ?? null;
  useEffect(() => {
    if (!authReady || !authUid || !liveRoomCode) return;

    const unsubscribe = subscribeToLiveMatch({
      roomCode: liveRoomCode,
      uid: authUid,
      onMatch: (match) => {
        const latest = liveSyncRef.current;
        const myColor: Color =
          match.hostUid === authUid ? match.hostColor : match.hostColor === 'w' ? 'b' : 'w';
        const oppName =
          match.hostUid === authUid
            ? match.guestName || 'Opponent'
            : match.hostName || 'Opponent';

        setLiveMatchDoc(match);
        setLiveRoomStatus(match.status);
        setLiveMyColor(myColor);
        setLiveOpponentName(oppName);

        const matchKey = `${match.roomCode}:${match.seed}`;
        if (
          (match.status === 'active' || match.status === 'finished') &&
          match.guestUid !== '' &&
          initializedLiveKeyRef.current !== matchKey
        ) {
          initializedLiveKeyRef.current = matchKey;
          const liveCfg: MatchConfig = {
            mode: 'p2p',
            botId: latest.config.botId,
            playerColor: myColor,
            autoFlipLocal: false,
            cardsEnabled: match.cardsEnabled,
            cardVisibility: match.cardVisibility,
            enabledCardIds:
              match.enabledCardIds.length > 0 ? match.enabledCardIds : [...ALL_TILE_EFFECT_IDS],
            cardCount: match.cardCount,
            midMatchDrops: match.midMatchDrops,
            timeControl: match.timeControl,
            seed: match.seed,
          };
          activeLiveConfigRef.current = liveCfg;
          latest.startMatch(liveCfg);
          setStatusHint(`Live match in room ${match.roomCode} vs ${oppName}.`);
        }

        if (match.status === 'finished' && latest.gameState === 'PLAYING') {
          if (match.resignedBy) {
            setResignedBy(match.resignedBy);
            setShowResignConfirm(false);
            setQueuedPremove(null);
            setGameState('GAME_OVER');
            setShowGameOverModal(true);
            soundEngine.playGameOver();
          } else if (match.winner === 'draw' && match.ply === latest.timeline.length - 1) {
            setDrawAgreed(true);
            setShowResignConfirm(false);
            setQueuedPremove(null);
            setGameState('GAME_OVER');
            setShowGameOverModal(true);
            soundEngine.playGameOver();
          } else if (
            (match.winner === 'w' || match.winner === 'b') &&
            match.ply === latest.timeline.length - 1
          ) {
            setTimedOutBy(match.winner === 'w' ? 'b' : 'w');
            setShowResignConfirm(false);
            setQueuedPremove(null);
            setGameState('GAME_OVER');
            setShowGameOverModal(true);
            soundEngine.playTimeout();
          }
        }
      },
      onMoves: (moves: LiveMoveDoc[]) => {
        const latest = liveSyncRef.current;
        const liveCfg = activeLiveConfigRef.current;
        if (!liveCfg) return;
        const isAlreadyLive =
          latest.config.mode === 'p2p' && latest.config.seed === liveCfg.seed;
        const currentPly = isAlreadyLive ? latest.timeline.length - 1 : 0;
        if (moves.length <= currentPly) return;

        // Incremental single move from opponent (preserves animations, tile reveals & sound)
        if (isAlreadyLive && moves.length === currentPly + 1) {
          const nextMove = moves[moves.length - 1];
          if (nextMove && nextMove.ply === currentPly + 1) {
            latest.commitMove(
              nextMove.from,
              nextMove.to,
              nextMove.promotion ? nextMove.promotion : undefined,
              true
            );
          }
          return;
        }

        // Catch-up replay when rejoining/refreshing an in-progress live room
        const tokens = moves.map((m) => `${m.from}${m.to}${m.promotion || ''}`);
        const replayed = replayDuelTokens(tokens, liveCfg, {
          pickKillStyle: pickRandomKillStyle,
        });
        if (replayed.valid) {
          setTimeline(replayed.timeline);
          setViewPly(replayed.timeline.length - 1);
          if (replayed.isGameOver) {
            setGameState('GAME_OVER');
            setShowGameOverModal(true);
          }
        }
      },
      onRematch: (rematch) => {
        setLiveRematchDoc(rematch);
        if (
          rematch.status === 'accepted' &&
          rematch.nextRoomCode &&
          rematch.requestedByUid === authUid &&
          joinedRematchRef.current !== rematch.nextRoomCode
        ) {
          joinedRematchRef.current = rematch.nextRoomCode;
          void liveSyncRef.current
            .handleJoinLiveRoomByCode(rematch.nextRoomCode)
            .then(() => {
              setStatusHint(`Rematch accepted! Joined room ${rematch.nextRoomCode}.`);
            })
            .catch(() => {
              setStatusHint(`Rematch room ${rematch.nextRoomCode} is ready.`);
            });
        } else if (rematch.status === 'pending' && rematch.requestedByUid !== authUid) {
          setStatusHint('Opponent wants a rematch — accept or decline.');
        } else if (rematch.status === 'declined' && rematch.requestedByUid === authUid) {
          setStatusHint('Opponent declined the rematch.');
        }
      },
      onError: (err) => {
        setLiveError(
          err.message.toLowerCase().includes('quota')
            ? 'Daily Firebase quota exceeded. Offline modes remain available.'
            : 'Live match connection interrupted. Tap Rejoin if needed.'
        );
      },
    });

    return unsubscribe;
  }, [authReady, authUid, liveRoomCode]);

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

    const lastMoveTriggeredBoss = Boolean(lastMoveRec?.bossTriggered);

    // Extra breathing room after False Floor falls, tile triggers, boss abilities, captures/kills, and Tempo Surge double-turns
    const preDelayMs = lastWasFalseFloor
      ? 2300
      : isBotDoubleTurn
        ? 2100
        : lastMoveTriggeredTile
          ? 1850
          : lastMoveTriggeredBoss
            ? 1650
            : lastMoveRec?.captured
              ? 1450
              : liveSnap.moves.length === 0
                ? 500
                : 750;

    const hasBoardTiles = config.cardsEnabled || liveSnap.traps.length > 0;
    const effectiveVisibility = config.cardVisibility;

    const revealedTraps =
      hasBoardTiles && effectiveVisibility === 'revealed'
        ? liveSnap.traps.filter((t) => !t.triggered)
        : undefined;

    const mysterySquares =
      hasBoardTiles && effectiveVisibility === 'hidden'
        ? liveSnap.traps.filter((t) => !t.triggered).map((t) => t.square)
        : undefined;

    const triggeredCardIds = hasBoardTiles
      ? liveSnap.events.map((e) => e.cardId)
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
        mysterySquares,
        enabledCardIds: hasBoardTiles ? config.enabledCardIds : undefined,
        triggeredCardIds,
        wards: liveSnap.wards,
        poisonedPieces: liveSnap.poisonedPieces,
        isBonusTurn: isBotDoubleTurn,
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
    config.enabledCardIds,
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
    liveSnap.poisonedPieces,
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
    if (config.mode === 'p2p') return liveRoomStatus === 'active' && currentTurn === liveMyColor;
    if (config.mode === 'link') return currentTurn === linkMyColor;
    return true;
  }, [
    botThinking,
    config.mode,
    config.playerColor,
    currentTurn,
    dealingState.active,
    gameState,
    isReviewingHistory,
    linkMyColor,
    liveMyColor,
    liveRoomStatus,
  ]);

  const premoveColor: Color | null = useMemo(() => {
    if (config.mode === 'bot') return config.playerColor;
    if (config.mode === 'p2p') return liveMyColor;
    return null;
  }, [config.mode, config.playerColor, liveMyColor]);

  const canPremove = useMemo(() => {
    if (gameState !== 'PLAYING' || isReviewingHistory || dealingState.active || !premoveColor) {
      return false;
    }
    if (currentTurn === premoveColor) return false;
    if (config.mode === 'p2p') return liveRoomStatus === 'active';
    return config.mode === 'bot';
  }, [
    config.mode,
    currentTurn,
    dealingState.active,
    gameState,
    isReviewingHistory,
    liveRoomStatus,
    premoveColor,
  ]);

  // Cancel queued pre-move immediately if game ends or the premoved piece is no longer ours
  useEffect(() => {
    if (!queuedPremove) return;
    if (gameState !== 'PLAYING' || !premoveColor) {
      setQueuedPremove(null);
      return;
    }
    const piece = liveChess.get(queuedPremove.from);
    if (!piece || piece.color !== premoveColor) {
      setQueuedPremove(null);
    }
  }, [gameState, liveChess, premoveColor, queuedPremove]);

  // Auto-execute queued pre-move as soon as it becomes our turn and the move is legal
  useEffect(() => {
    if (!canInteract || !queuedPremove || !premoveColor || currentTurn !== premoveColor) {
      return;
    }
    const pending = queuedPremove;
    const timer = window.setTimeout(() => {
      setQueuedPremove(null);
      const resolved = resolveQueuedPremove(liveChess, pending, {
        stasisLock: liveSnap.stasisLock,
        lineBarrier: liveSnap.lineBarrier,
        shadowCloak: liveSnap.shadowCloak,
        chosenOne: liveSnap.chosenOne,
        wards: liveSnap.wards,
      });
      if (resolved.legal) {
        commitMove(resolved.from, resolved.to, resolved.promotion);
      } else {
        setStatusHint('Pre-move cancelled — move is no longer legal.');
      }
    }, 45);
    return () => window.clearTimeout(timer);
  }, [
    canInteract,
    commitMove,
    currentTurn,
    liveChess,
    liveSnap.chosenOne,
    liveSnap.lineBarrier,
    liveSnap.shadowCloak,
    liveSnap.stasisLock,
    liveSnap.wards,
    premoveColor,
    queuedPremove,
  ]);

  const confirmResign = () => {
    if (gameState !== 'PLAYING') return;
    setShowResignConfirm(false);
    setQueuedPremove(null);
    setLocalDrawOfferBy(null);
    clearGameOverModalTimer();
    const resigningColor =
      config.mode === 'bot'
        ? config.playerColor
        : config.mode === 'p2p'
          ? liveMyColor
          : config.mode === 'link'
            ? linkMyColor
            : currentTurn;
    setResignedBy(resigningColor);
    setGameState('GAME_OVER');
    setShowGameOverModal(true);
    soundEngine.playGameOver();
    if (config.mode === 'p2p' && liveRoomCode) {
      void resignLiveMatch(liveRoomCode, resigningColor).catch(() => {
        setStatusHint('Could not sync resignation to the cloud room.');
      });
    }
  };

  const handleOfferDraw = () => {
    if (gameState !== 'PLAYING' || drawBusy) return;
    if (config.mode === 'p2p' && liveRoomCode && liveRoomStatus === 'active') {
      setDrawBusy(true);
      void offerLiveDraw(liveRoomCode, liveMyColor)
        .then(() => {
          setStatusHint('Draw offer sent to opponent.');
        })
        .catch((err) => {
          setStatusHint(
            err instanceof Error ? err.message : 'Could not send draw offer.'
          );
        })
        .finally(() => setDrawBusy(false));
      return;
    }
    if (config.mode === 'local') {
      setLocalDrawOfferBy(currentTurn);
    }
  };

  const handleDeclineDraw = () => {
    if (drawBusy) return;
    if (config.mode === 'p2p' && liveRoomCode) {
      setDrawBusy(true);
      void clearLiveDrawOffer(liveRoomCode)
        .then(() => {
          setStatusHint('Draw offer declined.');
        })
        .catch(() => {
          setStatusHint('Could not update draw offer.');
        })
        .finally(() => setDrawBusy(false));
      return;
    }
    setLocalDrawOfferBy(null);
  };

  const handleAcceptDraw = () => {
    if (gameState !== 'PLAYING' || drawBusy) return;
    setQueuedPremove(null);
    setShowResignConfirm(false);
    clearGameOverModalTimer();
    if (config.mode === 'p2p' && liveRoomCode) {
      setDrawBusy(true);
      void acceptLiveDraw(liveRoomCode)
        .then(() => {
          setDrawAgreed(true);
          setGameState('GAME_OVER');
          setShowGameOverModal(true);
          soundEngine.playGameOver();
        })
        .catch((err) => {
          setStatusHint(
            err instanceof Error ? err.message : 'Could not accept draw offer.'
          );
        })
        .finally(() => setDrawBusy(false));
      return;
    }
    if (config.mode === 'local') {
      setLocalDrawOfferBy(null);
      setDrawAgreed(true);
      setGameState('GAME_OVER');
      setShowGameOverModal(true);
      soundEngine.playGameOver();
    }
  };

  const handleAcceptLiveRematch = useCallback(async () => {
    if (!liveRoomCode || !liveMatchDoc || !authUser) return;
    setRematchBusy(true);
    try {
      const { nextRoomCode, nextMatch } = await acceptLiveRematch({
        prevRoomCode: liveRoomCode,
        prevMatch: liveMatchDoc,
        user: authUser,
        newSeed: generateSeed(),
      });
      initializedLiveKeyRef.current = null;
      joinedRematchRef.current = nextRoomCode;
      setLiveRoomCode(nextRoomCode);
      setLastRoomCode(nextRoomCode);
      setLiveMatchDoc(nextMatch);
      setLiveRematchDoc(null);
      setLiveRoomStatus('waiting');
      setLiveMyColor(nextMatch.hostColor);
      setShowGameOverModal(false);
      setStatusHint(`Rematch accepted! Starting room ${nextRoomCode}...`);
    } catch (err) {
      setStatusHint(
        err instanceof Error ? err.message : 'Could not start rematch room.'
      );
    } finally {
      setRematchBusy(false);
    }
  }, [authUser, liveMatchDoc, liveRoomCode]);

  const handleDeclineLiveRematch = useCallback(async () => {
    if (!liveRoomCode || !authUser) return;
    setRematchBusy(true);
    try {
      await declineLiveRematch({ prevRoomCode: liveRoomCode, user: authUser });
      setStatusHint('You declined the rematch.');
    } catch (err) {
      setStatusHint(
        err instanceof Error ? err.message : 'Could not decline rematch.'
      );
    } finally {
      setRematchBusy(false);
    }
  }, [authUser, liveRoomCode]);

  const handlePlayAgain = () => {
    const newSeed = generateSeed();
    if (config.mode === 'p2p' && liveRoomCode && liveMatchDoc && authUser) {
      if (rematchBusy) return;
      // If opponent already requested a rematch, clicking Rematch immediately accepts!
      if (
        liveRematchDoc?.status === 'pending' &&
        liveRematchDoc.requestedByUid !== authUser.uid
      ) {
        void handleAcceptLiveRematch();
        return;
      }
      if (
        liveRematchDoc?.status === 'pending' &&
        liveRematchDoc.requestedByUid === authUser.uid
      ) {
        return;
      }
      setRematchBusy(true);
      void requestLiveRematch({ prevRoomCode: liveRoomCode, user: authUser })
        .then(({ existingOfferByOpponent }) => {
          if (existingOfferByOpponent) {
            return handleAcceptLiveRematch();
          }
          setStatusHint('Rematch requested — waiting for opponent to accept.');
        })
        .catch((err) => {
          setStatusHint(
            err instanceof Error ? err.message : 'Could not request rematch.'
          );
        })
        .finally(() => setRematchBusy(false));
      return;
    }
    startMatch({
      ...config,
      cardVisibility: setup.cardVisibility,
      enabledCardIds: setup.enabledCardIds,
      cardCount: setup.cardCount,
      midMatchDrops: setup.midMatchDrops,
      seed: newSeed,
    });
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
    const cleanBotId = isBossId(config.botId) ? 'novice-400' : config.botId;
    setSetup((prev) => ({
      ...prev,
      botId: isBossId(prev.botId) ? 'novice-400' : prev.botId,
      playerColor: 'w',
      cardsEnabled: false,
      timeControl: 'untimed',
    }));
    startMatch({
      ...config,
      mode: 'bot',
      botId: cleanBotId,
      playerColor: 'w',
      cardsEnabled: false,
      timeControl: 'untimed',
      seed: generateSeed(),
    });
  }, [config, startMatch]);

  const handleLoadHistoryGame = useCallback(
    (record: SavedGameRecord) => {
      clearDealTimers();
      clearGameOverModalTimer();
      matchRecordedRef.current = true;
      setIsArchivedReview(true);
      setConfig(record.config);
      setTimeline(record.timeline);
      setViewPly(record.timeline.length - 1);
      setActiveReveal(null);
      setExpandedEffect(false);
      setActiveBossEvent(null);
      setExpandedBoss(false);
      setActiveAnimation(null);
      setActiveKills([]);
      setResignedBy(null);
      setTimedOutBy(null);
      setDrawAgreed(false);
      setShowResignConfirm(false);
      setLocalDrawOfferBy(null);
      setQueuedPremove(null);
      setLiveRematchDoc(null);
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
        isMidMatch: false,
      });
      setStatusHint(
        `Reviewing saved match vs ${record.opponentName} (${record.resultLabel}). Use arrows or move list to step through.`
      );
      setActiveTab('play');
    },
    [clearDealTimers, clearGameOverModalTimer]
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
          title: 'Chessaos — Your Turn',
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

  const handlePasteLinkDuelFromBoard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      const res = loadDuelFromString(text);
      if (!res.ok) {
        setStatusHint(
          res.error ?? 'Copy your friend’s move link first, or paste it in the Two-Player tab.'
        );
      }
    } catch {
      setActiveTab('multiplayer');
      setStatusHint('Paste your friend’s Link Duel URL in the Link Duel box.');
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
    if (drawAgreed) {
      return {
        title: 'Draw by agreement',
        detail: `Both players agreed to a draw after ${liveSnap.moves.length} moves.`,
      };
    }
    const isLiveCheckmate = isChaosCheckmate(liveChess, {
      stasisLock: liveSnap.stasisLock,
      lineBarrier: liveSnap.lineBarrier,
      shadowCloak: liveSnap.shadowCloak,
      chosenOne: liveSnap.chosenOne,
      wards: liveSnap.wards,
    });
    if (isLiveCheckmate) {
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
  }, [currentTurn, drawAgreed, liveChess, liveSnap, resignedBy, timedOutBy]);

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
      if (activeBot.isBoss) {
        return {
          name: activeBot.name,
          sub: 'Boss',
          shortSub: 'Boss',
        };
      }
      return {
        name: activeBot.name,
        sub: `${activeBot.elo}`,
        shortSub: `${activeBot.elo}`,
      };
    }
    if (config.mode === 'p2p') {
      const roomLabel = liveRoomCode ? `Room ${liveRoomCode}` : 'Live Match';
      return side === liveMyColor
        ? { name: 'You', sub: roomLabel, shortSub: liveRoomCode ?? 'Live' }
        : { name: liveOpponentName || 'Opponent', sub: roomLabel, shortSub: 'Live' };
    }
    if (config.mode === 'link') {
      const sideLabel = side === 'w' ? 'White' : 'Black';
      return side === linkMyColor
        ? { name: 'You', sub: sideLabel, shortSub: sideLabel }
        : { name: 'Opponent', sub: sideLabel, shortSub: sideLabel };
    }
    return {
      name: side === 'w' ? 'Player 1 (White)' : 'Player 2 (Black)',
      sub: 'Pass & Play',
      shortSub: 'Local',
    };
  };

  const isTabletopSpin = config.mode === 'local' && config.autoFlipLocal;
  const boardRotated180 = isTabletopSpin && currentTurn !== orientation;

  const remainingTrapsCount = viewedSnap.traps.filter((t) => !t.triggered).length;

  const renderPlayerStrip = (side: Color) => {
    const info = labelForSide(side);
    const captured = side === 'w' ? material.capturedByWhite : material.capturedByBlack;
    const adv = side === 'w' ? material.whiteAdvantage : -material.whiteAdvantage;
    const isTurn = !isReviewingHistory && gameState === 'PLAYING' && currentTurn === side;
    const isBotSide = config.mode === 'bot' && side !== config.playerColor;
    const isHumanYou =
      (config.mode === 'bot' && side === config.playerColor) ||
      (config.mode === 'p2p' && side === liveMyColor) ||
      (config.mode === 'link' && side === linkMyColor);
    const sideMs = clocks ? clocks[side] : null;
    const lowClock = sideMs !== null && sideMs <= 30_000;
    const critClock = sideMs !== null && sideMs <= 10_000;

    return (
      <div className="@container flex items-center justify-between gap-2 py-1 px-0.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <div
            className={`w-7 h-7 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
              isBotSide && (activeBot.id === 'master-2100' || activeBot.isBoss)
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
              {isHumanYou && dailyStreakStatus.activeStreak > 0 && (
                <span
                  title={
                    dailyStreakStatus.completedToday
                      ? `Daily streak: ${dailyStreakStatus.activeStreak} ${dailyStreakStatus.activeStreak === 1 ? 'day' : 'days'} (active today)`
                      : `Daily streak: ${dailyStreakStatus.activeStreak} ${dailyStreakStatus.activeStreak === 1 ? 'day' : 'days'} — complete a game today to extend`
                  }
                  className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums shrink-0 ${
                    dailyStreakStatus.completedToday
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-amber-600/70 dark:text-amber-400/70'
                  }`}
                >
                  <Flame className="w-3 h-3 shrink-0" />
                  {dailyStreakStatus.activeStreak}d
                </span>
              )}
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

  const activeBossDef = useMemo(
    () => (config.mode === 'bot' ? getBossDef(config.botId) : null),
    [config.botId, config.mode]
  );
  const viewedBossState = viewedSnap.bossState ?? null;

  const hasActiveBoardStatus =
    viewedSnap.wards.length > 0 ||
    viewedSnap.poisonedPieces.length > 0 ||
    Boolean(viewedSnap.chosenOne) ||
    Boolean(viewedSnap.shadowCloak) ||
    Boolean(viewedSnap.lineBarrier) ||
    Boolean(viewedSnap.stasisLock);

  const reviewedMoveEvent =
    isReviewingHistory || isArchivedReview
      ? viewedSnap.events.find((e) => e.ply === clampedViewPly) ?? null
      : null;
  const latestTileEvent = viewedSnap.events[0] ?? null;

  const reviewedBossEvent =
    isReviewingHistory || isArchivedReview
      ? (viewedSnap.bossEvents ?? []).find((e) => e.ply === clampedViewPly) ?? null
      : null;
  const featuredBossEvent = reviewedBossEvent ?? (!isReviewingHistory ? activeBossEvent : null);

  const showDockTicker = Boolean(
    featuredBossEvent ||
      reviewedMoveEvent ||
      activeReveal ||
      statusHint ||
      hasActiveBoardStatus ||
      config.cardsEnabled ||
      viewedSnap.traps.length > 0
  );

  // Paired move history rows for the Landscape sidebar interactive move log
  const movePairs = useMemo(() => {
    const pairs: Array<{
      moveNum: number;
      white?: {
        san: string;
        ply: number;
        cardTriggered?: TileEffectId;
        wardBroken?: boolean;
        bossTriggered?: string;
      };
      black?: {
        san: string;
        ply: number;
        cardTriggered?: TileEffectId;
        wardBroken?: boolean;
        bossTriggered?: string;
      };
    }> = [];
    for (let i = 0; i < liveSnap.moves.length; i += 2) {
      const w = liveSnap.moves[i];
      const b = liveSnap.moves[i + 1];
      pairs.push({
        moveNum: Math.floor(i / 2) + 1,
        white: w
          ? {
              san: w.san,
              ply: i + 1,
              cardTriggered: w.cardTriggered,
              wardBroken: w.wardBroken,
              bossTriggered: w.bossTriggered,
            }
          : undefined,
        black: b
          ? {
              san: b.san,
              ply: i + 2,
              cardTriggered: b.cardTriggered,
              wardBroken: b.wardBroken,
              bossTriggered: b.bossTriggered,
            }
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
              onClick={() => setPieceStyle('staunton')}
              className={`px-2 py-0.5 text-[11px] font-medium rounded cursor-pointer ${
                pieceStyle === 'staunton'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              Staunton
            </button>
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

  const bossBannerTone = (bossId: BossId): string => {
    switch (bossId) {
      case 'boss-illusionist':
        return 'bg-indigo-500/12 border border-indigo-500/35 text-slate-800 dark:text-slate-100';
      case 'boss-storywalker':
        return 'bg-amber-500/12 border border-amber-500/35 text-slate-800 dark:text-slate-100';
      case 'boss-shapeshifter':
        return 'bg-emerald-500/12 border border-emerald-500/35 text-slate-800 dark:text-slate-100';
      case 'boss-overseer':
        return 'bg-rose-500/12 border border-rose-500/35 text-slate-800 dark:text-slate-100';
    }
  };

  const renderBossStrip = () => {
    if (!activeBossDef) return null;
    const charges = viewedBossState?.signatureChargesLeft ?? activeBossDef.signatureMaxCharges;
    const maxCharges = activeBossDef.signatureMaxCharges;

    return (
      <div className="rounded-lg border border-slate-200/80 dark:border-slate-700/80 bg-slate-50/75 dark:bg-slate-900/45 px-2 py-1 text-[11px] @[300px]:text-xs">
        <button
          type="button"
          onClick={() => setExpandedBoss((v) => !v)}
          aria-expanded={expandedBoss}
          className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
        >
          <div className="flex items-center gap-1.5 min-w-0">
            <div className="w-4 h-4 rounded bg-slate-900 border border-slate-700 flex items-center justify-center shrink-0">
              <BotEmblem botId={activeBossDef.id} className="w-3 h-3" />
            </div>
            <span className="font-semibold text-slate-900 dark:text-slate-100 truncate">
              {activeBossDef.passiveName}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="hidden @[315px]:inline font-mono tabular-nums text-[11px] text-slate-500 dark:text-slate-400">
              {activeBossDef.signatureName} ·
            </span>
            <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600 dark:text-slate-300">
              {charges}/{maxCharges}
            </span>
            {expandedBoss ? (
              <ChevronUp className="w-3.5 h-3.5 text-slate-400" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
            )}
          </div>
        </button>

        {expandedBoss && (
          <div className="mt-1.5 pt-1.5 border-t border-slate-200/80 dark:border-slate-700/70 space-y-1 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
            <p>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Passive · {activeBossDef.passiveName}:
              </span>{' '}
              {activeBossDef.passiveSummary}
            </p>
            <p>
              <span className="font-semibold text-slate-900 dark:text-slate-100">
                Signature · {activeBossDef.signatureName} ({charges}/{maxCharges}):
              </span>{' '}
              {activeBossDef.signatureSummary}
            </p>
            <p className="text-slate-500 dark:text-slate-400">
              <span className="font-medium text-slate-700 dark:text-slate-200">
                Trigger:
              </span>{' '}
              {activeBossDef.signatureCondition} ·{' '}
              <span className="font-medium text-slate-700 dark:text-slate-200">
                AI:
              </span>{' '}
              {activeBossDef.aiStyleName}
            </p>
          </div>
        )}
      </div>
    );
  };

  const renderDockTicker = () => {
    if (!showDockTicker) return null;
    const featuredEvent = reviewedMoveEvent ?? (!isReviewingHistory ? activeReveal : null);
    const featuredDef = featuredEvent ? TILE_EFFECTS[featuredEvent.cardId] : null;
    const latestDef = latestTileEvent ? TILE_EFFECTS[latestTileEvent.cardId] : null;
    const hasSecondaryTicker = Boolean(
      featuredEvent || statusHint || hasActiveBoardStatus || config.cardsEnabled || viewedSnap.traps.length > 0
    );

    return (
      <div role="status" aria-live="polite" className="space-y-1.5">
        {featuredBossEvent && (
          <div
            className={`rounded-lg px-2 py-1.5 text-[11px] @[300px]:text-xs animate-subtle-pop ${bossBannerTone(
              featuredBossEvent.bossId
            )}`}
          >
            <div className="flex items-start gap-2 min-w-0">
              <div className="w-6 h-6 shrink-0 rounded bg-slate-900 border border-slate-700 flex items-center justify-center mt-0.5">
                <BotEmblem botId={featuredBossEvent.bossId} className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0 leading-snug">
                <p>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-slate-500 dark:text-slate-400 mr-1.5">
                    {featuredBossEvent.kind === 'signature' ? 'Signature' : 'Passive'}
                  </span>
                  <strong className="font-semibold text-slate-900 dark:text-white mr-1">
                    {featuredBossEvent.abilityName}:
                  </strong>
                  <span>{featuredBossEvent.outcomeText}</span>
                </p>
              </div>
              {!reviewedBossEvent && (
                <button
                  type="button"
                  onClick={() => setActiveBossEvent(null)}
                  className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0 cursor-pointer mt-0.5"
                  aria-label="Dismiss boss alert"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        )}

        {hasSecondaryTicker && (
          <div
            className={`rounded-lg px-2 py-1 text-[11px] @[300px]:text-xs transition-colors ${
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
                  {latestDef.name}:
                </span>
                <span>
                  {latestTileEvent.outcomeText.replace(
                    new RegExp(`^${latestDef.name}[!:]?\\s*`, 'i'),
                    ''
                  )}
                </span>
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
              {!config.cardsEnabled && remainingTrapsCount > 0
                ? `${remainingTrapsCount} Fate ${remainingTrapsCount === 1 ? 'tile' : 'tiles'} inscribed · Kings immune`
                : `${remainingTrapsCount} ${config.cardVisibility === 'hidden' ? 'mystery' : 'revealed'} ${remainingTrapsCount === 1 ? 'tile' : 'tiles'} armed · Kings immune`}
            </span>
          </div>
        )}
          </div>
        )}
      </div>
    );
  };

  const isViewedCheckmate = useMemo(
    () =>
      isChaosCheckmate(viewedChess, {
        stasisLock: viewedSnap.stasisLock,
        lineBarrier: viewedSnap.lineBarrier,
        shadowCloak: viewedSnap.shadowCloak,
        chosenOne: viewedSnap.chosenOne,
        wards: viewedSnap.wards,
      }),
    [viewedChess, viewedSnap]
  );

  const activeDrawOfferBy: Color | null =
    gameState !== 'PLAYING'
      ? null
      : config.mode === 'p2p'
        ? liveMatchDoc?.drawOfferBy === 'w' || liveMatchDoc?.drawOfferBy === 'b'
          ? liveMatchDoc.drawOfferBy
          : null
        : config.mode === 'local'
          ? localDrawOfferBy
          : null;

  const isMyDrawOffer =
    activeDrawOfferBy !== null &&
    ((config.mode === 'p2p' && activeDrawOfferBy === liveMyColor) ||
      (config.mode === 'local' && activeDrawOfferBy === currentTurn));
  const isIncomingDrawOffer = activeDrawOfferBy !== null && !isMyDrawOffer;
  const canOfferDraw =
    gameState === 'PLAYING' &&
    ((config.mode === 'p2p' && liveRoomStatus === 'active') || config.mode === 'local');

  const isLiveRematch =
    config.mode === 'p2p' && Boolean(liveRoomCode && liveMatchDoc && authUser);
  const rematchPendingByMe =
    isLiveRematch &&
    liveRematchDoc?.status === 'pending' &&
    liveRematchDoc.requestedByUid === authUid;
  const rematchIncoming =
    isLiveRematch &&
    liveRematchDoc?.status === 'pending' &&
    liveRematchDoc.requestedByUid !== authUid;
  const rematchDeclined = isLiveRematch && liveRematchDoc?.status === 'declined';
  const rematchDeclinedByMe =
    rematchDeclined && liveRematchDoc?.respondedByUid === authUid;

  const renderInteractiveActionBanners = () => {
    const hasBanner =
      isIncomingDrawOffer ||
      isMyDrawOffer ||
      Boolean(queuedPremove && canPremove) ||
      (gameState === 'GAME_OVER' && rematchIncoming && !showGameOverModal);
    if (!hasBanner) return null;

    return (
      <div className="space-y-1.5">
        {isIncomingDrawOffer && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-amber-500/45 bg-amber-500/12 px-2.5 py-1.5 text-xs">
            <span className="font-medium text-slate-900 dark:text-amber-100 truncate">
              {config.mode === 'local'
                ? `${activeDrawOfferBy === 'w' ? 'White' : 'Black'} offers a draw`
                : 'Opponent offers a draw'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={drawBusy}
                onClick={handleAcceptDraw}
                className="px-2 py-0.5 rounded bg-[#0F766E] text-[11px] font-semibold text-white hover:bg-[#0D655E] disabled:opacity-50 cursor-pointer"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={drawBusy}
                onClick={handleDeclineDraw}
                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}

        {isMyDrawOffer && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 px-2.5 py-1.5 text-xs">
            <span className="text-slate-600 dark:text-slate-300 truncate">
              {config.mode === 'local'
                ? `Draw offered by ${activeDrawOfferBy === 'w' ? 'White' : 'Black'}`
                : 'Draw offer sent — waiting…'}
            </span>
            <div className="flex items-center gap-1 shrink-0">
              {config.mode === 'local' && (
                <button
                  type="button"
                  onClick={handleAcceptDraw}
                  className="px-2 py-0.5 rounded bg-[#0F766E] text-[11px] font-semibold text-white hover:bg-[#0D655E] cursor-pointer"
                >
                  Accept
                </button>
              )}
              <button
                type="button"
                disabled={drawBusy}
                onClick={handleDeclineDraw}
                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                {config.mode === 'local' ? 'Decline' : 'Cancel'}
              </button>
            </div>
          </div>
        )}

        {queuedPremove && canPremove && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-xs">
            <span className="font-mono text-[11px] font-medium text-rose-700 dark:text-rose-200 truncate">
              Pre-move: {queuedPremove.from} → {queuedPremove.to}
              {queuedPremove.promotion ? `=${queuedPremove.promotion.toUpperCase()}` : ''}
            </span>
            <button
              type="button"
              onClick={() => setQueuedPremove(null)}
              className="px-2 py-0.5 rounded border border-rose-400/50 text-[11px] font-medium text-rose-700 dark:text-rose-200 hover:bg-rose-500/15 cursor-pointer shrink-0"
            >
              Cancel
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && rematchIncoming && !showGameOverModal && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-teal-500/45 bg-teal-500/12 px-2.5 py-1.5 text-xs">
            <span className="font-medium text-slate-900 dark:text-teal-100 truncate">
              Opponent wants a rematch
            </span>
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={rematchBusy}
                onClick={() => void handleAcceptLiveRematch()}
                className="px-2 py-0.5 rounded bg-[#0F766E] text-[11px] font-semibold text-white hover:bg-[#0D655E] disabled:opacity-50 cursor-pointer"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={rematchBusy}
                onClick={() => void handleDeclineLiveRematch()}
                className="px-2 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  const renderPlaybackAndControls = () => (
    <>
      {renderInteractiveActionBanners()}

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
              {!rematchDeclined && (
                <button
                  type="button"
                  disabled={rematchPendingByMe || rematchBusy}
                  onClick={handlePlayAgain}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-55 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <span>
                    {rematchPendingByMe
                      ? 'Waiting…'
                      : rematchIncoming
                        ? 'Accept Rematch'
                        : 'Rematch'}
                  </span>
                </button>
              )}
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
            <>
              {canOfferDraw && (
                <button
                  type="button"
                  disabled={drawBusy || Boolean(activeDrawOfferBy)}
                  onClick={handleOfferDraw}
                  title={activeDrawOfferBy ? 'Draw offer already pending' : 'Offer a draw'}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-[#0F766E] dark:hover:text-teal-300 hover:border-teal-400 dark:hover:border-teal-700 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Handshake className="w-3.5 h-3.5 shrink-0" />
                  <span className="hidden @[315px]:inline">Draw</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowResignConfirm(true)}
                title="Resign match"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Flag className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden @[295px]:inline">Resign</span>
              </button>
            </>
          )}

          {config.mode === 'link' && (
            <>
              <button
                type="button"
                onClick={handleShareLinkDuel}
                title="Send your move link"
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
              <button
                type="button"
                onClick={handlePasteLinkDuelFromBoard}
                title="Paste opponent’s move link (keeps you in the app)"
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
              >
                <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden @[340px]:inline">Paste</span>
              </button>
            </>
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
              cardVisibility: setup.cardVisibility,
              enabledCardIds: setup.enabledCardIds,
              cardCount: setup.cardCount,
              midMatchDrops: setup.midMatchDrops,
              seed: generateSeed(),
            });
          }}
          title={
            isBossMatch
              ? 'Boss encounters always play with their hidden Chaos tile preset'
              : isCardsLocked
                ? 'Tile Effects are locked until this game ends'
                : config.cardsEnabled
                  ? 'Switch to Classic Chess'
                  : `Enable Tile Effects (${setup.cardCount} ${setup.cardVisibility === 'hidden' ? 'hidden' : 'revealed'} tiles${setup.midMatchDrops ? ' + drops' : ''})`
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
            {config.cardsEnabled
              ? `Tiles (${remainingTrapsCount})`
              : remainingTrapsCount > 0
                ? `Fate (${remainingTrapsCount})`
                : 'Tiles: Off'}
          </span>
          <span className="inline @[320px]:hidden">
            {config.cardsEnabled || remainingTrapsCount > 0 ? `(${remainingTrapsCount})` : 'Off'}
          </span>
        </button>
      </div>
    </>
  );

  return (
    <>
      {splashPhase !== 'holding' && (
        <div className="min-h-dvh h-dvh flex flex-col bg-[#F4F5F7] dark:bg-[#0E1116] text-[#111418] dark:text-[#F1F5F9] transition-colors overflow-hidden">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 shrink-0 border-b border-slate-200/80 dark:border-slate-800/80 bg-[#F4F5F7]/90 dark:bg-[#0E1116]/90 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-12 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => setActiveTab('play')}
            className="font-display text-lg sm:text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            Chessaos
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
            authReady={authReady}
            authUser={authUser}
            liveRoomCode={liveRoomCode}
            liveRoomStatus={liveRoomStatus}
            pendingInviteRoomCode={pendingInviteRoomCode}
            lastRoomCode={lastRoomCode}
            liveError={liveError}
            onClearLiveError={() => setLiveError(null)}
            onSignInGoogle={async () => {
              await signInWithGoogle();
            }}
            onSignInGuest={async () => {
              await signInAsGuest();
            }}
            onSignOut={async () => {
              setLiveRoomCode(null);
              setLiveMatchDoc(null);
              setLiveRoomStatus('idle');
              initializedLiveKeyRef.current = null;
              saveLastRoomCode(null);
              setLastRoomCode(null);
              await signOutUser();
            }}
            onStartLocalMatch={(autoFlipLocal, withCards, timeControl: TimeControlId) => {
              startMatch({
                ...config,
                mode: 'local',
                playerColor: 'w',
                autoFlipLocal,
                cardsEnabled: withCards,
                cardVisibility: setup.cardVisibility,
                enabledCardIds: setup.enabledCardIds,
                cardCount: setup.cardCount,
                midMatchDrops: setup.midMatchDrops,
                timeControl,
                seed: generateSeed(),
              });
            }}
            onStartLinkDuel={(hostColor, withCards) => {
              const seed = generateSeed();
              saveStoredLinkSeat(seed, hostColor);
              setLinkMyColor(hostColor);
              startMatch({
                ...config,
                mode: 'link',
                playerColor: hostColor,
                cardsEnabled: withCards,
                cardVisibility: setup.cardVisibility,
                enabledCardIds: setup.enabledCardIds,
                cardCount: setup.cardCount,
                midMatchDrops: setup.midMatchDrops,
                timeControl: 'untimed',
                seed,
              });
              if (hostColor === 'b') {
                setStatusHint('You are Black — tap Send to invite White to play the opening move.');
              }
            }}
            onOpenDuelLink={loadDuelFromString}
            onCreateLiveRoom={async (hostColor, withCards, timeControl: TimeControlId) => {
              if (!authUser) {
                throw new Error('Sign in with Google or continue as Guest first.');
              }
              setLiveError(null);
              const { roomCode, match } = await createLiveRoom({
                user: authUser,
                hostColor,
                seed: generateSeed(),
                cardsEnabled: withCards,
                cardVisibility: setup.cardVisibility,
                enabledCardIds: setup.enabledCardIds,
                cardCount: setup.cardCount,
                midMatchDrops: setup.midMatchDrops,
                timeControl,
              });
              initializedLiveKeyRef.current = null;
              joinedRematchRef.current = null;
              setLiveMyColor(hostColor);
              setLiveRoomCode(roomCode);
              setLastRoomCode(roomCode);
              setLiveMatchDoc(match);
              setLiveRematchDoc(null);
              setLiveRoomStatus('waiting');
              return roomCode;
            }}
            onJoinLiveRoom={handleJoinLiveRoomByCode}
            onCancelLiveRoom={async () => {
              if (!liveRoomCode) return;
              const codeToCancel = liveRoomCode;
              setLiveRoomCode(null);
              setLiveMatchDoc(null);
              setLiveRematchDoc(null);
              setLiveRoomStatus('idle');
              setLastRoomCode(null);
              await cancelWaitingRoom(codeToCancel);
            }}
            onReturnToLiveBoard={() => setActiveTab('play')}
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
          <div className="h-full w-full [container-type:size] overflow-y-auto wide:overflow-hidden">
            <div
              className={`min-h-full w-full max-w-[1320px] mx-auto px-2 sm:px-5 wide:px-4 pt-1 pb-2 sm:pt-1.5 sm:pb-2.5 wide:py-2 flex flex-col items-center justify-start wide:justify-center wide:gap-4 lg:gap-6 [--board-sq:min(calc(100cqh-16px),calc(100cqw-344px),760px)] lg:[--board-sq:min(calc(100cqh-20px),calc(100cqw-392px),760px)] xl:[--board-sq:min(calc(100cqh-24px),calc(100cqw-432px),800px)] ${
                boardSide === 'right' ? 'wide:flex-row-reverse' : 'wide:flex-row'
              }`}
            >
            {/* Primary Board Column: Full-height hero square in Landscape (wide:), top-anchored full-width stack in Portrait */}
            <div
              className={`w-full mx-auto wide:mx-0 flex flex-col wide:w-auto wide:max-w-none wide:shrink-0 ${
                activeBossDef
                  ? 'max-w-[min(100%,720px,calc(100cqh-178px))]'
                  : showDockTicker
                    ? 'max-w-[min(100%,720px,calc(100cqh-138px))]'
                    : 'max-w-[min(100%,720px,calc(100cqh-108px))]'
              }`}
            >
              {/* Portrait-only Top Opponent Strip (rotates 180° in Tabletop Pass & Play so across-table player reads right-side-up) */}
              <div className={`wide:hidden transition-transform duration-300 ${isTabletopSpin ? 'rotate-180' : ''}`}>
                {renderPlayerStrip(topColor)}
              </div>

              {/* Board Frame: [EvalBar] + [ChessBoard] (+ [Portrait Utility Rail]) */}
              <div className="relative flex items-stretch rounded-xl shadow-lg ring-1 ring-slate-900/10 dark:ring-white/10 bg-white dark:bg-[#151921]">
                {/* Left Side: Live Vertical Evaluation Bar */}
                <EvalBar evaluation={liveEval} orientation={orientation} />

                {/* Center: Square Chessboard (scales up to full available height in Landscape) */}
                <div className="flex-1 min-w-0 wide:flex-none wide:w-[var(--board-sq)] wide:h-[var(--board-sq)] wide:rounded-r-xl overflow-hidden">
                  <ChessBoard
                    chess={viewedChess}
                    orientation={orientation}
                    rotated180={boardRotated180}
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
                    cardsEnabled={config.cardsEnabled || viewedSnap.traps.length > 0}
                    cardVisibility={config.cardVisibility}
                    stasisLock={viewedSnap.stasisLock}
                    wards={viewedSnap.wards}
                    lineBarrier={viewedSnap.lineBarrier}
                    shadowCloak={viewedSnap.shadowCloak}
                    chosenOne={viewedSnap.chosenOne}
                    poisonedPieces={viewedSnap.poisonedPieces}
                    activeAnimation={isReviewingHistory ? null : activeAnimation}
                    activeKills={isReviewingHistory ? [] : activeKills}
                    dealingOverlay={
                      dealingState.active && !isReviewingHistory
                        ? {
                            tiles: dealingState.batchTiles,
                            activeIndex: dealingState.activeIndex,
                            placedInBatch: dealingState.placedInBatch,
                            isStamping: dealingState.isStamping,
                            isMidMatch: dealingState.isMidMatch,
                          }
                        : null
                    }
                    onAttemptMove={(from, to, promo) => commitMove(from, to, promo)}
                    onStatusHint={setStatusHint}
                    canPremove={canPremove}
                    premoveColor={premoveColor}
                    queuedPremove={isReviewingHistory ? null : queuedPremove}
                    onSetPremove={setQueuedPremove}
                    onClearPremove={() => setQueuedPremove(null)}
                    isCheckmate={isViewedCheckmate}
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
              <div className="wide:hidden @container rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-2.5 py-1.5 space-y-1.5">
                {renderBossStrip()}
                {renderDockTicker()}
                {renderPlaybackAndControls()}
              </div>
            </div>

            {/* Landscape-only Right Command Panel (matches board height flush top-to-bottom) */}
            <aside
              aria-label="Match panel"
              className="hidden wide:flex flex-col w-[268px] lg:w-[308px] xl:w-[344px] h-[var(--board-sq)] shrink-0 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] shadow-lg overflow-hidden"
            >
              {/* 1. Top Opponent Strip */}
              <div className="shrink-0 px-2.5 py-1.5 border-b border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/35">
                {renderPlayerStrip(topColor)}
              </div>

              {/* 2. Combined Boss Dossier & Tile Event Inspector (bounded height so Move Log & Bottom Strip never get crushed) */}
              {(activeBossDef || showDockTicker) && (
                <div className="@container shrink-0 max-h-[34%] overflow-y-auto px-2 py-1.5 border-b border-slate-200/80 dark:border-slate-800 space-y-1.5">
                  {renderBossStrip()}
                  {renderDockTicker()}
                </div>
              )}

              {/* 3. Scrollable Interactive 2-Column Move Log */}
              <div
                ref={moveListRef}
                className="flex-1 min-h-0 overflow-y-auto px-2 py-1.5"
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
                            title={
                              pair.white.bossTriggered
                                ? `Boss ${pair.white.bossTriggered} triggered`
                                : undefined
                            }
                            className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                              clampedViewPly === pair.white.ply
                                ? 'bg-[#0F766E]/15 text-[#0F766E] dark:text-teal-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="truncate">{pair.white.san}</span>
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {(pair.white.cardTriggered || pair.white.wardBroken) && (
                                <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-400" />
                              )}
                              {pair.white.bossTriggered && (
                                <Crown className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                              )}
                            </span>
                          </button>
                        ) : (
                          <span />
                        )}
                        {pair.black ? (
                          <button
                            type="button"
                            onClick={() => setViewPly(pair.black!.ply)}
                            title={
                              pair.black.bossTriggered
                                ? `Boss ${pair.black.bossTriggered} triggered`
                                : undefined
                            }
                            className={`flex items-center justify-between gap-1 px-2 py-1 rounded text-left transition-colors cursor-pointer ${
                              clampedViewPly === pair.black.ply
                                ? 'bg-[#0F766E]/15 text-[#0F766E] dark:text-teal-300 font-semibold'
                                : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800/80'
                            }`}
                          >
                            <span className="truncate">{pair.black.san}</span>
                            <span className="inline-flex items-center gap-0.5 shrink-0">
                              {(pair.black.cardTriggered || pair.black.wardBroken) && (
                                <Sparkles className="w-3 h-3 text-amber-500 dark:text-amber-400" />
                              )}
                              {pair.black.bossTriggered && (
                                <Crown className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                              )}
                            </span>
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
              <div className="@container relative shrink-0 px-2.5 py-1.5 border-t border-slate-200/80 dark:border-slate-800 space-y-1.5">
                {renderPlaybackAndControls()}

                <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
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
              <div className="shrink-0 px-2.5 py-1.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/35">
                {renderPlayerStrip(bottomColor)}
              </div>
            </aside>
            </div>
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
            {lastMatchStreakNotice && !isArchivedReview && (
              lastMatchStreakNotice.kind !== 'resigned' ? (
                <div className="mt-4 rounded-lg border border-amber-500/30 bg-amber-500/8 dark:bg-amber-500/10 px-3 py-2 flex items-center justify-center gap-2 text-xs">
                  <Flame className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                  <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    Daily streak: {lastMatchStreakNotice.streak}{' '}
                    {lastMatchStreakNotice.streak === 1 ? 'day' : 'days'}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">·</span>
                  <span className="text-amber-700 dark:text-amber-300 font-medium">
                    {lastMatchStreakNotice.kind === 'extended'
                      ? lastMatchStreakNotice.isNewBest
                        ? 'Extended · New best'
                        : 'Extended today'
                      : lastMatchStreakNotice.kind === 'started'
                        ? 'Activated today'
                        : 'Active today'}
                  </span>
                </div>
              ) : !dailyStreakStatus.completedToday ? (
                <div className="mt-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0E1116]/60 px-3 py-2 text-xs text-slate-500 dark:text-slate-400">
                  Play a match to completion to activate today&apos;s daily streak.
                </div>
              ) : null
            )}
            <div className="mt-6 space-y-2.5">
              {isLiveRematch ? (
                rematchIncoming ? (
                  <div className="rounded-lg border border-teal-500/40 bg-teal-500/10 p-3 space-y-2.5">
                    <p className="text-sm font-semibold text-teal-900 dark:text-teal-100">
                      Opponent wants a rematch
                    </p>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={rematchBusy}
                        onClick={() => void handleAcceptLiveRematch()}
                        className="flex-1 rounded-lg bg-[#0F766E] px-3 py-2 text-sm font-medium text-white hover:bg-[#0D655E] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        disabled={rematchBusy}
                        onClick={() => void handleDeclineLiveRematch()}
                        className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Decline
                      </button>
                    </div>
                  </div>
                ) : rematchPendingByMe ? (
                  <button
                    type="button"
                    disabled
                    className="w-full rounded-lg bg-[#0F766E]/65 px-4 py-2.5 text-sm font-medium text-white cursor-not-allowed whitespace-nowrap"
                  >
                    Rematch Requested — Waiting…
                  </button>
                ) : rematchDeclined ? (
                  <div className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0E1116]/70 px-3 py-2.5 text-xs font-medium text-slate-600 dark:text-slate-300">
                    {rematchDeclinedByMe
                      ? 'You declined the rematch.'
                      : 'Opponent declined the rematch.'}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={rematchBusy}
                    onClick={handlePlayAgain}
                    className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] disabled:opacity-55 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Rematch
                  </button>
                )
              ) : (
                <button
                  type="button"
                  onClick={handlePlayAgain}
                  className="w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer whitespace-nowrap"
                >
                  Play Again
                </button>
              )}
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

      {/* Resign Confirmation Modal */}
      {showResignConfirm && gameState === 'PLAYING' && activeTab === 'play' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/55 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resign-confirm-title"
        >
          <div className="w-full max-w-xs rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5 text-center shadow-2xl animate-subtle-pop">
            <div className="w-11 h-11 mx-auto rounded-lg border border-red-500/30 bg-red-500/10 flex items-center justify-center">
              <Flag className="w-5 h-5 text-red-600 dark:text-red-400" />
            </div>
            <h2
              id="resign-confirm-title"
              className="mt-3 font-display text-xl font-semibold text-slate-900 dark:text-slate-50"
            >
              Are you sure?
            </h2>
            <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Resigning will end this match immediately and award the win to your opponent.
            </p>
            <div className="mt-5 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowResignConfirm(false)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmResign}
                className="flex-1 rounded-lg bg-red-600 px-3 py-2 text-sm font-medium text-white hover:bg-red-700 transition-colors cursor-pointer"
              >
                Resign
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

      <OfflineIndicator />
        </div>
      )}

      {showSplash && (
        <SplashScreen
          pieceStyle={pieceStyle}
          onRevealApp={handleSplashRevealApp}
          onComplete={handleSplashComplete}
        />
      )}
    </>
  );
}
