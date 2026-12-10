import { describe, expect, it } from 'vitest';
import { Chess, type Square } from 'chess.js';
import {
  applyBossMatchConfig,
  BOSS_PROFILES,
  computeBossAiMoveBias,
  createInitialBossState,
} from '../engine/bosses';
import { getBotById } from '../engine/chessEngine';
import {
  applyChaosMove,
  extractSnapshot,
  makeInitialSnapshot,
  undoTimeline,
} from '../engine/matchRules';
import { ALL_TILE_EFFECT_IDS } from '../engine/traps';
import type { ChaosLegalMove, MatchConfig, Snapshot } from '../types/chess';
import {
  loadSavedBotMatch,
  persistBotMatchState,
  type StorageLike,
} from '../utils/storage';

function createMemoryStorage(): StorageLike {
  const store = new Map<string, string>();
  return {
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, value);
    },
    removeItem(key: string) {
      store.delete(key);
    },
  };
}

function makeBossConfig(
  botId: MatchConfig['botId'],
  overrides: Partial<MatchConfig> = {}
): MatchConfig {
  return {
    mode: 'bot',
    botId,
    playerColor: 'w',
    autoFlipLocal: false,
    cardsEnabled: false,
    cardVisibility: 'hidden',
    enabledCardIds: [...ALL_TILE_EFFECT_IDS],
    cardCount: 4,
    midMatchDrops: false,
    timeControl: 'untimed',
    seed: 'boss-test-seed',
    ...overrides,
  };
}

function playMoves(
  initial: Snapshot,
  cfg: MatchConfig,
  moves: Array<[Square, Square]>
): { timeline: Snapshot[]; lastEventCount: number } {
  const timeline: Snapshot[] = [initial];
  let curr = initial;
  for (const [from, to] of moves) {
    const res = applyChaosMove(curr, from, to, undefined, cfg);
    expect(res.ok, `Move ${from}->${to} failed`).toBe(true);
    curr = extractSnapshot(res.next!);
    timeline.push(curr);
  }
  return { timeline, lastEventCount: curr.bossEvents?.length ?? 0 };
}

describe('Boss Encounters — Registry & Initial State', () => {
  it('registers all 4 bosses in getBotById and initializes BossMatchState only for bosses', () => {
    expect(BOSS_PROFILES).toHaveLength(4);
    for (const boss of BOSS_PROFILES) {
      const resolved = getBotById(boss.id);
      expect(resolved.id).toBe(boss.id);
      expect(resolved.isBoss).toBe(true);
      expect(resolved.boss).toBeDefined();

      const state = createInitialBossState(boss.id, 'w');
      expect(state).not.toBeNull();
      expect(state?.bossColor).toBe('b');
      expect(state?.signatureChargesLeft).toBe(boss.boss!.signatureMaxCharges);
      expect(state?.bossTurnsTaken).toBe(0);
    }

    expect(createInitialBossState('club-1400', 'w')).toBeNull();
    expect(createInitialBossState('boss-overseer', 'b')?.bossColor).toBe('w');
  });

  it('enforces Chaos-only hidden tile presets automatically for all 4 bosses without affecting standard bots', () => {
    for (const boss of BOSS_PROFILES) {
      const preset = boss.boss!.tilePreset;
      expect(preset.cardCount).toBeGreaterThanOrEqual(6);
      expect(preset.enabledCardIds.length).toBeGreaterThanOrEqual(6);
      for (const id of preset.enabledCardIds) {
        expect(ALL_TILE_EFFECT_IDS).toContain(id);
      }

      const rawCfg = makeBossConfig(boss.id, {
        cardsEnabled: false,
        cardVisibility: 'revealed',
        cardCount: 4,
        enabledCardIds: ['reinforce'],
        midMatchDrops: !preset.midMatchDrops,
      });

      const applied = applyBossMatchConfig(rawCfg);
      expect(applied.cardsEnabled).toBe(true);
      expect(applied.cardVisibility).toBe('hidden');
      expect(applied.cardCount).toBe(preset.cardCount);
      expect(applied.midMatchDrops).toBe(preset.midMatchDrops);
      expect(applied.enabledCardIds).toEqual(preset.enabledCardIds);
    }

    // Standard ladder bots keep user-chosen Classic or Revealed Chaos settings untouched
    const standardCfg = makeBossConfig('club-1400', {
      cardsEnabled: false,
      cardVisibility: 'revealed',
      cardCount: 4,
      enabledCardIds: ['reinforce'],
      midMatchDrops: false,
    });
    expect(applyBossMatchConfig(standardCfg)).toEqual(standardCfg);

    // Non-bot modes (e.g. local pass-and-play) are unaffected even if botId happened to hold a Boss ID
    const localCfg: MatchConfig = {
      ...makeBossConfig('boss-overseer', { cardsEnabled: false, cardVisibility: 'revealed' }),
      mode: 'local',
    };
    expect(applyBossMatchConfig(localCfg)).toEqual(localCfg);
  });
});

