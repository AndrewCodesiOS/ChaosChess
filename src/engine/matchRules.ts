import { Chess, type Color, type PieceSymbol, type Square } from 'chess.js';
import type {
  BoardTrap,
  BossAbilityEvent,
  BossMatchState,
  GameMode,
  MatchConfig,
  MoveRecord,
  PieceKillEvent,
  PieceKillStyle,
  PoisonCurse,
  Snapshot,
  TriggeredTileEvent,
} from '../types/chess';
import {
  createInitialBossState,
  resolveBossAbilitiesAfterMove,
} from './bosses';
import {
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
  getChaosLegalMoves,
  isChaosCheckmate,
  pickLineBarrierAxis,
  stripExtraLifeOnCheck,
} from './traps';

const PIECE_NAMES: Record<PieceSymbol, string> = {
  p: 'Pawn',
  n: 'Knight',
  b: 'Bishop',
  r: 'Rook',
  q: 'Queen',
  k: 'King',
};

const DEFAULT_KILL_STYLES: PieceKillStyle[] = [
  'topple_fade',
  'slice_horizontal',
  'slice_vertical',
  'explode',
  'shatter_glass',
];

function defaultPickKillStyle(): PieceKillStyle {
  return DEFAULT_KILL_STYLES[Math.floor(Math.random() * DEFAULT_KILL_STYLES.length)];
}

export interface AppliedMoveSnapshot extends Snapshot {
  triggeredEvent: TriggeredTileEvent | null;
  bossEvent: BossAbilityEvent | null;
  kills: PieceKillEvent[];
  droppedTiles: BoardTrap[];
  sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover';
  isGameOver: boolean;
}

export interface AppliedMoveResult {
  ok: boolean;
  next?: AppliedMoveSnapshot;
}

export interface ApplyMoveOptions {
  pickKillStyle?: () => PieceKillStyle;
  now?: () => number;
}

export function makeInitialSnapshot(
  traps: BoardTrap[],
  initialFen?: string,
  bossState: BossMatchState | null = null
): Snapshot {
  return {
    fen: initialFen ? new Chess(initialFen).fen() : new Chess().fen(),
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
    bossState,
    bossEvents: [],
  };
}

export function extractSnapshot(applied: AppliedMoveSnapshot): Snapshot {
  return {
    fen: applied.fen,
    traps: applied.traps,
    stasisLock: applied.stasisLock,
    wards: applied.wards,
    lineBarrier: applied.lineBarrier,
    shadowCloak: applied.shadowCloak,
    chosenOne: applied.chosenOne,
    poisonedPieces: applied.poisonedPieces,
    lastMove: applied.lastMove,
    moves: applied.moves,
    uciTokens: applied.uciTokens,
    events: applied.events,
    bossState: applied.bossState ?? null,
    bossEvents: applied.bossEvents ?? [],
  };
}

/**
 * Executes a move cleanly on an explicit snapshot, applying Extra Life,
 * Chosen One, Line Barrier, Shadow Cloak, Poison countdown, Mid-Match Drops,
 * and all 12 King-immune Tile Effects deterministically.
 */
