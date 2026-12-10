import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { applyChaosMove, extractSnapshot, makeInitialSnapshot } from '../engine/matchRules';
import { ALL_TILE_EFFECT_IDS } from '../engine/traps';
import type { MatchConfig, SavedGameRecord } from '../types/chess';
import {
  HISTORY_KEY,
  HISTORY_SCHEMA_VERSION,
  loadGameHistory,
  migrateGameHistory,
  saveGameHistory,
} from '../utils/history';
import {
  STATS_KEY,
  STATS_SCHEMA_VERSION,
  applyMatchResultToStats,
  getDailyStreakStatus,
  loadPlayerStats,
  migratePlayerStats,
  recordDailyStreakCompletion,
} from '../utils/stats';
import {
  DEFAULT_PREFS,
  LEGACY_PREFS_KEY,
  PREFS_KEY,
  PREFS_SCHEMA_VERSION,
  SAVED_BOT_GAME_KEY,
  SAVED_BOT_GAME_SCHEMA_VERSION,
  loadPrefs,
  loadSavedBotMatch,
  migratePrefs,
  migrateSavedBotMatch,
  persistBotMatchState,
  type StorageLike,
} from '../utils/storage';

function createMemoryStorage(opts?: { maxBytes?: number }): StorageLike & {
  store: Map<string, string>;
} {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      if (opts?.maxBytes !== undefined && value.length > opts.maxBytes) {
        throw new Error('QuotaExceededError');
      }
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function makeBotConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    mode: 'bot',
    botId: 'club-1200',
    playerColor: 'w',
    autoFlipLocal: false,
    cardsEnabled: true,
    cardVisibility: 'hidden',
    enabledCardIds: [...ALL_TILE_EFFECT_IDS],
    cardCount: 6,
    midMatchDrops: false,
    timeControl: '5+0',
    seed: 'SAVE01',
    ...overrides,
  };
}

function makeTwoPlyTimeline(cfg: MatchConfig) {
  const s0 = makeInitialSnapshot([]);
  const s1 = extractSnapshot(applyChaosMove(s0, 'e2', 'e4', undefined, cfg).next!);
  const s2 = extractSnapshot(applyChaosMove(s1, 'e7', 'e5', undefined, cfg).next!);
  return [s0, s1, s2];
}