describe('Boss 1: The Illusionist (Smoke & Mirrors + Mirror Switch)', () => {
  it('veils its moved piece in Shadow Cloak on its 4th turn via Smoke & Mirrors', () => {
    const cfg = makeBossConfig('boss-illusionist');
    const start = makeInitialSnapshot([], undefined, createInitialBossState('boss-illusionist', 'w'));

    // 4 full moves (8 plies) -> 4th Black (Boss) turn triggers Smoke & Mirrors
    const { timeline } = playMoves(start, cfg, [
      ['e2', 'e4'],
      ['e7', 'e5'], // boss turn 1
      ['g1', 'f3'],
      ['b8', 'c6'], // boss turn 2
      ['f1', 'c4'],
      ['g8', 'f6'], // boss turn 3
      ['d2', 'd3'],
      ['f8', 'c5'], // boss turn 4 -> Smoke & Mirrors!
    ]);

    const latest = timeline[timeline.length - 1];
    expect(latest.bossState?.bossTurnsTaken).toBe(4);
    expect(latest.shadowCloak).not.toBeNull();
    expect(latest.shadowCloak?.square).toBe('c5');
    expect(latest.shadowCloak?.color).toBe('b');
    expect(latest.bossEvents?.[0]?.abilityName).toBe('Smoke & Mirrors');
    expect(latest.bossEvents?.[0]?.kind).toBe('passive');
    expect(latest.moves[latest.moves.length - 1].bossTriggered).toBe('passive');
  });

  it('activates Mirror Switch when player captures a Boss minor/major piece, swapping and cloaking a decoy', () => {
    const cfg = makeBossConfig('boss-illusionist');
    // White Queen on d1 can capture Black Knight on d4; Black has Queen on d8 and pawns on a7/b7/c7
    const fen = 'r2q1rk1/ppp2ppp/8/8/3n4/8/PPP2PPP/R2Q1RK1 w - - 0 1';
    const start = makeInitialSnapshot([], fen, createInitialBossState('boss-illusionist', 'w'));

    const res = applyChaosMove(start, 'd1', 'd4', undefined, cfg);
    expect(res.ok).toBe(true);
    const next = res.next!;

    expect(next.bossEvent?.abilityName).toBe('Mirror Switch');
    expect(next.bossEvent?.kind).toBe('signature');
    expect(next.bossState?.signatureChargesLeft).toBe(1);
    expect(next.shadowCloak).not.toBeNull();
    expect(next.shadowCloak?.color).toBe('b');

    // Verify Black's Queen moved from d8 onto the swapped decoy square
    const afterBoard = new Chess(next.fen);
    expect(afterBoard.get('d8')?.type).not.toBe('q');
    expect(afterBoard.get(next.shadowCloak!.square)?.type).toBe('q');
  });
});

