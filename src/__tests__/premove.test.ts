import { Chess } from 'chess.js';
import { describe, expect, it } from 'vitest';
import { getPremoveTargets, isPremovePromotion, resolveQueuedPremove } from '../engine/premove';

describe('Pre-move target generation and legality resolution', () => {
  it('generates forward, double-step, and diagonal capture targets for starting pawns', () => {
    const chess = new Chess();
    const targets = getPremoveTargets(chess, 'e2', 'w');
    expect(targets.sort()).toEqual(['d3', 'e3', 'e4', 'f3']);
  });

  it('allows sliding pieces to premove through currently occupied squares', () => {
    const chess = new Chess();
    // Rook on a1 is blocked by a2 pawn and b1 knight right now, but premoves allow full rank/file rays
    const rookTargets = getPremoveTargets(chess, 'a1', 'w');
    expect(rookTargets).toContain('a5');
    expect(rookTargets).toContain('h1');
    expect(rookTargets).not.toContain('a1');
  });

  it('allows castling premoves from the home king square', () => {
    const chess = new Chess();
    const kingTargets = getPremoveTargets(chess, 'e1', 'w');
    expect(kingTargets).toContain('g1');
    expect(kingTargets).toContain('c1');
    expect(kingTargets).toContain('d1');
    expect(kingTargets).toContain('f2');
  });

  it('returns empty targets for opponent pieces or empty squares', () => {
    const chess = new Chess();
    expect(getPremoveTargets(chess, 'e7', 'w')).toEqual([]);
    expect(getPremoveTargets(chess, 'e4', 'w')).toEqual([]);
  });

  it('detects promotion premoves accurately', () => {
    const chess = new Chess('4k3/4P3/8/8/8/8/8/4K3 b - - 0 1');
    expect(isPremovePromotion(chess, 'e7', 'e8', 'w')).toBe(true);
    expect(isPremovePromotion(chess, 'e7', 'd8', 'w')).toBe(true);
    expect(isPremovePromotion(chess, 'e1', 'e2', 'w')).toBe(false);
  });

  it('executes a queued premove when legal on the player turn and cancels when illegal', () => {
    // After 1. e4 e5, White premoved Nf3 (g1->f3)
    const chess = new Chess();
    chess.move('e4');
    chess.move('e5');

    const ok = resolveQueuedPremove(chess, { from: 'g1', to: 'f3' }, {});
    expect(ok).toEqual({ legal: true, from: 'g1', to: 'f3' });

    // Illegal diagonal pawn premove (e4->d5 when nothing is on d5) is cancelled
    const bad = resolveQueuedPremove(chess, { from: 'e4', to: 'd5' }, {});
    expect(bad).toEqual({ legal: false });
  });

  it('respects Chaos Chess constraints like Line Barrier when resolving a premove', () => {
    const chess = new Chess();
    chess.move('e4');
    chess.move('e5');

    const blocked = resolveQueuedPremove(
      chess,
      { from: 'g1', to: 'f3' },
      { lineBarrier: { axis: 'file', target: 'f', blockedColor: 'w', expiresAfterPly: 3 } }
    );
    expect(blocked).toEqual({ legal: false });
  });
});
