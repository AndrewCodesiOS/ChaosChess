import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Copy,
  Flag,
  Lock,
  Moon,
  MoveUpRight,
  RotateCcw,
  Share2,
  Shield,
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
  applyReinforce,
  applyShatterHex,
  flipFenTurn,
  generateBoardTraps,
  generateSeed,
} from './engine/traps';
import type {
  BoardThemeId,
  BoardTrap,
  CardVisibility,
  GameState,
  MatchConfig,
  MoveRecord,
  PieceStyleId,
  StasisLock,
  TileEffectId,
  TriggeredTileEvent,
  WardShield,
} from './types/chess';
import { decodeDuelFromHash, encodeDuelLink } from './utils/linkDuel';
import { soundEngine } from './utils/sound';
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
import { MultiplayerView } from './components/MultiplayerView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAControls';
import { TileArtwork } from './components/TileArtwork';
import { TilesConfigView } from './components/TilesConfigView';

type NavTab = 'play' | 'bots' | 'cards' | 'multiplayer';

interface Snapshot {
  fen: string;
  traps: BoardTrap[];
  stasisLock: StasisLock | null;
  wards: WardShield[];
  lastMove: { from: Square; to: Square } | null;
  moves: MoveRecord[];
  uciTokens: string[];
  events: TriggeredTileEvent[];
}

const PREFS_KEY = 'gambit_prefs_v2';
const LEGACY_PREFS_KEY = 'gambit_prefs_v1';

interface StoredPrefs {
  themeId: BoardThemeId;
  pieceStyle: PieceStyleId;
  darkMode: boolean;
  soundOn: boolean;
  showArrow: boolean;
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
    botId: 'club-1200',
  };
}