export function applyChaosMove(
  state: Snapshot,
  from: Square,
  to: Square,
  promotion: PieceSymbol | undefined,
  matchCfg: MatchConfig,
  opts: ApplyMoveOptions = {}
): AppliedMoveResult {
  const pickKillStyle = opts.pickKillStyle ?? defaultPickKillStyle;
  const now = opts.now ?? Date.now;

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
    wards: state.wards,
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
    // Defensive guard: a warded capture bounces both pieces back and can never escape check
    if (board.inCheck()) {
      return { ok: false };
    }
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
            `Extra Life on ${curse.square} shattered to cure the ${PIECE_NAMES[occupant.type]} of Poison!`
          );
        } else {
          const perished = applyPoisonPerish(board, curse.square, curse.color);
          if (perished) {
            if (nextLock?.square === curse.square) nextLock = null;
            if (nextCloak?.square === curse.square) nextCloak = null;
            if (nextChosen?.square === curse.square) nextChosen = null;
            bounceKills.push({
              id: `${nextPly}-kill-poison-${curse.square}-${now()}`,
              square: curse.square,
              piece: perished,
              color: curse.color,
              style: pickKillStyle(),
            });
            poisonNotes.push(
              `Poison claimed the ${PIECE_NAMES[perished]} on ${curse.square} after 3 turns!`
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

    const isOverAfterBounce =
      board.isGameOver() ||
      isChaosCheckmate(board, {
        stasisLock: nextLock,
        lineBarrier: nextBarrierBase,
        shadowCloak: nextCloak,
        chosenOne: nextChosen,
        wards: nextWards,
      });

    const existingBossState =
      state.bossState ??
      (matchCfg.mode === 'bot'
        ? createInitialBossState(matchCfg.botId, matchCfg.playerColor)
        : null);
    const nextBossStateAfterBounce = existingBossState
      ? {
          ...existingBossState,
          bossTurnsTaken:
            existingBossState.bossTurnsTaken + (movingColor === existingBossState.bossColor ? 1 : 0),
          wasInCheckBeforeTurn:
            board.turn() === existingBossState.bossColor && board.inCheck(),
        }
      : null;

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
        bossState: nextBossStateAfterBounce,
        bossEvents: state.bossEvents ?? [],
        lastMove: { from, to },
        triggeredEvent: evt,
        bossEvent: null,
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

  const capturedSquare: Square | null = executed.captured
    ? ((executed.isEnPassant ? `${to[0]}${from[1]}` : to) as Square)
    : null;

  const kills: PieceKillEvent[] = [];
  if (executed.captured && capturedSquare) {
    kills.push({
      id: `${nextPly}-kill-cap-${capturedSquare}-${now()}`,
      square: capturedSquare,
      piece: executed.captured,
      color: oppColor,
      style: pickKillStyle(),
    });
  }

  let nextWards = state.wards
    .filter((w) => w.square !== to && w.square !== capturedSquare)
    .map((w) => (w.square === from ? { ...w, square: to } : w));

  let existingPoisons: PoisonCurse[] = state.poisonedPieces
    .filter((p) => p.square !== to && p.square !== capturedSquare)
    .map((p) => (p.square === from ? { ...p, square: to } : p));
  let newlyAppliedPoison: PoisonCurse | null = null;

  let nextLock =
    state.stasisLock && nextPly >= state.stasisLock.expiresAfterPly
      ? null
      : state.stasisLock;
  if (nextLock && (nextLock.square === to || nextLock.square === capturedSquare)) {
    nextLock = null;
  }

  let nextLineBarrier = nextBarrierBase;
  let nextShadowCloak = nextCloakBase;
  if (nextShadowCloak && nextShadowCloak.square === from) {
    nextShadowCloak = { ...nextShadowCloak, square: to };
  }
  let nextChosenOne = nextChosenBase;
  if (nextChosenOne && (nextChosenOne.square === to || nextChosenOne.square === capturedSquare)) {
    nextChosenOne = null;
  }

  let nextTraps = state.traps;
  let triggeredEvent: TriggeredTileEvent | null = null;
  let sound: 'move' | 'capture' | 'check' | 'tile' | 'gameover' = executed.captured
    ? 'capture'
    : 'move';

  // Kings are completely immune to Tile Effects (stepping with a King leaves the tile untouched)
  // Also allow tiles spawned mid-match by Bosses (e.g. Storywalker's Living Chronicle) to trigger even if tiles started off
  if ((matchCfg.cardsEnabled || state.traps.length > 0) && executed.piece !== 'k') {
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
          id: `${nextPly}-life-block-${now()}`,
          cardId: trap.cardId,
          square: to,
          byColor: movingColor,
          piece: executed.piece,
          wardBroken: true,
          hazardBlockedByExtraLife: true,
          outcomeText: `Extra Life shattered to save the ${PIECE_NAMES[executed.piece]} from ${tileDef.name}!`,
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

        // Effective piece type on the landing square (respects pawn promotion!)
        const landedPiece: PieceSymbol = executed.promotion ?? executed.piece;

        if (trap.cardId === 'false_floor') {
          const dropped = applyFalseFloor(board, to, movingColor, landedPiece);
          if (dropped) {
            nextWards = nextWards.filter((w) => w.square !== to);
            existingPoisons = existingPoisons.filter((p) => p.square !== to);
            outcomeText = `False Floor collapsed! The ${PIECE_NAMES[landedPiece]} fell through the board and was lost.`;
          } else {
            fizzled = true;
            outcomeText = `False Floor crumbled, but the ${PIECE_NAMES[landedPiece]} clung to the ledge to shield its King.`;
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
          if (landedPiece === 'q') {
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
            outcomeText = `Chosen One crowned the ${PIECE_NAMES[landedPiece]}—it moves like a Queen on its owner’s next turn!`;
          }
        } else if (trap.cardId === 'shadow_cloak') {
          nextShadowCloak = {
            square: to,
            color: movingColor,
            expiresAfterPly: nextPly + 1,
          };
          outcomeText = `Shadow Cloak veiled the ${PIECE_NAMES[landedPiece]}—enemy pieces cannot capture it next turn.`;
        } else if (trap.cardId === 'tempo_surge') {
          const wasAlreadyBonusTurn =
            state.moves.length > 0 && state.moves[state.moves.length - 1].color === movingColor;
          if (wasAlreadyBonusTurn) {
            nextWards = [
              ...nextWards.filter((w) => w.square !== to),
              { square: to, color: movingColor },
            ];
            outcomeText = `Tempo Surge cannot chain 3 turns in a row—the surge crystallized into an Extra Life on ${to}!`;
          } else if (!board.inCheck() && !board.isGameOver()) {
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
          outcomeText = `Stasis Snare froze the ${PIECE_NAMES[landedPiece]} in place for its owner’s next turn.`;
        } else if (trap.cardId === 'aegis_ward') {
          nextWards = [
            ...nextWards.filter((w) => w.square !== to),
            { square: to, color: movingColor },
          ];
          outcomeText = `Extra Life shields the ${PIECE_NAMES[landedPiece]} against the next capture or Tile Hazard.`;
        } else if (trap.cardId === 'phantom_warp') {
          const dest = applyPhantomWarp(
            board,
            to,
            movingColor,
            landedPiece,
            `${matchCfg.seed}:${nextPly}:${to}`
          );
          if (dest) {
            secondarySquare = dest;
            nextWards = nextWards.map((w) => (w.square === to ? { ...w, square: dest } : w));
            existingPoisons = existingPoisons.map((p) =>
              p.square === to ? { ...p, square: dest } : p
            );
            outcomeText = `Phantom Warp pulled the ${PIECE_NAMES[landedPiece]} back to its home ranks.`;
          } else {
            fizzled = true;
            outcomeText = `Phantom Warp flickered—no safe home square was open.`;
          }
        } else if (trap.cardId === 'shatter_hex') {
          const res = applyShatterHex(board, to, movingColor, landedPiece);
          if (res?.kind === 'demoted') {
            resultPiece = res.newPiece;
            outcomeText = `Shatter Hex cracked the ${PIECE_NAMES[landedPiece]} down into a ${PIECE_NAMES[res.newPiece]}!`;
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
            outcomeText = `The ${PIECE_NAMES[landedPiece]} resisted Shatter Hex.`;
          }
        } else if (trap.cardId === 'poison_curse') {
          existingPoisons = existingPoisons.filter((p) => p.square !== to);
          newlyAppliedPoison = {
            square: to,
            color: movingColor,
            turnsRemaining: 3,
          };
          outcomeText = `Poison infected the ${PIECE_NAMES[landedPiece]} on ${to}—it will perish at the end of 3 of its owner’s turns!`;
        } else if (trap.cardId === 'pawn_ascension') {
          const res = applyPawnAscension(board, to, movingColor, landedPiece);
          if (res?.kind === 'upgraded') {
            resultPiece = res.newPiece;
            outcomeText = `Ascension upgraded the ${PIECE_NAMES[landedPiece]} into a ${PIECE_NAMES[res.newPiece]}!`;
          } else if (res?.kind === 'warded') {
            nextWards = [
              ...nextWards.filter((w) => w.square !== to),
              { square: to, color: movingColor },
            ];
            outcomeText = `Ascension granted an Extra Life to the ${PIECE_NAMES[landedPiece]}!`;
          } else {
            fizzled = true;
            outcomeText = `Ascension could not transform the piece safely.`;
          }
        } else if (trap.cardId === 'reinforce') {
          const spawnedSq = applyReinforce(
            board,
            to,
            movingColor,
            landedPiece,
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
          id: `${nextPly}-${trap.cardId}-${now()}`,
          cardId: trap.cardId,
          square: to,
          secondarySquare,
          byColor: movingColor,
          piece: landedPiece,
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
          id: `${nextPly}-poison-cured-${curse.square}-${now()}`,
          cardId: 'poison_curse',
          square: curse.square,
          byColor: curse.color,
          piece: occupant.type,
          wardBroken: true,
          hazardBlockedByExtraLife: true,
          outcomeText: `Extra Life on ${curse.square} shattered to cure the ${PIECE_NAMES[occupant.type]} of Poison!`,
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
            id: `${nextPly}-kill-poison-${curse.square}-${now()}`,
            square: curse.square,
            piece: perished,
            color: curse.color,
            style: pickKillStyle(),
          });
          poisonResolutionEvents.push({
            id: `${nextPly}-poison-perish-${curse.square}-${now()}`,
            cardId: 'poison_curse',
            square: curse.square,
            byColor: curse.color,
            piece: perished,
            outcomeText: `Poison claimed the ${PIECE_NAMES[perished]} on ${curse.square} after 3 turns!`,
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

  let nextPoisoned = newlyAppliedPoison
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

  // Resolve Boss Passive & Signature abilities deterministically when facing a Boss
  const currentBossState =
    state.bossState !== undefined
      ? state.bossState
      : matchCfg.mode === 'bot'
        ? createInitialBossState(matchCfg.botId, matchCfg.playerColor)
        : null;

  let nextBossState: BossMatchState | null = currentBossState;
  let bossEvent: BossAbilityEvent | null = null;
  let droppedTiles: BoardTrap[] = [];

  if (currentBossState) {
    const landedPiece: PieceSymbol = executed.promotion ?? executed.piece;
    const bossResult = resolveBossAbilitiesAfterMove({
      board,
      bossState: currentBossState,
      movingColor,
      from,
      to,
      landedPiece,
      capturedPiece: executed.captured,
      nextPly,
      seed: matchCfg.seed,
      traps: nextTraps,
      wards: nextWards,
      stasisLock: nextLock,
      lineBarrier: nextLineBarrier,
      shadowCloak: nextShadowCloak,
      poisonedPieces: nextPoisoned,
      now,
    });
    nextBossState = bossResult.bossState;
    nextTraps = bossResult.traps;
    droppedTiles = bossResult.droppedTiles;
    nextWards = bossResult.wards;
    nextLock = bossResult.stasisLock;
    nextLineBarrier = bossResult.lineBarrier;
    nextShadowCloak = bossResult.shadowCloak;
    nextPoisoned = bossResult.poisonedPieces;
    bossEvent = bossResult.bossEvent;
    if (bossEvent && (sound === 'move' || sound === 'capture')) {
      sound = 'tile';
    }
  }

  // Delivering check immediately removes Extra Life from any piece giving check
  const { remaining: wardsAfterCheck, stripped: checkStrippedWards } = stripExtraLifeOnCheck(
    board,
    nextWards,
    movingColor
  );
  let checkStrippedExtraLife = false;
  if (checkStrippedWards.length > 0) {
    nextWards = wardsAfterCheck;
    checkStrippedExtraLife = true;
    const first = checkStrippedWards[0];
    const checkingPiece = board.get(first.square)?.type ?? executed.promotion ?? executed.piece;
    const note = `Extra Life on ${PIECE_NAMES[checkingPiece]} (${first.square}) wore off upon delivering check.`;
    if (
      triggeredEvent &&
      triggeredEvent.cardId === 'aegis_ward' &&
      triggeredEvent.square === first.square &&
      !triggeredEvent.wardBroken
    ) {
      triggeredEvent = {
        ...triggeredEvent,
        fizzled: true,
        wardBroken: true,
        outcomeText: `Extra Life on ${first.square} wore off immediately—delivering check removes Extra Life.`,
      };
    } else if (triggeredEvent) {
      triggeredEvent = {
        ...triggeredEvent,
        wardBroken: true,
        outcomeText: `${triggeredEvent.outcomeText} ${note}`,
      };
    } else {
      triggeredEvent = {
        id: `${nextPly}-ward-check-${first.square}-${now()}`,
        cardId: 'aegis_ward',
        square: first.square,
        byColor: movingColor,
        piece: checkingPiece,
        wardBroken: true,
        outcomeText: note,
        ply: nextPly,
      };
    }
  }

  const isOver =
    board.isGameOver() ||
    isChaosCheckmate(board, {
      stasisLock: nextLock,
      lineBarrier: nextLineBarrier,
      shadowCloak: nextShadowCloak,
      chosenOne: nextChosenOne,
      wards: nextWards,
    });

  // Game Master Mid-Match Drops every 10 full moves (ply 20, 40, 60...)
  if (
    matchCfg.cardsEnabled &&
    matchCfg.midMatchDrops &&
    !isOver &&
    nextPly > 0 &&
    nextPly % 20 === 0
  ) {
    const midDrops = generateMidMatchDrop(
      matchCfg.seed,
      nextPly,
      nextTraps,
      board,
      matchCfg.enabledCardIds
    );
    if (midDrops.length > 0) {
      droppedTiles = [...droppedTiles, ...midDrops];
      nextTraps = [...nextTraps, ...midDrops];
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
    wardBroken: checkStrippedExtraLife || triggeredEvent?.wardBroken ? true : undefined,
    bossTriggered: bossEvent?.kind,
  };

  const token = `${from}${to}${executed.promotion ? executed.promotion : ''}`;
  const prevBossEvents = state.bossEvents ?? [];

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
      bossState: nextBossState,
      bossEvents: bossEvent ? [bossEvent, ...prevBossEvents] : prevBossEvents,
      lastMove: { from, to },
      triggeredEvent,
      bossEvent,
      kills,
      droppedTiles,
      sound,
      isGameOver: isOver,
    },
  };
}

/**
 * Computes the resulting timeline after an undo action:
 * - Disabled in live P2P mode or at move 0
 * - Pops 2 plies in bot mode when it is currently the player's turn (and >= 2 plies exist)
 * - Pops 1 ply otherwise (local, link, or bot mode when player moved last)
 */
export function undoTimeline(
  timeline: Snapshot[],
  opts: { mode: GameMode; playerColor: Color; currentTurn: Color }
): { timeline: Snapshot[]; targetPly: number; didUndo: boolean } {
  const livePly = timeline.length - 1;
  if (opts.mode === 'p2p' || livePly <= 0) {
    return { timeline, targetPly: livePly, didUndo: false };
  }
  const stepsBack =
    opts.mode === 'bot' && opts.currentTurn === opts.playerColor && livePly >= 2 ? 2 : 1;
  const targetPly = Math.max(0, livePly - stepsBack);
  return {
    timeline: timeline.slice(0, targetPly + 1),
    targetPly,
    didUndo: true,
  };
}

/**
 * Deterministically replays a sequence of UCI/ward tokens from move 1 under a MatchConfig,
 * returning the complete scrubbable timeline if every move is legal.
 */
export function replayDuelTokens(
  tokens: string[],
  matchCfg: MatchConfig,
  opts: ApplyMoveOptions = {}
): { valid: boolean; timeline: Snapshot[]; isGameOver: boolean } {
  const initialTraps = matchCfg.cardsEnabled
    ? generateBoardTraps(matchCfg.seed, matchCfg.enabledCardIds, matchCfg.cardCount)
    : [];

  const initialBoss =
    matchCfg.mode === 'bot'
      ? createInitialBossState(matchCfg.botId, matchCfg.playerColor)
      : null;
  const builtTimeline: Snapshot[] = [makeInitialSnapshot(initialTraps, undefined, initialBoss)];

  for (const token of tokens) {
    if (typeof token !== 'string') {
      return { valid: false, timeline: builtTimeline, isGameOver: false };
    }
    const raw = token.startsWith('ward:') ? token.slice(5) : token;
    if (raw.length !== 4 && raw.length !== 5) {
      return { valid: false, timeline: builtTimeline, isGameOver: false };
    }
    const from = raw.slice(0, 2) as Square;
    const to = raw.slice(2, 4) as Square;
    const promo = raw.length === 5 ? (raw[4] as PieceSymbol) : undefined;
    const res = applyChaosMove(
      builtTimeline[builtTimeline.length - 1],
      from,
      to,
      promo,
      matchCfg,
      opts
    );
    if (!res.ok || !res.next) {
      return { valid: false, timeline: builtTimeline, isGameOver: false };
    }
    builtTimeline.push(extractSnapshot(res.next));
  }

  const latest = builtTimeline[builtTimeline.length - 1];
  const latestChess = new Chess(latest.fen);
  const isGameOver =
    latestChess.isGameOver() ||
    isChaosCheckmate(latestChess, {
      stasisLock: latest.stasisLock,
      lineBarrier: latest.lineBarrier,
      shadowCloak: latest.shadowCloak,
      chosenOne: latest.chosenOne,
      wards: latest.wards,
    });

  return { valid: true, timeline: builtTimeline, isGameOver };
}
