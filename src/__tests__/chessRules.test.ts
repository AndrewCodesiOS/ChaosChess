import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { applyChaosMove, extractSnapshot, makeInitialSnapshot } from '../engine/matchRules';
import { ALL_TILE_EFFECT_IDS, getChaosLegalMoves, isChaosCheckmate } from '../engine/traps';
import type { BoardTrap, MatchConfig, Snapshot } from '../types/chess';

function makeConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    mode: 'local',
    botId: 'club-1200',
    playerColor: 'w',
    autoFlipLocal: false,
    cardsEnabled: false,
    cardVisibility: 'revealed',
    enabledCardIds: [...ALL_TILE_EFFECT_IDS],
    cardCount: 4,
    midMatchDrops: false,
    timeControl: 'untimed',
    seed: 'TEST01',
    ...overrides,
  };
}

const DETERMINISTIC_OPTS = {
  pickKillStyle: () => 'explode' as const,
  now: () => 1700000000000,
};

describe('Core chess rules (castling, en passant, promotion, checkmate & stalemate)', () => {
  describe('Castling', () => {
    it('executes White kingside (O-O) and queenside (O-O-O) castling accurately', () => {
      const cfg = makeConfig();
      const startFen = 'r3k2r/pppppppp/8/8/8/8/PPPPPPPP/R3K2R w KQkq - 0 1';

      // Kingside O-O
      const ksSnap = makeInitialSnapshot([], startFen);
      const ksRes = applyChaosMove(ksSnap, 'e1', 'g1', undefined, cfg, DETERMINISTIC_OPTS);
      expect(ksRes.ok).toBe(true);
      expect(ksRes.next?.moves[0].san).toBe('O-O');
      const ksBoard = new Chess(ksRes.next!.fen);
      expect(ksBoard.get('g1')).toEqual({ type: 'k', color: 'w' });
      expect(ksBoard.get('f1')).toEqual({ type: 'r', color: 'w' });
      expect(ksBoard.get('e1')).toBeUndefined();
      expect(ksBoard.get('h1')).toBeUndefined();

      // Queenside O-O-O
      const qsSnap = makeInitialSnapshot([], startFen);
      const qsRes = applyChaosMove(qsSnap, 'e1', 'c1', undefined, cfg, DETERMINISTIC_OPTS);
      expect(qsRes.ok).toBe(true);
      expect(qsRes.next?.moves[0].san).toBe('O-O-O');
      const qsBoard = new Chess(qsRes.next!.fen);
      expect(qsBoard.get('c1')).toEqual({ type: 'k', color: 'w' });
      expect(qsBoard.get('d1')).toEqual({ type: 'r', color: 'w' });
      expect(qsBoard.get('a1')).toBeUndefined();
    });

    it('blocks castling through check, out of check, or after moving the King', () => {
      const cfg = makeConfig();

      // Black rook on f8 attacks f1 (castling through check on kingside)
      const throughCheck = makeInitialSnapshot([], '4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1');
      expect(applyChaosMove(throughCheck, 'e1', 'g1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(false);
      // Queenside still legal
      expect(applyChaosMove(throughCheck, 'e1', 'c1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(true);

      // King currently in check from rook on e8
      const inCheck = makeInitialSnapshot([], '4r1k1/8/8/8/8/8/8/R3K2R w KQ - 0 1');
      expect(applyChaosMove(inCheck, 'e1', 'g1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(false);
      expect(applyChaosMove(inCheck, 'e1', 'c1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(false);

      // After moving the King and moving back, castling rights are lost
      let snap = makeInitialSnapshot([], 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1');
      snap = extractSnapshot(applyChaosMove(snap, 'e1', 'e2', undefined, cfg, DETERMINISTIC_OPTS).next!);
      snap = extractSnapshot(applyChaosMove(snap, 'e8', 'e7', undefined, cfg, DETERMINISTIC_OPTS).next!);
      snap = extractSnapshot(applyChaosMove(snap, 'e2', 'e1', undefined, cfg, DETERMINISTIC_OPTS).next!);
      snap = extractSnapshot(applyChaosMove(snap, 'e7', 'e8', undefined, cfg, DETERMINISTIC_OPTS).next!);
      expect(applyChaosMove(snap, 'e1', 'g1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(false);
      expect(applyChaosMove(snap, 'e1', 'c1', undefined, cfg, DETERMINISTIC_OPTS).ok).toBe(false);
    });

    it('keeps the King immune to tiles when castling onto a tile square', () => {
      const cfg = makeConfig({ cardsEnabled: true });
      const traps: BoardTrap[] = [{ square: 'g1', cardId: 'false_floor', triggered: false }];
      const snap = makeInitialSnapshot(traps, '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1');

      const res = applyChaosMove(snap, 'e1', 'g1', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      expect(res.next!.triggeredEvent).toBeNull();
      expect(res.next!.traps[0].triggered).toBe(false);
      expect(new Chess(res.next!.fen).get('g1')).toEqual({ type: 'k', color: 'w' });
    });
  });

  describe('En passant', () => {
    it('executes en passant, records kill on the captured pawn square, and clears enemy poison on it', () => {
      const cfg = makeConfig({ cardsEnabled: true });
      const traps: BoardTrap[] = [{ square: 'd6', cardId: 'aegis_ward', triggered: false }];
      const startFen = '4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1';
      let snap: Snapshot = {
        ...makeInitialSnapshot(traps, startFen),
        poisonedPieces: [{ square: 'd7', color: 'b', turnsRemaining: 2 }],
      };

      // Black advances d7 -> d5 (double push enables en passant on d6; poison moves to d5)
      const r1 = applyChaosMove(snap, 'd7', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r1.ok).toBe(true);
      snap = extractSnapshot(r1.next!);
      expect(snap.poisonedPieces).toEqual([{ square: 'd5', color: 'b', turnsRemaining: 1 }]);

      // White captures en passant e5xd6
      const r2 = applyChaosMove(snap, 'e5', 'd6', undefined, cfg, DETERMINISTIC_OPTS);
      expect(r2.ok).toBe(true);
      const next = r2.next!;
      expect(next.moves[1].san).toBe('exd6');
      expect(next.moves[1].captured).toBe('p');

      // Kill animation targets d5 (the captured black pawn), NOT d6
      expect(next.kills).toHaveLength(1);
      expect(next.kills[0].square).toBe('d5');
      expect(next.kills[0].piece).toBe('p');
      expect(next.kills[0].color).toBe('b');

      // Captured pawn removed from d5, white pawn now on d6, black poison cleared, tile on d6 triggered!
      const board = new Chess(next.fen);
      expect(board.get('d5')).toBeUndefined();
      expect(board.get('d6')).toEqual({ type: 'p', color: 'w' });
      expect(next.poisonedPieces).toEqual([]);
      expect(next.triggeredEvent?.cardId).toBe('aegis_ward');
      expect(next.wards).toEqual([{ square: 'd6', color: 'w' }]);
    });

    it('disallows en passant when removing both pawns exposes the King to horizontal rook check', () => {
      const cfg = makeConfig();
      // White king a5, white pawn e5, black pawn d5 (just moved d7-d5), black rook h5
      const pinFen = '4k3/8/8/K2pP2r/8/8/8/8 w - d6 0 1';
      const snap = makeInitialSnapshot([], pinFen);
      const res = applyChaosMove(snap, 'e5', 'd6', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(false);
    });
  });

  describe('Pawn promotion', () => {
    it('supports promotion to Queen, Rook, Bishop, and Knight (underpromotion)', () => {
      const cfg = makeConfig();
      const promoFen = '4k3/P7/8/8/8/8/8/4K3 w - - 0 1';

      for (const piece of ['q', 'r', 'b', 'n'] as const) {
        const snap = makeInitialSnapshot([], promoFen);
        const res = applyChaosMove(snap, 'a7', 'a8', piece, cfg, DETERMINISTIC_OPTS);
        expect(res.ok).toBe(true);
        const board = new Chess(res.next!.fen);
        expect(board.get('a8')).toEqual({ type: piece, color: 'w' });
        expect(res.next!.moves[0].promotion).toBe(piece);
        expect(res.next!.uciTokens[0]).toBe(`a7a8${piece}`);
      }
    });

    it('applies tile effects to the promoted piece type rather than the pre-promotion pawn', () => {
      const cfg = makeConfig({ cardsEnabled: true });
      // Shatter Hex on a8: promoting to Queen should demote the Queen -> Rook (not knock pawn back!)
      const traps: BoardTrap[] = [{ square: 'a8', cardId: 'shatter_hex', triggered: false }];
      const snap = makeInitialSnapshot(traps, '4k3/P7/8/8/8/8/8/4K3 w - - 0 1');

      const res = applyChaosMove(snap, 'a7', 'a8', 'q', cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const board = new Chess(res.next!.fen);
      expect(board.get('a8')).toEqual({ type: 'r', color: 'w' });
      expect(res.next!.triggeredEvent?.cardId).toBe('shatter_hex');
      expect(res.next!.triggeredEvent?.resultPiece).toBe('r');
    });

    it('promotes a Chosen One empowered pawn sliding directly to the 8th rank', () => {
      const cfg = makeConfig({ cardsEnabled: true });
      const snap: Snapshot = {
        ...makeInitialSnapshot([], '4k3/8/8/P7/8/8/8/4K3 w - - 0 1'),
        chosenOne: { square: 'a5', color: 'w', expiresAfterPly: 4 },
      };

      const res = applyChaosMove(snap, 'a5', 'a8', 'q', cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const board = new Chess(res.next!.fen);
      expect(board.get('a8')).toEqual({ type: 'q', color: 'w' });
      expect(res.next!.moves[0].promotion).toBe('q');
      expect(res.next!.moves[0].san).toContain('=Q');
    });
  });

  describe('Checkmate and stalemate', () => {
    it("detects classic checkmate (Fool's Mate) and sets isGameOver and gameover sound", () => {
      const cfg = makeConfig();
      let snap = makeInitialSnapshot([]);
      const sequence: Array<['f2' | 'e7' | 'g2' | 'd8', 'f3' | 'e5' | 'g4' | 'h4']> = [
        ['f2', 'f3'],
        ['e7', 'e5'],
        ['g2', 'g4'],
        ['d8', 'h4'],
      ];

      let lastRes = null;
      for (const [from, to] of sequence) {
        lastRes = applyChaosMove(snap, from, to, undefined, cfg, DETERMINISTIC_OPTS);
        expect(lastRes.ok).toBe(true);
        snap = extractSnapshot(lastRes.next!);
      }

      expect(lastRes!.next!.isGameOver).toBe(true);
      expect(lastRes!.next!.sound).toBe('gameover');
      const board = new Chess(snap.fen);
      expect(board.isCheckmate()).toBe(true);
      expect(board.turn()).toBe('w');
    });

    it('detects classic stalemate as game over (draw, not checkmate)', () => {
      const cfg = makeConfig();
      // White plays Qf6 -> Black King on h8 has zero legal moves and is not in check (stalemate)
      const snap = makeInitialSnapshot([], '7k/8/5K2/6Q1/8/8/8/8 w - - 0 1');
      const res = applyChaosMove(snap, 'g5', 'g6', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      expect(res.next!.isGameOver).toBe(true);

      const board = new Chess(res.next!.fen);
      expect(board.isStalemate()).toBe(true);
      expect(board.isCheckmate()).toBe(false);
      expect(board.isDraw()).toBe(true);
    });

    it('removes Extra Life from a piece the moment it delivers check so it can be captured normally', () => {
      const cfg = makeConfig({ cardsEnabled: true });
      // Black King h8, White King f8 (covers g8, g7), White Queen on h6 (with Extra Life) moves to h7+.
      // Delivering check strips Extra Life from the Queen, so Kxh7 is legal and captures the Queen!
      const fen = '5K1k/8/7Q/8/8/8/8/8 w - - 0 1';
      const snap: Snapshot = {
        ...makeInitialSnapshot([], fen),
        wards: [{ square: 'h6', color: 'w' }],
      };

      const res = applyChaosMove(snap, 'h6', 'h7', undefined, cfg, DETERMINISTIC_OPTS);
      expect(res.ok).toBe(true);
      const next = res.next!;

      const board = new Chess(next.fen);
      expect(board.inCheck()).toBe(true);
      expect(next.wards).toEqual([]);
      expect(next.isGameOver).toBe(false);
      expect(next.triggeredEvent?.cardId).toBe('aegis_ward');
      expect(next.triggeredEvent?.wardBroken).toBe(true);
      expect(next.moves[next.moves.length - 1].wardBroken).toBe(true);

      // Kxh7 is legal and captures the Queen
      const legal = getChaosLegalMoves(board, { wards: next.wards });
      expect(legal.some((m) => m.from === 'h8' && m.to === 'h7')).toBe(true);
      const captureRes = applyChaosMove(extractSnapshot(next), 'h8', 'h7', undefined, cfg, DETERMINISTIC_OPTS);
      expect(captureRes.ok).toBe(true);
      expect(new Chess(captureRes.next!.fen).get('h7')).toEqual({ type: 'k', color: 'b' });
    });

    it('keeps Extra Life on another piece not giving check, but strips Extra Life on discovered check or check onto an Extra Life tile', () => {
      const cfg = makeConfig({ cardsEnabled: true });

      // 1. White Queen on a3 has Extra Life; White Rook on e1 moves to e7+ (check).
      // Queen on a3 is NOT giving check, so it keeps its Extra Life!
      const snapKeep: Snapshot = {
        ...makeInitialSnapshot([], '4k3/8/8/8/8/Q7/8/4R1K1 w - - 0 1'),
        wards: [{ square: 'a3', color: 'w' }],
      };
      const keepRes = applyChaosMove(snapKeep, 'e1', 'e7', undefined, cfg, DETERMINISTIC_OPTS);
      expect(keepRes.ok).toBe(true);
      expect(keepRes.next!.wards).toEqual([{ square: 'a3', color: 'w' }]);

      // 2. Discovered check: White Rook on e1 has Extra Life behind White Bishop on e4.
      // Bishop moves e4 -> d5, exposing Rook on e1 to check Black King on e8 -> Rook loses Extra Life!
      const snapDisc: Snapshot = {
        ...makeInitialSnapshot([], '4k3/8/8/8/4B3/8/8/4R1K1 w - - 0 1'),
        wards: [{ square: 'e1', color: 'w' }],
      };
      const discRes = applyChaosMove(snapDisc, 'e4', 'd5', undefined, cfg, DETERMINISTIC_OPTS);
      expect(discRes.ok).toBe(true);
      expect(new Chess(discRes.next!.fen).inCheck()).toBe(true);
      expect(discRes.next!.wards).toEqual([]);

      // 3. Landing on an Extra Life tile while delivering check: Extra Life wears off immediately
      const snapTile: Snapshot = makeInitialSnapshot(
        [{ square: 'e4', cardId: 'aegis_ward', triggered: false }],
        '4k3/8/8/8/8/8/8/4R1K1 w - - 0 1'
      );
      const tileRes = applyChaosMove(snapTile, 'e1', 'e4', undefined, cfg, DETERMINISTIC_OPTS);
      expect(tileRes.ok).toBe(true);
      expect(new Chess(tileRes.next!.fen).inCheck()).toBe(true);
      expect(tileRes.next!.wards).toEqual([]);
      expect(tileRes.next!.triggeredEvent?.fizzled).toBe(true);
    });
  });
});