describe('Boss 2: The Storywalker (Living Chronicle + Plot Twist)', () => {
  it('inscribes 2 Fate Tiles at ply 12 even in Classic mode and lets pieces trigger them', () => {
    const cfg = makeBossConfig('boss-storywalker', { cardsEnabled: false });
    const start = makeInitialSnapshot([], undefined, createInitialBossState('boss-storywalker', 'w'));

    const { timeline } = playMoves(start, cfg, [
      ['e2', 'e4'],
      ['e7', 'e5'],
      ['g1', 'f3'],
      ['b8', 'c6'],
      ['f1', 'c4'],
      ['g8', 'f6'],
      ['d2', 'd3'],
      ['f8', 'c5'],
      ['c2', 'c3'],
      ['d7', 'd6'],
      ['b1', 'd2'],
      ['a7', 'a6'], // ply 12 -> Living Chronicle!
    ]);

    const ply12 = timeline[timeline.length - 1];
    expect(ply12.traps).toHaveLength(2);
    expect(ply12.bossEvents?.[0]?.abilityName).toBe('Living Chronicle');
    expect(ply12.bossEvents?.[0]?.kind).toBe('passive');

    // Verify stepping onto a spawned Fate Tile actually triggers it despite cardsEnabled === false
    const testFen = '4k3/8/8/8/8/8/8/4K2R w - - 0 1';
    const customTrap = { ...ply12.traps[0], square: 'h5' as Square, cardId: 'reinforce' as const };
    const trapSnap = makeInitialSnapshot(
      [customTrap],
      testFen,
      createInitialBossState('boss-storywalker', 'w')
    );
    const stepRes = applyChaosMove(trapSnap, 'h1', 'h5', undefined, cfg);
    expect(stepRes.ok).toBe(true);
    expect(stepRes.next?.triggeredEvent?.cardId).toBe('reinforce');
  });

  it('triggers Plot Twist once when its Queen falls, resurrecting the Queen with Extra Life', () => {
    const cfg = makeBossConfig('boss-storywalker');
    const fen = '4k3/p6p/8/3q4/8/8/P6P/3R2K1 w - - 0 1';
    const start = makeInitialSnapshot([], fen, createInitialBossState('boss-storywalker', 'w'));

    const res = applyChaosMove(start, 'd1', 'd5', undefined, cfg);
    expect(res.ok).toBe(true);
    const next = res.next!;

    expect(next.bossEvent?.abilityName).toBe('Plot Twist');
    expect(next.bossEvent?.kind).toBe('signature');
    expect(next.bossState?.signatureChargesLeft).toBe(0);

    const restoredSq = next.bossEvent!.square!;
    const afterBoard = new Chess(next.fen);
    expect(afterBoard.get(restoredSq)).toEqual({ type: 'q', color: 'b' });
    expect(next.wards.some((w) => w.square === restoredSq && w.color === 'b')).toBe(true);
  });
});

describe('Boss 3: The Shapeshifter (Chameleon Step + Apex Morph)', () => {
  it('morphs a non-King piece capturing a stronger piece via Chameleon Step, and never demotes', () => {
    const cfg = makeBossConfig('boss-shapeshifter');
    // Black pawn on d5 captures White Rook on e4 -> morphs into Black Rook on e4
    const fenUp = '4k3/8/8/3p4/4R3/8/8/4K3 b - - 0 1';
    const startUp = makeInitialSnapshot([], fenUp, createInitialBossState('boss-shapeshifter', 'w'));
    const upRes = applyChaosMove(startUp, 'd5', 'e4', undefined, cfg);
    expect(upRes.ok).toBe(true);
    expect(upRes.next?.bossEvent?.abilityName).toBe('Chameleon Step');
    expect(new Chess(upRes.next!.fen).get('e4')).toEqual({ type: 'r', color: 'b' });

    // Black Queen on d5 captures White Pawn on e4 -> stays a Queen (no demotion, no Chameleon Step)
    const fenDown = '4k3/8/8/3q4/4P3/8/8/4K3 b - - 0 1';
    const startDown = makeInitialSnapshot(
      [],
      fenDown,
      createInitialBossState('boss-shapeshifter', 'w')
    );
    const downRes = applyChaosMove(startDown, 'd5', 'e4', undefined, cfg);
    expect(downRes.ok).toBe(true);
    expect(downRes.next?.bossEvent).toBeNull();
    expect(new Chess(downRes.next!.fen).get('e4')).toEqual({ type: 'q', color: 'b' });
  });

  it('activates Apex Morph after escaping check, evolving a Boss piece up one tier', () => {
    const cfg = makeBossConfig('boss-shapeshifter');
    const checkFen = 'r3k3/8/8/8/8/8/3R4/4K3 w - - 0 1';
    const checkStart = makeInitialSnapshot(
      [],
      checkFen,
      createInitialBossState('boss-shapeshifter', 'w')
    );
    const res1 = applyChaosMove(checkStart, 'd2', 'e2', undefined, cfg);
    expect(res1.ok).toBe(true);
    const afterCheck = extractSnapshot(res1.next!);
    expect(afterCheck.bossState?.wasInCheckBeforeTurn).toBe(true);

    // Black escapes check with Kf8 -> Apex Morph evolves a8 Rook into Queen!
    const res2 = applyChaosMove(afterCheck, 'e8', 'f8', undefined, cfg);
    expect(res2.ok).toBe(true);
    expect(res2.next?.bossEvent?.abilityName).toBe('Apex Morph');
    expect(res2.next?.bossEvent?.kind).toBe('signature');
    expect(res2.next?.bossState?.signatureChargesLeft).toBe(1);
    expect(new Chess(res2.next!.fen).get('a8')).toEqual({ type: 'q', color: 'b' });
  });
});