describe('Resilient saved games & explicit localStorage schema migrations', () => {
  describe('Preferences migrations (v1 -> v2 & incomplete/corrupt recovery)', () => {
    it('migrates legacy gambit_prefs_v1 to versioned v2, persists upgraded payload, and removes legacy key', () => {
      const storage = createMemoryStorage();
      storage.setItem(
        LEGACY_PREFS_KEY,
        JSON.stringify({
          themeId: 'obsidian',
          pieceStyle: 'staunton',
          soundOn: false,
          showArrow: true,
          botId: 'master-2000',
          darkMode: false, // v1 forced darkMode: true & boardSide: 'right' on upgrade
        })
      );

      const loaded = loadPrefs(storage);
      expect(loaded).toEqual({
        v: PREFS_SCHEMA_VERSION,
        themeId: 'obsidian',
        pieceStyle: 'staunton',
        darkMode: true,
        soundOn: false,
        showArrow: true,
        boardSide: 'right',
        botId: 'master-2000',
      });

      // Upgraded v2 persisted and legacy key cleaned up
      expect(storage.getItem(LEGACY_PREFS_KEY)).toBeNull();
      const persisted = JSON.parse(storage.getItem(PREFS_KEY)!);
      expect(persisted.v).toBe(PREFS_SCHEMA_VERSION);
    });

    it('upgrades unversioned v2 preferences while preserving light mode and left board side', () => {
      const storage = createMemoryStorage();
      storage.setItem(
        PREFS_KEY,
        JSON.stringify({
          themeId: 'sage',
          darkMode: false,
          boardSide: 'left',
          // missing pieceStyle, soundOn, showArrow, botId, v
        })
      );

      const loaded = loadPrefs(storage);
      expect(loaded).toEqual({
        v: PREFS_SCHEMA_VERSION,
        themeId: 'sage',
        pieceStyle: 'staunton',
        darkMode: false,
        soundOn: true,
        showArrow: true,
        boardSide: 'left',
        botId: 'club-1200',
      });
      expect(JSON.parse(storage.getItem(PREFS_KEY)!).v).toBe(PREFS_SCHEMA_VERSION);
    });

    it('recovers cleanly from invalid preference values and corrupted JSON while preserving explicit architectural choice', () => {
      const { prefs: archPrefs } = migratePrefs({
        v: PREFS_SCHEMA_VERSION,
        pieceStyle: 'architectural',
      });
      expect(archPrefs.pieceStyle).toBe('architectural');

      const { prefs } = migratePrefs({
        v: 2,
        themeId: 'deleted_theme',
        pieceStyle: '3d_marble',
        darkMode: 'yes',
        boardSide: 'top',
        botId: '',
      });
      expect(prefs).toEqual(DEFAULT_PREFS);

      const storage = createMemoryStorage();
      storage.setItem(PREFS_KEY, '{corrupt json');
      expect(loadPrefs(storage)).toEqual(DEFAULT_PREFS);
    });
  });

  describe('Player statistics migrations (v1/v2 -> v3 & daily streak progression)', () => {
    it('migrates older unversioned stats missing newer counters, daily streak fields, and boolean defeatedBots', () => {
      const storage = createMemoryStorage();
      storage.setItem(
        STATS_KEY,
        JSON.stringify({
          gamesPlayed: 5,
          wins: 3,
          losses: 2,
          draws: 0,
          currentStreak: 2,
          bestStreak: 1, // inconsistent older value < currentStreak
          defeatedBots: {
            'initiate-400': true, // legacy boolean format
            'club-1200': { classic: false, chaos: true },
            'broken-bot': 'invalid',
          },
        })
      );

      const stats = loadPlayerStats(storage);
      expect(stats.gamesPlayed).toBe(5);
      expect(stats.wins).toBe(3);
      expect(stats.bestStreak).toBe(2); // repaired invariant: bestStreak >= currentStreak
      expect(stats.dailyStreak).toBe(0);
      expect(stats.bestDailyStreak).toBe(0);
      expect(stats.lastCompletedDay).toBeNull();
      expect(stats.classicWins).toBe(0);
      expect(stats.chaosWins).toBe(0);
      expect(stats.totalMovesPlayed).toBe(0);
      expect(stats.piecesCaptured).toBe(0);
      expect(stats.defeatedBots).toEqual({
        'initiate-400': { classic: true, chaos: false },
        'club-1200': { classic: false, chaos: true },
      });

      const persisted = JSON.parse(storage.getItem(STATS_KEY)!);
      expect(persisted.v).toBe(STATS_SCHEMA_VERSION);
    });

    it('clamps negative, NaN, Infinity counters and repairs invalid daily streak payloads', () => {
      const { stats } = migratePlayerStats({
        v: 2,
        gamesPlayed: -4,
        wins: 2.9,
        losses: Number.NaN,
        draws: '1',
        currentStreak: -10,
        bestStreak: Infinity,
        dailyStreak: 4,
        bestDailyStreak: 2,
        lastCompletedDay: '2026-02-30', // impossible calendar date
        tilesTriggered: 'abc',
      });

      expect(stats.wins).toBe(2);
      expect(stats.draws).toBe(1);
      expect(stats.losses).toBe(0);
      expect(stats.gamesPlayed).toBe(3); // repaired >= wins + losses + draws
      expect(stats.currentStreak).toBe(0);
      expect(stats.bestStreak).toBe(0);
      expect(stats.dailyStreak).toBe(0); // cleared because lastCompletedDay was invalid
      expect(stats.lastCompletedDay).toBeNull();
      expect(stats.bestDailyStreak).toBe(2);
      expect(stats.tilesTriggered).toBe(0);

      const repairedValid = migratePlayerStats({
        v: 3,
        dailyStreak: 5,
        bestDailyStreak: 3, // inconsistent < dailyStreak
        lastCompletedDay: '2026-05-14',
      }).stats;
      expect(repairedValid.dailyStreak).toBe(5);
      expect(repairedValid.bestDailyStreak).toBe(5);
      expect(repairedValid.lastCompletedDay).toBe('2026-05-14');

      const storage = createMemoryStorage();
      storage.setItem(STATS_KEY, 'not-json');
      expect(loadPlayerStats(storage).gamesPlayed).toBe(0);
    });

    it('activates daily streak only on completed games, extends across days/years, and expires cleanly', () => {
      const storage = createMemoryStorage();
      const day1 = new Date(2026, 11, 30, 14, 0, 0); // Dec 30, 2026
      const day1Later = new Date(2026, 11, 30, 22, 30, 0);
      const day2 = new Date(2026, 11, 31, 9, 15, 0); // Dec 31, 2026
      const day3 = new Date(2027, 0, 1, 8, 0, 0); // Jan 1, 2027 (year rollover)
      const day5 = new Date(2027, 0, 3, 10, 0, 0); // Missed Jan 2

      let stats = loadPlayerStats(storage);

      // Resigning early does NOT activate the daily streak
      stats = applyMatchResultToStats(
        stats,
        {
          outcome: 'loss',
          botId: 'club-1200',
          isChaos: false,
          playedToCompletion: false,
          now: day1,
        },
        storage
      );
      expect(stats.dailyStreak).toBe(0);
      expect(stats.lastCompletedDay).toBeNull();
      expect(getDailyStreakStatus(stats, day1).activeStreak).toBe(0);

      // Completing a game activates the daily streak at 1
      stats = applyMatchResultToStats(
        stats,
        {
          outcome: 'loss', // even a full-game loss counts when played to completion
          botId: 'club-1200',
          isChaos: true,
          playedToCompletion: true,
          now: day1,
        },
        storage
      );
      expect(stats.dailyStreak).toBe(1);
      expect(stats.bestDailyStreak).toBe(1);
      expect(stats.lastCompletedDay).toBe('2026-12-30');
      expect(getDailyStreakStatus(stats, day1)).toMatchObject({
        activeStreak: 1,
        completedToday: true,
        atRisk: false,
      });

      // Completing a second game the same day maintains streak without double-counting
      stats = recordDailyStreakCompletion(stats, day1Later, storage);
      expect(stats.dailyStreak).toBe(1);
      expect(stats.bestDailyStreak).toBe(1);

      // Next morning before playing: streak is still 1 and marked atRisk
      expect(getDailyStreakStatus(stats, day2)).toMatchObject({
        activeStreak: 1,
        completedToday: false,
        atRisk: true,
      });

      // Completing a game on Dec 31 extends to 2, and Jan 1 extends to 3 across year boundary
      stats = recordDailyStreakCompletion(stats, day2, storage);
      expect(stats.dailyStreak).toBe(2);
      stats = recordDailyStreakCompletion(stats, day3, storage);
      expect(stats.dailyStreak).toBe(3);
      expect(stats.bestDailyStreak).toBe(3);
      expect(stats.lastCompletedDay).toBe('2027-01-01');

      // Backward clock skew preserves existing streak safely
      stats = recordDailyStreakCompletion(stats, day2, storage);
      expect(stats.dailyStreak).toBe(3);
      expect(stats.lastCompletedDay).toBe('2027-01-01');

      // Missing Jan 2 expires activeStreak to 0 on Jan 3 while preserving bestStreak
      expect(getDailyStreakStatus(stats, day5)).toMatchObject({
        activeStreak: 0,
        bestStreak: 3,
        completedToday: false,
        atRisk: false,
      });

      // Completing a new game on Jan 3 restarts streak at 1 while retaining bestDailyStreak = 3
      stats = recordDailyStreakCompletion(stats, day5, storage);
      expect(stats.dailyStreak).toBe(1);
      expect(stats.bestDailyStreak).toBe(3);
      expect(stats.lastCompletedDay).toBe('2027-01-03');
    });
  });

  describe('In-progress Saved Bot Match migrations & corruption guards', () => {
    it('migrates an incomplete v1 saved bot match to v2, filtering unknown tiles and repairing clocks', () => {
      const storage = createMemoryStorage();
      const cfg = makeBotConfig({ timeControl: '5+0' });
      const [s0, s1] = makeTwoPlyTimeline(cfg);

      // Older v1 payload missing poisonedPieces/uciTokens/events, with unknown tile ID & negative clock
      storage.setItem(
        SAVED_BOT_GAME_KEY,
        JSON.stringify({
          v: 1,
          config: {
            mode: 'bot',
            botId: 'tactician-1600',
            playerColor: 'w',
            cardsEnabled: true,
            enabledCardIds: ['aegis_ward', 'removed_beta_tile'],
            cardCount: 99,
            timeControl: '5+0',
          },
          timeline: [
            { fen: s0.fen },
            {
              fen: s1.fen,
              traps: [
                { square: 'e4', cardId: 'aegis_ward', triggered: true },
                { square: 'z9', cardId: 'aegis_ward', triggered: false },
                { square: 'd4', cardId: 'removed_beta_tile', triggered: false },
              ],
              wards: [{ square: 'e4', color: 'w' }, { square: 'invalid', color: 'w' }],
            },
          ],
          clocks: { w: -500, b: 120000 },
        })
      );

      const restored = loadSavedBotMatch({ storage, hash: '' });
      expect(restored).not.toBeNull();
      expect(restored!.v).toBe(SAVED_BOT_GAME_SCHEMA_VERSION);
      expect(restored!.config.botId).toBe('tactician-1600');
      expect(restored!.config.enabledCardIds).toEqual(['aegis_ward']);
      expect(restored!.config.cardCount).toBe(16); // clamped to 2..16
      expect(restored!.clocks).toEqual({ w: 5 * 60 * 1000, b: 5 * 60 * 1000 }); // negative clock reset safely
      expect(restored!.timeline[1].traps).toEqual([
        { square: 'e4', cardId: 'aegis_ward', triggered: true, triggeredBy: undefined },
      ]);
      expect(restored!.timeline[1].wards).toEqual([{ square: 'e4', color: 'w' }]);
      expect(restored!.timeline[1].poisonedPieces).toEqual([]);

      // Upgraded to v2 in storage
      expect(JSON.parse(storage.getItem(SAVED_BOT_GAME_KEY)!).v).toBe(SAVED_BOT_GAME_SCHEMA_VERSION);
    });

    it('rejects and clears saves with corrupt FENs or already-finished games (including Chaos checkmate)', () => {
      const storage = createMemoryStorage();
      const cfg = makeBotConfig();

      // Corrupt FEN
      storage.setItem(
        SAVED_BOT_GAME_KEY,
        JSON.stringify({
          v: 2,
          config: cfg,
          timeline: [{ fen: new Chess().fen() }, { fen: 'totally-broken-fen-string' }],
        })
      );
      expect(loadSavedBotMatch({ storage, hash: '' })).toBeNull();
      expect(storage.getItem(SAVED_BOT_GAME_KEY)).toBeNull();

      // Already-finished classic checkmate (Fool's Mate)
      const mateFen = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
      storage.setItem(
        SAVED_BOT_GAME_KEY,
        JSON.stringify({
          v: 2,
          config: cfg,
          timeline: [{ fen: new Chess().fen() }, { fen: mateFen }],
        })
      );
      expect(loadSavedBotMatch({ storage, hash: '' })).toBeNull();
      expect(storage.getItem(SAVED_BOT_GAME_KEY)).toBeNull();

      // Already-finished Chaos Extra-Life-sealed checkmate
      const chaosMateSnap = {
        fen: '5K1k/7Q/8/8/8/8/8/8 b - - 0 1',
        wards: [{ square: 'h7', color: 'w' }],
      };
      expect(
        migrateSavedBotMatch({
          v: 2,
          config: cfg,
          timeline: [{ fen: new Chess().fen() }, chaosMateSnap],
        }).match
      ).toBeNull();
    });

    it('preserves saved bot match when reviewing archived history and skips loading on incoming duel hash', () => {
      const storage = createMemoryStorage();
      const cfg = makeBotConfig();
      const timeline = makeTwoPlyTimeline(cfg);

      persistBotMatchState(
        {
          config: cfg,
          timeline,
          clocks: { w: 280000, b: 295000 },
          orientation: 'w',
          gameState: 'PLAYING',
          isArchivedReview: false,
        },
        storage
      );
      expect(storage.getItem(SAVED_BOT_GAME_KEY)).not.toBeNull();

      // Opening an archived game review must NOT overwrite or clear the live saved bot game
      persistBotMatchState(
        {
          config: cfg,
          timeline: [timeline[0]],
          clocks: null,
          orientation: 'w',
          gameState: 'GAME_OVER',
          isArchivedReview: true,
        },
        storage
      );
      expect(loadSavedBotMatch({ storage, hash: '' })?.clocks).toEqual({ w: 280000, b: 295000 });

      // Incoming valid duel link hash takes precedence over restoring saved bot game
      const validHash =
        '#duel=' +
        btoa(
          JSON.stringify({
            v: 1,
            moves: ['e2e4'],
            seed: 'ABC',
            cards: false,
            vis: 'hidden',
            deck: [],
            count: 4,
            hostColor: 'w',
          })
        );
      expect(loadSavedBotMatch({ storage, hash: validHash })).toBeNull();
    });
  });

  describe('Game History migrations, partial-corruption salvage & QuotaExceeded pruning', () => {
    it('migrates v1 raw array history to v2 envelope and salvages valid entries around corrupted ones', () => {
      const storage = createMemoryStorage();
      const cfg = makeBotConfig();
      const timeline = makeTwoPlyTimeline(cfg);

      const v1Array = [
        // Valid older record missing pgn, moveCount, tilesTriggered, and full config
        {
          id: 'game-valid-1',
          mode: 'bot',
          opponentName: 'Club Player',
          outcome: 'win',
          config: { botId: 'club-1200' },
          timeline,
        },
        // Corrupted record with invalid FEN — must be dropped without breaking valid records!
        {
          id: 'game-corrupt',
          mode: 'bot',
          opponentName: 'Broken',
          outcome: 'loss',
          config: cfg,
          timeline: [{ fen: 'bad-fen' }],
        },
        // Duplicate ID — deduplicated cleanly
        {
          id: 'game-valid-1',
          mode: 'bot',
          opponentName: 'Duplicate',
          outcome: 'win',
          config: cfg,
          timeline,
        },
        // Second valid record
        {
          id: 'game-valid-2',
          mode: 'local',
          opponentName: 'Pass & Play',
          outcome: 'draw',
          config: { mode: 'local' },
          timeline,
        },
      ];

      storage.setItem(HISTORY_KEY, JSON.stringify(v1Array));

      const migratedPreview = migrateGameHistory(v1Array);
      expect(migratedPreview.migrated).toBe(true);
      expect(migratedPreview.droppedCount).toBe(2);

      const loaded = loadGameHistory(storage);
      expect(loaded).toHaveLength(2);
      expect(loaded.map((r) => r.id)).toEqual(['game-valid-1', 'game-valid-2']);
      // Missing PGN & moveCount automatically rebuilt from timeline
      expect(loaded[0].pgn).toBe('1. e4 e5');
      expect(loaded[0].moveCount).toBe(2);

      // Re-persisted in v2 envelope format
      const persisted = JSON.parse(storage.getItem(HISTORY_KEY)!);
      expect(persisted.v).toBe(HISTORY_SCHEMA_VERSION);
      expect(persisted.records).toHaveLength(2);
    });

    it('prunes oldest history records automatically when localStorage hits QuotaExceededError', () => {
      const cfg = makeBotConfig();
      const timeline = makeTwoPlyTimeline(cfg);

      const makeRec = (id: string): SavedGameRecord => ({
        id,
        playedAt: Date.now(),
        mode: 'bot',
        botId: 'club-1200',
        opponentName: 'Club Player',
        playerColor: 'w',
        outcome: 'win',
        resultLabel: 'Checkmate — White wins',
        moveCount: 2,
        tilesTriggered: 0,
        cardsEnabled: false,
        cardCount: 0,
        cardVisibility: 'hidden',
        timeControl: 'untimed',
        pgn: '1. e4 e5',
        config: cfg,
        timeline,
      });

      const threeRecords = [makeRec('newest'), makeRec('middle'), makeRec('oldest')];
      const oneRecordSize = JSON.stringify({
        v: HISTORY_SCHEMA_VERSION,
        records: [threeRecords[0]],
      }).length;

      // Quota allows 1 record (+ small buffer) but not 2 or 3
      const tightStorage = createMemoryStorage({ maxBytes: oneRecordSize + 50 });
      const saved = saveGameHistory(threeRecords, tightStorage);

      expect(saved).toHaveLength(1);
      expect(saved[0].id).toBe('newest');
      expect(loadGameHistory(tightStorage).map((r) => r.id)).toEqual(['newest']);
    });
  });
});
