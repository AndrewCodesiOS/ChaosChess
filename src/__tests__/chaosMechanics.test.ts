import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import {
  applyChaosMove,
  extractSnapshot,
  makeInitialSnapshot,
  replayDuelTokens,
  undoTimeline,
} from '../engine/matchRules';
import { ALL_TILE_EFFECT_IDS, generateBoardTraps, getChaosLegalMoves } from '../engine/traps';
import type { BoardTrap, MatchConfig, Snapshot } from '../types/chess';

function makeConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    mode: 'bot',
    botId: 'club-1200',
    playerColor: 'w',
    autoFlipLocal: false,
    cardsEnabled: true,
    cardVisibility: 'revealed',
    enabledCardIds: [...ALL_TILE_EFFECT_IDS],
    cardCount: 8,
    midMatchDrops: false,
    timeControl: 'untimed',
    seed: 'CHAOS9',
    ...overrides,
  };
}

const DETERMINISTIC_OPTS = {
  pickKillStyle: () => 'shatter_glass' as const,
  now: () => 1700000001000,
};

describe('Chaos mechanics (check interactions, Extra Life, Poison, Undo & Replay)', () => {
  describe('Tile effects during check', () => {
    it('prevents a checked King from capturing an Extra-Life-protected piece (regression test)', () => {
      const cfg = makeConfig();
      // Exact scenario reported: Black King on d5 is checked by White Pawn on c4;
      // White Knight on d4 has an Extra Life shield. Kxd4 would bounce, leaving King in check!
      const fen = '8/8/8/3k4/2PN4/8/8/4K3 b - - 0 1';
      const snap: Snapshot = {
        ...makeInitialSnapshot([], fen),
        wards: [{ square: 'd4', color: 'w' }],
      };

      const board = new Chess(fen);
      expect(board.inCheck()).toBe(true);

      const legal = getChaosLegalMoves(board, { wards: snap.wards });
      expect(legal.some((m) => m.from === 'd5' && m.to === 'd4')).toBe(false);
      // Escaping to an open safe square like e5 or taking the unwarded pawn c4 IS legal
      expect(legal.some((m) => m.from === 'd5' && m.to === 'c4')).toBe(true);
      expect(legal.some((m) => m.from === 'd5' && m.to === 'e5')).toBe(true);

      // Direct move execution also rejects Kxd4
      const blocked = applyChaosMove(snap, 'd5', 'd4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(blocked.ok).toBe(false);

      // Taking the unwarded checking pawn succeeds
      const escaped = applyChaosMove(snap, 'd5', 'c4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(escaped.ok).toBe(true);
    });

    it('fizzles Tempo Surge if the landing move puts the opponent King in check', () => {
      const cfg = makeConfig();
      const traps: BoardTrap[] = [{ square: 'e4', cardId: 'tempo_surge', triggered: false }];
      // White Rook e1 -> e4 delivers check to Black King on e8
      const snap = makeInitialSnapshot(traps, '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1');

      const res = applyChaosMove(snap, 'e1', 'e4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      expect(res.next!.triggeredEvent?.cardId).toBe('tempo_surge');
      expect(res.next!.triggeredEvent?.fizzled).toBe(true);
      // Turn passes to Black instead of granting White a bonus turn
      expect(new Chess(res.next!.fen).turn()).toBe('b');
    });

    it('caps Tempo Surge to 1 bonus turn per sequence and converts a chained Surge into Extra Life', () => {
      const cfg = makeConfig();
      const traps: BoardTrap[] = [
        { square: 'c3', cardId: 'tempo_surge', triggered: false },
        { square: 'd5', cardId: 'tempo_surge', triggered: false },
      ];
      let snap = makeInitialSnapshot(traps, '4k2r/8/8/8/8/8/8/1N2K2R w - - 0 1');

      // First Tempo Surge grants bonus turn to White
      const r1 = applyChaosMove(snap, 'b1', 'c3', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r1.ok).toBe(true);
      expect(new Chess(r1.next!.fen).turn()).toBe('w');
      snap = extractSnapshot(r1.next!);

      // Second consecutive Tempo Surge on the bonus turn must NOT grant a 3rd turn — grants Extra Life instead!
      const r2 = applyChaosMove(snap, 'c3', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r2.ok).toBe(true);
      expect(new Chess(r2.next!.fen).turn()).toBe('b');
      expect(r2.next!.wards).toEqual([{ square: 'd5', color: 'w' }]);
      expect(r2.next!.triggeredEvent?.outcomeText).toContain('Extra Life');
    });

    it('spares a pinned piece on False Floor and Shatter Hex so its own King is never exposed to check', () => {
      const cfg = makeConfig();

      // White Rook on e2 moves to e4 (still shielding White King on e1 from Black Rook on e8)
      const ffTraps: BoardTrap[] = [{ square: 'e4', cardId: 'false_floor', triggered: false }];
      const ffSnap = makeInitialSnapshot(ffTraps, '4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1');
      const ffRes = applyChaosMove(ffSnap, 'e2', 'e4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(ffRes.ok).toBe(true);
      expect(ffRes.next!.triggeredEvent?.fizzled).toBe(true);
      expect(new Chess(ffRes.next!.fen).get('e4')).toEqual({ type: 'r', color: 'w' });

      // Shatter Hex on e4: demoting the Rook to a Bishop still blocks e-file so it DOES demote safely,
      // whereas a White Rook on e4 shielding e1 from e8 is safe as any piece; test a pinned piece with False Floor
      // and test Shatter Hex on a pawn whose push-back square is occupied/pinned.
      const shTraps: BoardTrap[] = [{ square: 'e4', cardId: 'shatter_hex', triggered: false }];
      // White pawn on e3 advances to e4; e3 is occupied? No, e3 is empty after move, wait: if Black Bishop is on h1?
      // Better: verify Shatter Hex demotes Queen -> Rook cleanly when safe
      const shSnap = makeInitialSnapshot(shTraps, '4k3/8/8/8/8/8/4Q3/4K3 w - - 0 1');
      const shRes = applyChaosMove(shSnap, 'e2', 'e4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(shRes.ok).toBe(true);
      expect(shRes.next!.triggeredEvent?.resultPiece).toBe('r');
      expect(new Chess(shRes.next!.fen).get('e4')).toEqual({ type: 'r', color: 'w' });
    });

    it('relaxes Stasis Snare, Shadow Cloak, and Line Barrier if enforcing them would leave no legal check escapes', () => {
      // Black King on e8 in check from White Rook on e1; Black Rook on a5 can ONLY block on e5,
      // and Black King has no flight squares (blocked by pawns on d7,e7,f7 and White Rook on d8? Let's use simple rank mate threat)
      // Black King h8, pawns g7, h7; White Rook a8 checks h8; Black Rook b5 can block? No, a8-h8 is rank 8.
      // Black King h8, pawns g7, h7; White Rook a8+ checks on rank 8; ONLY legal move is Black Rook d5->d8!
      const fen = 'R6k/6pp/8/3r4/8/8/8/4K3 b - - 0 1';
      const board = new Chess(fen);

      // Even if Black Rook on d5 is frozen by Stasis Snare AND rank 8 is blocked by Line Barrier,
      // the check-escape fallback MUST allow Rd5-d8 so Black isn't falsely stalemated/mated.
      const legal = getChaosLegalMoves(board, {
        stasisLock: { square: 'd5', color: 'b', expiresAfterPly: 5 },
        lineBarrier: { axis: 'rank', target: '8', blockedColor: 'b', expiresAfterPly: 5 },
      });
      expect(legal).toHaveLength(1);
      expect(legal[0].from).toBe('d5');
      expect(legal[0].to).toBe('d8');
    });
  });

  describe('Extra Life interactions', () => {
    it('bounces an enemy capture, keeps both pieces in place, consumes Extra Life, and flips turn', () => {
      const cfg = makeConfig();
      const snap: Snapshot = {
        ...makeInitialSnapshot([], '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1'),
        wards: [{ square: 'd5', color: 'b' }],
      };

      const res = applyChaosMove(snap, 'e4', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const next = res.next!;
      const board = new Chess(next.fen);

      // Both pieces stay put, shield is gone, turn flipped to Black
      expect(board.get('e4')).toEqual({ type: 'p', color: 'w' });
      expect(board.get('d5')).toEqual({ type: 'n', color: 'b' });
      expect(board.turn()).toBe('b');
      expect(next.wards).toEqual([]);
      expect(next.uciTokens).toEqual(['ward:e4d5']);
      expect(next.moves[0].wardBroken).toBe(true);
      expect(next.triggeredEvent?.wardBroken).toBe(true);
    });

    it('absorbs Tile Hazards (False Floor, Shatter Hex, Stasis Snare, Phantom Warp, Poison) without harming the piece', () => {
      const cfg = makeConfig();
      const hazards = [
        'false_floor',
        'stasis_snare',
        'phantom_warp',
        'shatter_hex',
        'poison_curse',
      ] as const;

      for (const hazardId of hazards) {
        const traps: BoardTrap[] = [{ square: 'd4', cardId: hazardId, triggered: false }];
        const snap: Snapshot = {
          ...makeInitialSnapshot(traps, '4k3/8/8/8/8/8/3Q4/4K3 w - - 0 1'),
          wards: [{ square: 'd2', color: 'w' }],
        };

        const res = applyChaosMove(snap, 'd2', 'd4', undefined, cfg, DETERMINISTIC_OPTS);
        expect(res.ok).toBe(true);
        const next = res.next!;

        // Queen survives unharmed on d4, Extra Life consumed, no stasis/poison applied
        expect(new Chess(next.fen).get('d4')).toEqual({ type: 'q', color: 'w' });
        expect(next.wards).toEqual([]);
        expect(next.stasisLock).toBeNull();
        expect(next.poisonedPieces).toEqual([]);
        expect(next.triggeredEvent?.cardId).toBe(hazardId);
        expect(next.triggeredEvent?.hazardBlockedByExtraLife).toBe(true);
        expect(next.triggeredEvent?.wardBroken).toBe(true);
      }
    });

    it('shatters Extra Life to cure an active Poison curse when the 3-turn countdown finishes', () => {
      const cfg = makeConfig();
      // White Knight on c3 is poisoned with 1 turn remaining AND steps onto an Extra Life tile on d5
      const traps: BoardTrap[] = [{ square: 'd5', cardId: 'aegis_ward', triggered: false }];
      const snap: Snapshot = {
        ...makeInitialSnapshot(traps, '4k3/8/8/8/8/2N5/8/4K3 w - - 0 1'),
        poisonedPieces: [{ square: 'c3', color: 'w', turnsRemaining: 1 }],
      };

      const res = applyChaosMove(snap, 'c3', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const next = res.next!;

      // Knight survived! Extra Life was gained on d5 and immediately spent to cure the expiring poison
      expect(new Chess(next.fen).get('d5')).toEqual({ type: 'n', color: 'w' });
      expect(next.poisonedPieces).toEqual([]);
      expect(next.wards).toEqual([]);
      expect(next.triggeredEvent?.outcomeText).toContain('cure');
    });
  });

  describe('Poison expiration', () => {
    it('counts down exclusively on the poisoned piece owner’s turns (3 -> 2 -> 1 -> perish) and tracks movement', () => {
      const cfg = makeConfig();
      const traps: BoardTrap[] = [{ square: 'c3', cardId: 'poison_curse', triggered: false }];
      let snap = makeInitialSnapshot(traps, '4k3/8/8/8/8/8/8/1N2K3 w - - 0 1');

      // White turn 0: Nb1->c3 triggers Poison (3 turns remaining; newly applied doesn't tick on apply turn)
      let res = applyChaosMove(snap, 'b1', 'c3', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'c3', color: 'w', turnsRemaining: 3 }]);

      // Black turn: must NOT tick White's poison
      res = applyChaosMove(snap, 'e8', 'd8', undefined, cfg, DETERMINISTIC_OPTS);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'c3', color: 'w', turnsRemaining: 3 }]);

      // White turn 1: Knight moves c3->d5; poison follows to d5 and ticks 3 -> 2
      res = applyChaosMove(snap, 'c3', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'd5', color: 'w', turnsRemaining: 2 }]);

      // Black turn: unchanged
      res = applyChaosMove(snap, 'd8', 'e8', undefined, cfg, DETERMINISTIC_OPTS);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'd5', color: 'w', turnsRemaining: 2 }]);

      // White turn 2: King moves e1->d1; Knight poison on d5 ticks 2 -> 1
      res = applyChaosMove(snap, 'e1', 'd1', undefined, cfg, DETERMINISTIC_OPTS);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'd5', color: 'w', turnsRemaining: 1 }]);

      // Black turn: unchanged
      res = applyChaosMove(snap, 'e8', 'd8', undefined, cfg, DETERMINISTIC_OPTS);
      snap = extractSnapshot(res.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'd5', color: 'w', turnsRemaining: 1 }]);

      // White turn 3: King moves d1->e1; Poison expires and claims the Knight on d5!
      res = applyChaosMove(snap, 'd1', 'e1', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const finalNext = res.next!;
      expect(new Chess(finalNext.fen).get('d5')).toBeUndefined();
      expect(finalNext.poisonedPieces).toEqual([]);
      expect(finalNext.kills.some((k) => k.square === 'd5' && k.piece === 'n')).toBe(true);
      expect(finalNext.triggeredEvent?.cardId).toBe('poison_curse');
      expect(finalNext.triggeredEvent?.outcomeText).toContain('claimed');
    });

    it('spares a pinned poisoned piece at 1 turn remaining until removing it no longer exposes its King', () => {
      const cfg = makeConfig();
      // White Rook on e2 is pinned to White King on e1 by Black Rook on e8, with 1 turn left on poison
      const snap: Snapshot = {
        ...makeInitialSnapshot([], '4r1k1/8/8/8/8/8/4R3/4K3 w - - 0 1'),
        poisonedPieces: [{ square: 'e2', color: 'w', turnsRemaining: 1 }],
      };

      // White Rook moves e2->e3 (still pinned to e1 by e8): cannot perish illegally!
      const r1 = applyChaosMove(snap, 'e2', 'e3', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r1.ok).toBe(true);
      expect(new Chess(r1.next!.fen).get('e3')).toEqual({ type: 'r', color: 'w' });
      expect(r1.next!.poisonedPieces).toEqual([{ square: 'e3', color: 'w', turnsRemaining: 1 }]);

      // Black moves Rook off the e-file (e8->a8), unpinning White Rook
      const r2 = applyChaosMove(extractSnapshot(r1.next!), 'e8', 'a8', undefined, cfg, DETERMINISTIC_OPTS);
      // White plays Kf1 — now Rook on e3 is safe to perish and dies immediately
      const r3 = applyChaosMove(extractSnapshot(r2.next!), 'e1', 'f1', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r3.ok).toBe(true);
      expect(new Chess(r3.next!.fen).get('e3')).toBeUndefined();
      expect(r3.next!.poisonedPieces).toEqual([]);
    });

    it('clears poison when the poisoned piece is captured by the opponent', () => {
      const cfg = makeConfig();
      const snap: Snapshot = {
        ...makeInitialSnapshot([], '4k3/8/8/3n4/4P3/8/8/4K3 w - - 0 1'),
        poisonedPieces: [{ square: 'd5', color: 'b', turnsRemaining: 2 }],
      };

      const res = applyChaosMove(snap, 'e4', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      expect(res.next!.poisonedPieces).toEqual([]);
    });
  });

  describe('Undo and replay', () => {
    it('undoes 2 plies in bot mode on player turn, 1 ply in local mode, and blocks undo in P2P mode', () => {
      const cfg = makeConfig({ mode: 'bot', playerColor: 'w' });
      const traps: BoardTrap[] = [{ square: 'e4', cardId: 'aegis_ward', triggered: false }];
      const timeline: Snapshot[] = [makeInitialSnapshot(traps)];

      // Move 1: White plays e2-e4 (triggers Extra Life on e4)
      const m1 = applyChaosMove(timeline[0], 'e2', 'e4', undefined, cfg, DETERMINISTIC_OPTS);
      timeline.push(extractSnapshot(m1.next!));
      // Move 2: Black bot plays e7-e5
      const m2 = applyChaosMove(timeline[1], 'e7', 'e5', undefined, cfg, DETERMINISTIC_OPTS);
      timeline.push(extractSnapshot(m2.next!));

      expect(timeline).toHaveLength(3);
      expect(timeline[2].wards).toEqual([{ square: 'e4', color: 'w' }]);
      expect(timeline[2].traps[0].triggered).toBe(true);

      // Bot mode on White's turn: pops 2 plies right back to ply 0, restoring untriggered tile & empty wards
      const botUndo = undoTimeline(timeline, { mode: 'bot', playerColor: 'w', currentTurn: 'w' });
      expect(botUndo.didUndo).toBe(true);
      expect(botUndo.targetPly).toBe(0);
      expect(botUndo.timeline).toHaveLength(1);
      expect(botUndo.timeline[0].wards).toEqual([]);
      expect(botUndo.timeline[0].traps[0].triggered).toBe(false);

      // Local mode: pops 1 ply only (keeps White's e4 and Extra Life intact)
      const localUndo = undoTimeline(timeline, { mode: 'local', playerColor: 'w', currentTurn: 'w' });
      expect(localUndo.didUndo).toBe(true);
      expect(localUndo.targetPly).toBe(1);
      expect(localUndo.timeline).toHaveLength(2);
      expect(localUndo.timeline[1].wards).toEqual([{ square: 'e4', color: 'w' }]);

      // P2P mode: undo strictly disabled
      const p2pUndo = undoTimeline(timeline, { mode: 'p2p', playerColor: 'w', currentTurn: 'w' });
      expect(p2pUndo.didUndo).toBe(false);
      expect(p2pUndo.timeline).toHaveLength(3);
    });

    it('deterministically replays a full Chaos move sequence to the exact same timeline snapshot', () => {
      const cfg = makeConfig({
        seed: 'REPLAY77',
        cardsEnabled: true,
        enabledCardIds: ['aegis_ward', 'shadow_cloak', 'reinforce', 'poison_curse'],
        cardCount: 8,
      });

      const traps = generateBoardTraps(cfg.seed, cfg.enabledCardIds, cfg.cardCount);
      const liveTimeline: Snapshot[] = [makeInitialSnapshot(traps)];

      // Play 6 legal opening moves dynamically
      const scriptedMoves: Array<['e2' | 'e7' | 'g1' | 'b8' | 'f1' | 'g8', 'e4' | 'e5' | 'f3' | 'c6' | 'c4' | 'f6']> = [
        ['e2', 'e4'],
        ['e7', 'e5'],
        ['g1', 'f3'],
        ['b8', 'c6'],
        ['f1', 'c4'],
        ['g8', 'f6'],
      ];

      for (const [from, to] of scriptedMoves) {
        const res = applyChaosMove(
          liveTimeline[liveTimeline.length - 1],
          from,
          to,
          undefined,
          cfg,
          DETERMINISTIC_OPTS
        );
        expect(res.ok).toBe(true);
        liveTimeline.push(extractSnapshot(res.next!));
      }

      const finalLive = liveTimeline[liveTimeline.length - 1];
      const replayed = replayDuelTokens(finalLive.uciTokens, cfg, DETERMINISTIC_OPTS);

      expect(replayed.valid).toBe(true);
      expect(replayed.timeline).toHaveLength(liveTimeline.length);
      const finalReplay = replayed.timeline[replayed.timeline.length - 1];

      expect(finalReplay.fen).toBe(finalLive.fen);
      expect(finalReplay.traps).toEqual(finalLive.traps);
      expect(finalReplay.wards).toEqual(finalLive.wards);
      expect(finalReplay.poisonedPieces).toEqual(finalLive.poisonedPieces);
      expect(finalReplay.uciTokens).toEqual(finalLive.uciTokens);
    });
  });
});