describe('Boss 4: The Overseer (Iron Jurisdiction + Lockdown Decree)', () => {
  it('projects a Line Barrier on Boss turn 2 via Iron Jurisdiction', () => {
    const cfg = makeBossConfig('boss-overseer');
    const start = makeInitialSnapshot([], undefined, createInitialBossState('boss-overseer', 'w'));

    const { timeline } = playMoves(start, cfg, [
      ['e2', 'e4'],
      ['e7', 'e5'], // boss turn 1
      ['g1', 'f3'],
      ['b8', 'c6'], // boss turn 2 -> Iron Jurisdiction!
    ]);

    const latest = timeline[timeline.length - 1];
    expect(latest.bossState?.bossTurnsTaken).toBe(2);
    expect(latest.lineBarrier).not.toBeNull();
    expect(latest.lineBarrier?.blockedColor).toBe('w');
    expect(latest.bossEvents?.[0]?.abilityName).toBe('Iron Jurisdiction');
    expect(latest.bossEvents?.[0]?.kind).toBe('passive');
  });

  it('triggers Lockdown Decree when player invades back 3 ranks, freezing invader and shielding defender', () => {
    const cfg = makeBossConfig('boss-overseer');
    // White Knight on e5 jumps to f7 (rank 7 = Overseer's back 3 ranks)
    const fen = 'r2q1rk1/ppp3pp/8/4N3/8/8/PPP2PPP/R2Q1RK1 w - - 0 1';
    const start = makeInitialSnapshot([], fen, createInitialBossState('boss-overseer', 'w'));

    const res = applyChaosMove(start, 'e5', 'f7', undefined, cfg);
    expect(res.ok).toBe(true);
    const next = res.next!;

    expect(next.bossEvent?.abilityName).toBe('Lockdown Decree');
    expect(next.bossEvent?.kind).toBe('signature');
    expect(next.bossState?.signatureChargesLeft).toBe(1);
    expect(next.stasisLock?.square).toBe('f7');
    expect(next.stasisLock?.color).toBe('w');
    expect(next.wards.some((w) => w.color === 'b')).toBe(true);
  });
});