function makeInitialSnapshot(traps: BoardTrap[]): Snapshot {
  return {
    fen: new Chess().fen(),
    traps,
    stasisLock: null,
    wards: [],
    lastMove: null,
    moves: [],
    uciTokens: [],
    events: [],
  };
}

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  // Navigation & visual preferences
  const [activeTab, setActiveTab] = useState<NavTab>('play');
  const [darkMode, setDarkMode] = useState<boolean>(initialPrefs.darkMode);
  const [boardThemeId, setBoardThemeId] = useState<BoardThemeId>(initialPrefs.themeId);
  const [pieceStyle, setPieceStyle] = useState<PieceStyleId>(initialPrefs.pieceStyle);
  const [soundOn, setSoundOn] = useState<boolean>(initialPrefs.soundOn);
  const [showArrow, setShowArrow] = useState<boolean>(initialPrefs.showArrow);
  const [showAppearance, setShowAppearance] = useState<boolean>(false);

  // Match configuration
  const [config, setConfig] = useState<MatchConfig>(() => ({
    mode: 'bot',
    botId: initialPrefs.botId,
    playerColor: 'w',
    autoFlipLocal: true,
    cardsEnabled: false,
    cardVisibility: 'hidden',
    enabledCardIds: [...ALL_TILE_EFFECT_IDS],
    cardCount: 4,
    seed: generateSeed(),
  }));

  // Complete move timeline (index 0 = starting position, last index = live game state)
  const [timeline, setTimeline] = useState<Snapshot[]>(() => [makeInitialSnapshot([])]);
  const [viewPly, setViewPly] = useState<number>(0);

  const [gameState, setGameState] = useState<GameState>('PLAYING');
  const [orientation, setOrientation] = useState<Color>('w');
  const [resignedBy, setResignedBy] = useState<Color | null>(null);
  const [showGameOverModal, setShowGameOverModal] = useState<boolean>(false);
  const [botThinking, setBotThinking] = useState<boolean>(false);

  const [activeReveal, setActiveReveal] = useState<TriggeredTileEvent | null>(null);
  const [activeAnimation, setActiveAnimation] = useState<TriggeredTileEvent | null>(null);
  const [dealingState, setDealingState] = useState<{
    active: boolean;
    placedCount: number;
    activeIndex: number;
    isStamping: boolean;
  }>({
    active: false,
    placedCount: 0,
    activeIndex: -1,
    isStamping: false,
  });
  const dealTimersRef = useRef<number[]>([]);
  const [statusHint, setStatusHint] = useState<string | null>(null);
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
        botId: config.botId,
      };
      localStorage.setItem(PREFS_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota
    }
  }, [darkMode, boardThemeId, pieceStyle, soundOn, showArrow, config.botId]);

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

  // Keyboard arrow navigation (Chess.com style: Left/Right/Up/Down/Home/End)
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

  // Clear transient status hint
  useEffect(() => {
    if (!statusHint) return;
    const t = window.setTimeout(() => setStatusHint(null), 3200);
    return () => window.clearTimeout(t);
  }, [statusHint]);

  // Auto-dismiss triggered tile reveal toast after 4.4s
  useEffect(() => {
    if (!activeReveal) return;
    const t = window.setTimeout(() => setActiveReveal(null), 4400);
    return () => window.clearTimeout(t);
  }, [activeReveal]);

  // Auto-clear square animation overlay after animation finishes
  useEffect(() => {
    if (!activeAnimation) return;
    const t = window.setTimeout(() => setActiveAnimation(null), 1220);
    return () => window.clearTimeout(t);
  }, [activeAnimation]);

  const clearDealTimers = useCallback(() => {
    for (const id of dealTimersRef.current) {
      window.clearTimeout(id);
    }
    dealTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => clearDealTimers();
  }, [clearDealTimers]);

  const skipDealingIntro = useCallback(() => {
    clearDealTimers();
    setDealingState((prev) => ({
      active: false,
      placedCount: Math.max(prev.placedCount, timeline[0]?.traps.length ?? 0),
      activeIndex: timeline[0]?.traps.length ?? 0,
      isStamping: false,
    }));
  }, [clearDealTimers, timeline]);

  /**
   * Executes a move cleanly on an explicit snapshot, applying Aegis Ward
   * and King-immune Mystery Tile Effects deterministically.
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
        sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover';
        isGameOver: boolean;
      };
    } => {
      const board = new Chess(state.fen);
      const movingColor = board.turn();
      const targetPiece = board.get(to);
      const nextPly = state.moves.length + 1;

      const legalMoves = board.moves({ square: from, verbose: true });
      const matching = legalMoves.find(
        (m) => m.to === to && (!m.promotion || m.promotion === (promotion || 'q'))
      );
      if (!matching) {
        return { ok: false };
      }

      // Check Aegis Ward interception on capture
      const wardIndex = state.wards.findIndex(
        (w) => w.square === to && targetPiece && w.color === targetPiece.color
      );
      if (wardIndex !== -1) {
        const nextWards = state.wards.filter((_, idx) => idx !== wardIndex);
        const oppColor: Color = movingColor === 'w' ? 'b' : 'w';
        const nextFen = flipFenTurn(board.fen(), oppColor);
        const nextLock =
          state.stasisLock && nextPly >= state.stasisLock.expiresAfterPly
            ? null
            : state.stasisLock;

        const record: MoveRecord = {
          san: `${matching.piece === 'p' ? '' : matching.piece.toUpperCase()}×${to} (Ward)`,
          from,
          to,
          color: movingColor,
          piece: matching.piece,
          wardBroken: true,
        };
        const evt: TriggeredTileEvent = {
          id: `${nextPly}-ward`,
          cardId: 'aegis_ward',
          square: to,
          byColor: targetPiece ? targetPiece.color : oppColor,
          piece: targetPiece ? targetPiece.type : matching.piece,
          wardBroken: true,
          outcomeText: `Aegis Ward on ${to} absorbed the capture and shattered.`,
          ply: nextPly,
        };

        return {
          ok: true,
          next: {
            fen: nextFen,
            traps: state.traps,
            stasisLock: nextLock,
            wards: nextWards,
            moves: [...state.moves, record],
            uciTokens: [...state.uciTokens, `ward:${from}${to}`],
            events: [evt, ...state.events],
            lastMove: { from, to },
            triggeredEvent: evt,
            sound: 'tile',
            isGameOver: false,
          },
        };
      }

      const executed = board.move({
        from,
        to,
        promotion: matching.promotion ? promotion || 'q' : undefined,
      });
      if (!executed) return { ok: false };

      let nextWards = state.wards
        .filter((w) => w.square !== to)
        .map((w) => (w.square === from ? { ...w, square: to } : w));

      let nextLock =
        state.stasisLock && nextPly >= state.stasisLock.expiresAfterPly
          ? null
          : state.stasisLock;
      if (nextLock && nextLock.square === to) {
        nextLock = null;
      }

      let nextTraps = state.traps;
      let triggeredEvent: TriggeredTileEvent | null = null;
      let sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover' = executed.captured
        ? 'capture'
        : 'move';

      const pieceNames: Record<PieceSymbol, string> = {
        p: 'Pawn',
        n: 'Knight',
        b: 'Bishop',
        r: 'Rook',
        q: 'Queen',
        k: 'King',
      };

      // Kings are completely immune to Tile Effects (stepping with a King leaves the tile untouched)
      if (matchCfg.cardsEnabled && executed.piece !== 'k') {
        const trapIdx = state.traps.findIndex((t) => t.square === to && !t.triggered);
        if (trapIdx !== -1) {
          const trap = state.traps[trapIdx];
          nextTraps = state.traps.map((t, i) =>
            i === trapIdx ? { ...t, triggered: true, triggeredBy: movingColor } : t
          );

          const tileDef = TILE_EFFECTS[trap.cardId];
          let outcomeText = tileDef.summary;
          let secondarySquare: Square | undefined;
          let resultPiece: PieceSymbol | undefined;
          let fizzled = false;

          if (trap.cardId === 'false_floor') {
            const dropped = applyFalseFloor(board, to, movingColor, executed.piece);
            if (dropped) {
              nextWards = nextWards.filter((w) => w.square !== to);
              outcomeText = `False Floor collapsed! The ${pieceNames[executed.piece]} fell through the board and was lost.`;
            } else {
              fizzled = true;
              outcomeText = `False Floor crumbled, but the ${pieceNames[executed.piece]} clung to the ledge to shield its King.`;
            }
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
            outcomeText = `Aegis Ward shields the ${pieceNames[executed.piece]} against the next capture.`;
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
              outcomeText = `Shatter Hex knocked the Pawn back one rank!`;
            } else {
              fizzled = true;
              outcomeText = `The ${pieceNames[executed.piece]} resisted Shatter Hex.`;
            }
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
              outcomeText = `Ascension granted an Aegis Ward shield to the ${pieceNames[executed.piece]}!`;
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
            fizzled,
            outcomeText,
            ply: nextPly,
          };
          sound = 'tile';
        }
      }

      const isOver = board.isGameOver();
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
          moves: [...state.moves, record],
          uciTokens: [...state.uciTokens, token],
          events: triggeredEvent ? [triggeredEvent, ...state.events] : state.events,
          lastMove: { from, to },
          triggeredEvent,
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

      const initialTraps = nextCfg.cardsEnabled
        ? generateBoardTraps(nextCfg.seed, nextCfg.enabledCardIds, nextCfg.cardCount)
        : [];

      setConfig(nextCfg);
      setTimeline([makeInitialSnapshot(initialTraps)]);
      setViewPly(0);
      setActiveReveal(null);
      setActiveAnimation(null);
      setResignedBy(null);
      setShowGameOverModal(false);
      setBotThinking(false);
      setGameState('PLAYING');
      setOrientation(nextCfg.mode === 'local' ? 'w' : nextCfg.playerColor);
      setActiveTab('play');

      if (nextCfg.mode !== 'link' && window.location.hash.includes('duel=')) {
        window.history.replaceState(null, '', window.location.pathname);
      }

      // Run Game Master floating-hand tile-placement choreography before Tile Effects matches
      const prefersReducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

      if (nextCfg.cardsEnabled && initialTraps.length > 0 && !prefersReducedMotion) {
        const count = initialTraps.length;
        const stepMs = count <= 4 ? 320 : 250;

        setDealingState({
          active: true,
          placedCount: 0,
          activeIndex: -1,
          isStamping: false,
        });

        for (let i = 0; i < count; i++) {
          const moveAt = 70 + i * stepMs;
          const stampAt = moveAt + 135;
          const liftAt = stampAt + 100;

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
              setDealingState({
                active: true,
                placedCount: i + 1,
                activeIndex: i,
                isStamping: true,
              });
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

        const exitAt = 70 + count * stepMs + 70;
        const doneAt = exitAt + 240;

        dealTimersRef.current.push(
          window.setTimeout(() => {
            setDealingState({
              active: true,
              placedCount: count,
              activeIndex: count,
              isStamping: false,
            });
          }, exitAt)
        );

        dealTimersRef.current.push(
          window.setTimeout(() => {
            setDealingState({
              active: false,
              placedCount: count,
              activeIndex: count,
              isStamping: false,
            });
          }, doneAt)
        );
      } else {
        setDealingState({
          active: false,
          placedCount: initialTraps.length,
          activeIndex: initialTraps.length,
          isStamping: false,
        });
      }
    },
    [clearDealTimers]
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
      const res = applyMoveToState(currentLive, from, to, promotion, config);
      if (!res.ok || !res.next) return false;

      const nextSnapshot: Snapshot = {
        fen: res.next.fen,
        traps: res.next.traps,
        stasisLock: res.next.stasisLock,
        wards: res.next.wards,
        lastMove: res.next.lastMove,
        moves: res.next.moves,
        uciTokens: res.next.uciTokens,
        events: res.next.events,
      };

      const nextTimeline = [...timeline, nextSnapshot];
      setTimeline(nextTimeline);
      setViewPly(nextTimeline.length - 1);

      if (res.next.triggeredEvent) {
        setActiveReveal(res.next.triggeredEvent);
        setActiveAnimation(res.next.triggeredEvent);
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
          hostColor: config.playerColor,
        });
        window.history.replaceState(null, '', nextUrl);
      }

      return true;
    },
    [applyMoveToState, config, gameState, timeline]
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
      });
      startMatch(hostCfg);
      setStatusHint('Opponent connected live via encrypted P2P.');
    }
  }, [p2pStatus, startMatch]);

  // Bot turn runner (operates on liveSnap; waits politely until Game Master finishes placing tiles)
  useEffect(() => {
    if (gameState !== 'PLAYING' || config.mode !== 'bot' || dealingState.active) return;
    if (currentTurn === config.playerColor) return;

    let cancelled = false;
    setBotThinking(true);

    const lockedForBot =
      liveSnap.stasisLock && liveSnap.stasisLock.color === currentTurn
        ? liveSnap.stasisLock.square
        : null;

    computeBotMove({
      fen: liveSnap.fen,
      historySan: liveSnap.moves.map((m) => m.san),
      profile: activeBot,
      lockedSquare: lockedForBot,
    }).then((move) => {
      if (cancelled) return;
      setBotThinking(false);
      if (move) {
        commitMove(move.from, move.to, move.promotion);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [
    activeBot,
    commitMove,
    config.mode,
    config.playerColor,
    currentTurn,
    dealingState.active,
    gameState,
    liveSnap.fen,
    liveSnap.moves,
    liveSnap.stasisLock,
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
    setActiveReveal(null);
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

  const handleCopyPgn = async () => {
    const lines: string[] = [];
    for (let i = 0; i < liveSnap.moves.length; i += 2) {
      const moveNum = Math.floor(i / 2) + 1;
      const w = liveSnap.moves[i]?.san ?? '';
      const b = liveSnap.moves[i + 1]?.san;
      lines.push(b ? `${moveNum}. ${w} ${b}` : `${moveNum}. ${w}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join(' '));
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
      hostColor: config.playerColor,
    });

    if (navigator.share) {
      try {
        await navigator.share({
          title: 'Omen Chess — Your Turn',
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
  }, [currentTurn, liveChess, liveSnap.moves.length, resignedBy]);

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
        ? { name: 'You', sub: 'Direct P2P', shortSub: 'P2P' }
        : { name: 'Opponent', sub: 'Direct P2P', shortSub: 'P2P' };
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

    return (
      <div className="@container flex items-center justify-between gap-2 py-1 px-0.5 min-w-0">
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <div
            className={`w-6 h-6 @[360px]:w-7 @[360px]:h-7 rounded-md flex items-center justify-center border shrink-0 transition-colors ${
              isBotSide && activeBot.id === 'master-2100'
                ? 'bg-slate-900 border-slate-600'
                : side === 'w'
                  ? 'bg-white border-slate-300 text-slate-900'
                  : 'bg-[#151921] border-slate-700 text-slate-100'
            } ${isTurn ? 'ring-2 ring-[#0F766E] dark:ring-teal-400' : ''}`}
          >
            {isBotSide ? (
              <BotEmblem botId={activeBot.id} className="w-4 h-4 @[360px]:w-5 @[360px]:h-5" />
            ) : (
              <ChessPiece
                type="k"
                color={side}
                styleId={pieceStyle}
                className="w-4 h-4 @[360px]:w-5 @[360px]:h-5"
              />
            )}
          </div>
          <div className="min-w-0 flex items-center gap-1.5 @[360px]:gap-2 flex-nowrap overflow-hidden">
            <span className="text-xs @[360px]:text-sm font-semibold text-slate-900 dark:text-slate-100 truncate shrink-0">
              {info.name}
            </span>
            <span className="hidden @[360px]:inline text-xs text-slate-500 dark:text-slate-400 truncate">
              {info.sub}
            </span>
            <span className="inline @[360px]:hidden text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
              {info.shortSub}
            </span>
            {(captured.length > 0 || adv > 0) && (
              <div className="flex items-center gap-0.5 h-4 min-w-0 overflow-hidden">
                {captured.map((p, idx) => (
                  <span key={`${p}-${idx}`} className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 inline-block shrink-0">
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

        <div className="text-[11px] @[360px]:text-xs font-medium text-right shrink-0 whitespace-nowrap">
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
            Omen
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

          <div className="hidden sm:flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePlayAgain}
              className="px-3.5 py-1.5 rounded-lg bg-[#111418] dark:bg-slate-100 text-xs font-medium text-white dark:text-[#111418] hover:opacity-90 transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
            >
              New Match
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Router */}
      <main
        className={`flex-1 min-h-0 ${
          activeTab === 'play' ? 'overflow-hidden' : 'overflow-y-auto'
        }`}
      >
        {activeTab === 'bots' && (
          <BotsView
            selectedBotId={config.botId}
            cardsEnabled={config.cardsEnabled}
            onStartBotMatch={(botId, playerColor, withCards) => {
              startMatch({
                ...config,
                mode: 'bot',
                botId,
                playerColor,
                cardsEnabled: withCards,
                seed: generateSeed(),
              });
            }}
          />
        )}

        {activeTab === 'cards' && (
          <TilesConfigView
            enabledTileIds={config.enabledCardIds}
            tileVisibility={config.cardVisibility}
            tileCount={config.cardCount}
            pieceStyle={pieceStyle}
            onToggleTile={(id: TileEffectId) => {
              setConfig((prev) => {
                const exists = prev.enabledCardIds.includes(id);
                if (exists && prev.enabledCardIds.length === 1) return prev;
                const next = exists
                  ? prev.enabledCardIds.filter((c) => c !== id)
                  : [...prev.enabledCardIds, id];
                return { ...prev, enabledCardIds: next };
              });
            }}
            onSetTilePool={(ids: TileEffectId[]) => {
              if (ids.length === 0) return;
              setConfig((prev) => ({ ...prev, enabledCardIds: ids }));
            }}
            onChangeVisibility={(vis: CardVisibility) =>
              setConfig((prev) => ({ ...prev, cardVisibility: vis }))
            }
            onChangeCount={(cardCount: number) => setConfig((prev) => ({ ...prev, cardCount }))}
            onLaunchTileMatch={() =>
              startMatch({
                ...config,
                cardsEnabled: true,
                seed: generateSeed(),
              })
            }
          />
        )}

        {activeTab === 'multiplayer' && (
          <MultiplayerView
            cardsEnabled={config.cardsEnabled}
            p2pStatus={p2pStatus}
            onStartLocalMatch={(autoFlipLocal, withCards) => {
              startMatch({
                ...config,
                mode: 'local',
                autoFlipLocal,
                cardsEnabled: withCards,
                seed: generateSeed(),
              });
            }}
            onStartLinkDuel={(hostColor, withCards) => {
              startMatch({
                ...config,
                mode: 'link',
                playerColor: hostColor,
                cardsEnabled: withCards,
                seed: generateSeed(),
              });
            }}
            onCreateP2PHost={async (hostColor, withCards) => {
              const client = ensureP2PClient();
              setP2pMyColor(hostColor);
              pendingHostInitRef.current = {
                ...config,
                mode: 'p2p',
                playerColor: hostColor,
                cardsEnabled: withCards,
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

        {activeTab === 'play' && (
          <div className="h-full max-w-4xl mx-auto px-2 sm:px-6 py-1 sm:py-2 flex flex-col items-center justify-center">
            {/* Compact Portrait & Landscape-Safe Centered Column */}
            <div className="w-full max-w-[min(100%,calc(100dvh-140px))] xl:max-w-[680px] mx-auto flex flex-col">
              {/* 1. Top Opponent Strip */}
              {renderPlayerStrip(topColor)}

              {/* 2. Board Row using both sides: [EvalBar] + [ChessBoard] + [Right Utility Rail] */}
              <div className="relative flex items-stretch rounded-xl shadow-lg ring-1 ring-slate-900/10 dark:ring-white/10 bg-white dark:bg-[#151921]">
                {/* Left Side: Accurate Live Vertical Evaluation Bar */}
                <EvalBar evaluation={liveEval} orientation={orientation} />

                {/* Center: Square Chessboard */}
                <div className="flex-1 min-w-0">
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
                        ? viewedSnap.traps.slice(0, dealingState.placedCount)
                        : viewedSnap.traps
                    }
                    cardsEnabled={config.cardsEnabled}
                    cardVisibility={config.cardVisibility}
                    stasisLock={viewedSnap.stasisLock}
                    wards={viewedSnap.wards}
                    activeAnimation={isReviewingHistory ? null : activeAnimation}
                    dealingOverlay={
                      dealingState.active && !isReviewingHistory
                        ? {
                            tiles: viewedSnap.traps,
                            activeIndex: dealingState.activeIndex,
                            isStamping: dealingState.isStamping,
                            onSkip: skipDealingIntro,
                          }
                        : null
                    }
                    onAttemptMove={(from, to, promo) => commitMove(from, to, promo)}
                    onStatusHint={setStatusHint}
                  />
                </div>

                {/* Right Side: Slim Vertical Utility Rail (keeps vertical height compact on portrait screens) */}
                <div className="w-8 sm:w-9 shrink-0 flex flex-col items-center justify-between py-1.5 border-l border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] rounded-r-xl">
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

                {/* Non-blocking Triggered Tile Effect Reveal Toast (Minimalist Vector Emblem) */}
                {activeReveal && (
                  <div className="absolute left-7 right-10 top-2.5 sm:left-auto sm:right-11 sm:w-72 z-30 rounded-lg border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151921]/95 backdrop-blur-md overflow-hidden shadow-xl animate-subtle-pop">
                    <div className="flex items-center gap-2.5 p-2.5">
                      <div className="w-11 h-11 shrink-0 rounded-lg bg-slate-100 dark:bg-[#1E2430] border border-slate-200 dark:border-slate-700 flex items-center justify-center">
                        <TileArtwork id={activeReveal.cardId} className="w-9 h-9" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-1.5">
                          <h3 className="font-display text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {TILE_EFFECTS[activeReveal.cardId].name}
                          </h3>
                          <button
                            type="button"
                            onClick={() => setActiveReveal(null)}
                            className="p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                            aria-label="Dismiss tile reveal"
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                        <p className="mt-0.5 text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                          {activeReveal.outcomeText}
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Appearance Popover floating cleanly over bottom-right of board */}
                {showAppearance && (
                  <div className="absolute right-10 sm:right-11 top-2 z-30 w-56 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/95 dark:bg-[#151921]/95 backdrop-blur-md p-3.5 shadow-xl space-y-3 animate-subtle-pop">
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
                    <PWAInstallButton compact />
                  </div>
                )}
              </div>

              {/* 3. Bottom Player Strip ("You" + captured pieces) ABOVE Undo & controls */}
              {renderPlayerStrip(bottomColor)}

              {/* 4. Attached Compact Control Dock directly beneath "You" strip */}
              <div className="@container rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] px-2 @[360px]:px-3 py-1.5 space-y-1.5 overflow-hidden">
                {/* Row A: Chess.com Playback + Current Move */}
                <div className="flex items-center justify-between gap-2 min-w-0">
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => setViewPly(0)}
                      disabled={clampedViewPly === 0}
                      title="First move (Home)"
                      aria-label="Jump to start of game"
                      className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronsLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewPly((p) => Math.max(0, p - 1))}
                      disabled={clampedViewPly === 0}
                      title="Previous move (Left Arrow)"
                      aria-label="Previous move"
                      className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewPly((p) => Math.min(livePly, p + 1))}
                      disabled={clampedViewPly >= livePly}
                      title="Next move (Right Arrow)"
                      aria-label="Next move"
                      className="p-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-35 cursor-pointer"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewPly(livePly)}
                      disabled={clampedViewPly >= livePly}
                      title="Latest move (End)"
                      aria-label="Jump to latest move"
                      className={`p-1 rounded-md border disabled:opacity-35 cursor-pointer transition-colors ${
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

                {/* Row B: Undo · Flip · Resign · Locked/Unlocked Cards */}
                <div className="flex items-center justify-between gap-1 @[360px]:gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800 min-w-0">
                  <div className="flex items-center gap-1 @[360px]:gap-1.5 min-w-0">
                    <button
                      type="button"
                      onClick={handleUndo}
                      disabled={livePly === 0 || config.mode === 'p2p' || botThinking}
                      title="Undo move"
                      className="inline-flex items-center gap-1 px-1.5 @[360px]:px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] @[360px]:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Undo2 className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 shrink-0" />
                      <span className="hidden @[275px]:inline">Undo</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      title="Flip board"
                      className="inline-flex items-center gap-1 px-1.5 @[360px]:px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] @[360px]:text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <RotateCcw className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 shrink-0" />
                      <span className="hidden @[275px]:inline">Flip</span>
                    </button>

                    {gameState === 'GAME_OVER' ? (
                      <button
                        type="button"
                        onClick={handlePlayAgain}
                        className="inline-flex items-center gap-1 px-2 @[360px]:px-2.5 py-1 rounded-md bg-[#0F766E] text-[11px] @[360px]:text-xs font-medium text-white hover:bg-[#0D655E] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <span>Rematch</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={handleResign}
                        title="Resign match"
                        className="inline-flex items-center gap-1 px-1.5 @[360px]:px-2 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-[11px] @[360px]:text-xs font-medium text-slate-700 dark:text-slate-200 hover:text-red-600 dark:hover:text-red-400 hover:border-red-300 dark:hover:border-red-800 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Flag className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 shrink-0" />
                        <span className="hidden @[275px]:inline">Resign</span>
                      </button>
                    )}

                    {config.mode === 'link' && (
                      <button
                        type="button"
                        onClick={handleShareLinkDuel}
                        className="inline-flex items-center gap-1 px-1.5 @[360px]:px-2 py-1 rounded-md bg-[#0F766E] text-[11px] @[360px]:text-xs font-medium text-white hover:bg-[#0D655E] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {linkCopied ? (
                          <Check className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 shrink-0" />
                        ) : (
                          <Share2 className="w-3 h-3 @[360px]:w-3.5 @[360px]:h-3.5 shrink-0" />
                        )}
                        <span className="hidden @[340px]:inline">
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
                      startMatch({
                        ...config,
                        cardsEnabled: !config.cardsEnabled,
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
                    className={`inline-flex items-center gap-1 px-1.5 @[360px]:px-2 py-1 rounded-md border text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isCardsLocked ? 'opacity-65 cursor-not-allowed' : 'cursor-pointer'
                    } ${
                      config.cardsEnabled
                        ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {isCardsLocked ? (
                      <Lock className="w-3 h-3 shrink-0" />
                    ) : (
                      <Sparkles className="w-3 h-3 shrink-0" />
                    )}
                    <span className="hidden @[325px]:inline">
                      {config.cardsEnabled ? `Tiles (${remainingTrapsCount})` : 'Tiles: Off'}
                    </span>
                    <span className="inline @[325px]:hidden">
                      {config.cardsEnabled ? `Tiles (${remainingTrapsCount})` : 'Off'}
                    </span>
                  </button>
                </div>
              </div>

              {(statusHint || (config.cardsEnabled && viewedSnap.wards.length > 0)) && (
                <div className="mt-1 flex items-center justify-center gap-3 text-[11px] text-slate-500 dark:text-slate-400">
                  {config.cardsEnabled && viewedSnap.wards.length > 0 && (
                    <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300">
                      <Shield className="w-3 h-3" />
                      Ward: {viewedSnap.wards.map((w) => w.square).join(', ')}
                    </span>
                  )}
                  {statusHint && <span role="status">{statusHint}</span>}
                </div>
              )}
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
            <div className="mt-6 flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowGameOverModal(false)}
                className="flex-1 rounded-lg border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                Review Game
              </button>
              <button
                type="button"
                onClick={handlePlayAgain}
                className="flex-1 rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] cursor-pointer whitespace-nowrap"
              >
                Play Again
              </button>
            </div>
          </div>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