describe('Unique Boss AI Strategies', () => {
  const board = new Chess();

  it('gives each Boss distinct, recognizable move biases', () => {
    // 1. Illusionist: Knight jump + mystery square > Queen trade
    const knightMove: ChaosLegalMove = { from: 'b8', to: 'c6', piece: 'n' };
    const queenTrade: ChaosLegalMove = {
      from: 'd8',
      to: 'd1',
      piece: 'q',
      captured: 'q',
    };
    const illKnight = computeBossAiMoveBias({
      bossId: 'boss-illusionist',
      move: knightMove,
      boardBefore: board,
      boardAfter: null,
      movingColor: 'b',
      plyCount: 10,
      isMysterySquare: true,
    });
    const illQTrade = computeBossAiMoveBias({
      bossId: 'boss-illusionist',
      move: queenTrade,
      boardBefore: board,
      boardAfter: null,
      movingColor: 'b',
      plyCount: 10,
      isMysterySquare: false,
    });
    expect(illKnight).toBeGreaterThan(50);
    expect(illQTrade).toBeLessThan(0);

    // 2. Storywalker: Act I prefers castling over early Queen move; Act II loves Tempo Surge; Act III pushes passed pawns
    const castleMove: ChaosLegalMove = { from: 'e8', to: 'g8', piece: 'k' };
    const earlyQueen: ChaosLegalMove = { from: 'd8', to: 'h4', piece: 'q' };
    const tempoTile: ChaosLegalMove = { from: 'f6', to: 'e4', piece: 'n' };
    const endgamePawn: ChaosLegalMove = { from: 'd3', to: 'd2', piece: 'p' };

    expect(
      computeBossAiMoveBias({
        bossId: 'boss-storywalker',
        move: castleMove,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 6,
        isMysterySquare: false,
      })
    ).toBeGreaterThan(
      computeBossAiMoveBias({
        bossId: 'boss-storywalker',
        move: earlyQueen,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 6,
        isMysterySquare: false,
      })
    );
    expect(
      computeBossAiMoveBias({
        bossId: 'boss-storywalker',
        move: tempoTile,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 20,
        isMysterySquare: false,
        revealedTileId: 'tempo_surge',
      })
    ).toBeGreaterThanOrEqual(60);
    expect(
      computeBossAiMoveBias({
        bossId: 'boss-storywalker',
        move: endgamePawn,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 44,
        isMysterySquare: false,
      })
    ).toBeGreaterThan(60);

    // 3. Shapeshifter: heavily prioritizes upward capture (Chameleon Step morph!)
    const upwardCapture: ChaosLegalMove = {
      from: 'd5',
      to: 'e4',
      piece: 'p',
      captured: 'q',
    };
    const downwardCapture: ChaosLegalMove = {
      from: 'd5',
      to: 'e4',
      piece: 'q',
      captured: 'p',
    };
    expect(
      computeBossAiMoveBias({
        bossId: 'boss-shapeshifter',
        move: upwardCapture,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 16,
        isMysterySquare: false,
      })
    ).toBeGreaterThan(
      computeBossAiMoveBias({
        bossId: 'boss-shapeshifter',
        move: downwardCapture,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 16,
        isMysterySquare: false,
      }) + 300
    );

    // 4. Overseer: loves 7th-rank Rook & castling, dislikes blind mystery tile gambles
    const rook7th: ChaosLegalMove = { from: 'd8', to: 'd2', piece: 'r' };
    const blindMystery: ChaosLegalMove = { from: 'b8', to: 'c6', piece: 'n' };
    expect(
      computeBossAiMoveBias({
        bossId: 'boss-overseer',
        move: rook7th,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 20,
        isMysterySquare: false,
      })
    ).toBeGreaterThan(60);
    expect(
      computeBossAiMoveBias({
        bossId: 'boss-overseer',
        move: blindMystery,
        boardBefore: board,
        boardAfter: null,
        movingColor: 'b',
        plyCount: 10,
        isMysterySquare: true,
      })
    ).toBeLessThan(0);
  });
});

describe('Boss State Undo & localStorage Persistence', () => {
  it('rolls back boss charges and events cleanly on undo and survives storage roundtrip', () => {
    const storage = createMemoryStorage();
    const cfg = makeBossConfig('boss-overseer');
    const start = makeInitialSnapshot([], undefined, createInitialBossState('boss-overseer', 'w'));

    const { timeline } = playMoves(start, cfg, [
      ['e2', 'e4'],
      ['e7', 'e5'],
      ['g1', 'f3'],
      ['b8', 'c6'], // triggers Iron Jurisdiction on turn 2
    ]);

    persistBotMatchState(
      {
        config: cfg,
        timeline,
        clocks: null,
        orientation: 'w',
        gameState: 'PLAYING',
        isArchivedReview: false,
      },
      storage
    );

    const restored = loadSavedBotMatch({ storage });
    expect(restored).not.toBeNull();
    const restoredLatest = restored!.timeline[restored!.timeline.length - 1];
    expect(restoredLatest.bossState?.bossId).toBe('boss-overseer');
    expect(restoredLatest.bossState?.bossTurnsTaken).toBe(2);
    expect(restoredLatest.bossEvents?.[0]?.abilityName).toBe('Iron Jurisdiction');

    // Undo pops 2 plies (White + Black), reverting turn 2's Iron Jurisdiction
    const undone = undoTimeline(restored!.timeline, {
      mode: 'bot',
      playerColor: 'w',
      currentTurn: 'w',
    });
    expect(undone.didUndo).toBe(true);
    const reverted = undone.timeline[undone.timeline.length - 1];
    expect(reverted.bossState?.bossTurnsTaken).toBe(1);
    expect(reverted.lineBarrier).toBeNull();
    expect(reverted.bossEvents ?? []).toHaveLength(0);
  });
});
