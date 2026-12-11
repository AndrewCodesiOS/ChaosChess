import type { Color, PieceSymbol, Square } from 'chess.js';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type Firestore,
  type Timestamp,
} from 'firebase/firestore';
import { ALL_TILE_EFFECT_IDS } from '../engine/traps';
import type { CardVisibility, TileEffectId, TimeControlId } from '../types/chess';
import {
  OperationType,
  db,
  formatSafePlayerName,
  handleFirestoreError,
  isQuotaExceededError,
} from '../firebase';

// Blueprint-synchronized constants (verbatim match with firebase-blueprint.json & firestore.rules)
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 6;
export const ROOM_CODE_RE = /^[A-Z2-9]{6}$/;
export const SEED_RE = /^[a-zA-Z0-9_-]{1,32}$/;
export const SQUARE_RE = /^[a-h][1-8]$/;
export const MAX_PLAYER_NAME_LEN = 40;
export const MAX_LIVE_PLY = 600;
const VALID_TILE_SET = new Set<string>(ALL_TILE_EFFECT_IDS);
const VALID_TIME_CONTROLS = new Set<TimeControlId>(['untimed', '3+2', '5+0', '10+0']);

function requireDb(): Firestore {
  if (!db) {
    throw new Error(
      'Firebase is not configured yet. Add VITE_FIREBASE_API_KEY and VITE_FIREBASE_APP_ID in Settings → Secrets.'
    );
  }
  return db;
}

const ACTIVE_ROOM_STORAGE_KEY = 'chaos_chess_live_room_v1';

export type LiveRoomStatus = 'waiting' | 'active' | 'finished';

export interface LiveMatchDoc {
  roomCode: string;
  hostUid: string;
  hostName: string;
  hostColor: Color;
  guestUid: string;
  guestName: string;
  status: LiveRoomStatus;
  seed: string;
  cardsEnabled: boolean;
  cardVisibility: CardVisibility;
  enabledCardIds: TileEffectId[];
  cardCount: number;
  midMatchDrops: boolean;
  timeControl: TimeControlId;
  turn: Color;
  ply: number;
  lastMoveUci: string;
  resignedBy: '' | Color;
  winner: '' | Color | 'draw';
  drawOfferBy?: '' | Color;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface LiveMoveDoc {
  ply: number;
  byUid: string;
  color: Color;
  from: Square;
  to: Square;
  promotion: '' | PieceSymbol;
  nextTurn: Color;
  createdAt?: Timestamp;
}

export type LiveRematchStatus = 'pending' | 'accepted' | 'declined';

export interface LiveRematchDoc {
  status: LiveRematchStatus;
  requestedByUid: string;
  respondedByUid: string;
  nextRoomCode: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function generateRoomCode(): string {
  const bytes = new Uint8Array(ROOM_CODE_LENGTH);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let code = '';
  for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

/**
 * Accepts a raw 6-character code ("K7M2Q9"), formatted code ("K7M-2Q9"),
 * share URL ("https://.../#room=K7M2Q9"), or chat text containing a room code.
 */
export function normalizeRoomCode(rawInput: string): string | null {
  const trimmed = (rawInput ?? '').trim();
  if (!trimmed) return null;

  const hashMatch = trimmed.match(/[#?&]room=([A-Za-z2-9]{6})\b/i);
  if (hashMatch) {
    const candidate = hashMatch[1].toUpperCase();
    if (ROOM_CODE_RE.test(candidate)) return candidate;
  }

  const compact = trimmed.toUpperCase().replace(/[\s-]+/g, '');
  if (ROOM_CODE_RE.test(compact)) return compact;

  const tokenMatch = trimmed.toUpperCase().match(/\b([A-Z2-9]{6})\b/);
  if (tokenMatch && ROOM_CODE_RE.test(tokenMatch[1])) {
    return tokenMatch[1];
  }

  return null;
}

export function extractRoomCodeFromHash(hash: string): string | null {
  if (!hash) return null;
  const match = hash.match(/room=([A-Za-z2-9]{6})/i);
  if (!match) return null;
  const code = match[1].toUpperCase();
  return ROOM_CODE_RE.test(code) ? code : null;
}

export function buildRoomShareUrl(roomCode: string): string {
  if (typeof window === 'undefined') return `#room=${roomCode}`;
  return `${window.location.origin}${window.location.pathname}#room=${roomCode}`;
}

export function saveLastRoomCode(roomCode: string | null): void {
  try {
    if (!roomCode) {
      localStorage.removeItem(ACTIVE_ROOM_STORAGE_KEY);
    } else {
      localStorage.setItem(ACTIVE_ROOM_STORAGE_KEY, roomCode);
    }
  } catch {
    // ignore storage errors
  }
}

export function loadLastRoomCode(): string | null {
  try {
    const raw = localStorage.getItem(ACTIVE_ROOM_STORAGE_KEY);
    return raw && ROOM_CODE_RE.test(raw) ? raw : null;
  } catch {
    return null;
  }
}

function sanitizeCardIds(ids: TileEffectId[]): TileEffectId[] {
  const unique: TileEffectId[] = [];
  for (const id of ids) {
    if (VALID_TILE_SET.has(id) && !unique.includes(id) && unique.length < 12) {
      unique.push(id);
    }
  }
  return unique;
}

function sanitizeSeed(seed: string): string {
  const cleaned = seed.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
  return cleaned.length > 0 ? cleaned : `s${Date.now().toString(36)}`;
}

export interface CreateRoomParams {
  user: User;
  hostColor: Color;
  seed: string;
  cardsEnabled: boolean;
  cardVisibility: CardVisibility;
  enabledCardIds: TileEffectId[];
  cardCount: number;
  midMatchDrops: boolean;
  timeControl: TimeControlId;
}

export async function createLiveRoom(params: CreateRoomParams): Promise<{
  roomCode: string;
  match: LiveMatchDoc;
}> {
  const hostName = formatSafePlayerName(params.user).slice(0, MAX_PLAYER_NAME_LEN);
  const sanitizedCards = sanitizeCardIds(params.enabledCardIds);
  const safeCount = Math.min(12, Math.max(2, Math.round(params.cardCount)));
  const safeTimeControl: TimeControlId = VALID_TIME_CONTROLS.has(params.timeControl)
    ? params.timeControl
    : 'untimed';
  const safeSeed = sanitizeSeed(params.seed);

  const firestore = requireDb();

  for (let attempt = 0; attempt < 4; attempt++) {
    const roomCode = generateRoomCode();
    const path = `liveMatches/${roomCode}`;
    const ref = doc(firestore, 'liveMatches', roomCode);

    // Check availability before creating
    try {
      const existingSnap = await getDoc(ref);
      if (existingSnap.exists()) continue;
    } catch (err) {
      if (isQuotaExceededError(err)) {
        throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
      }
      // If an existing private match caused permission-denied on this random code, try another code
      continue;
    }

    const payload: LiveMatchDoc = {
      roomCode,
      hostUid: params.user.uid,
      hostName,
      hostColor: params.hostColor,
      guestUid: '',
      guestName: '',
      status: 'waiting',
      seed: safeSeed,
      cardsEnabled: Boolean(params.cardsEnabled),
      cardVisibility: params.cardVisibility === 'revealed' ? 'revealed' : 'hidden',
      enabledCardIds: sanitizedCards,
      cardCount: safeCount,
      midMatchDrops: Boolean(params.midMatchDrops),
      timeControl: safeTimeControl,
      turn: 'w',
      ply: 0,
      lastMoveUci: '',
      resignedBy: '',
      winner: '',
      drawOfferBy: '',
    };

    try {
      await setDoc(ref, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      saveLastRoomCode(roomCode);
      return { roomCode, match: payload };
    } catch (err) {
      if (isQuotaExceededError(err)) {
        throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
      }
      handleFirestoreError(err, OperationType.CREATE, path);
    }
  }

  throw new Error('Could not allocate a fresh room code. Please try again.');
}

export async function joinLiveRoom(
  rawCode: string,
  user: User
): Promise<{
  roomCode: string;
  myColor: Color;
  match: LiveMatchDoc;
}> {
  const roomCode = normalizeRoomCode(rawCode);
  if (!roomCode) {
    throw new Error('Enter a valid 6-character room code (for example, K7M2Q9).');
  }

  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);

  let snap;
  try {
    snap = await getDoc(ref);
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('permission')) {
      throw new Error('That room is already full or private.');
    }
    handleFirestoreError(err, OperationType.GET, path);
  }

  if (!snap.exists()) {
    throw new Error(`Room ${roomCode} was not found. Double-check the 6-character code.`);
  }

  const match = snap.data() as LiveMatchDoc;

  // Rejoining own room as Host
  if (match.hostUid === user.uid) {
    saveLastRoomCode(roomCode);
    return { roomCode, myColor: match.hostColor, match };
  }

  // Rejoining own room as Guest
  if (match.guestUid === user.uid) {
    const guestColor: Color = match.hostColor === 'w' ? 'b' : 'w';
    saveLastRoomCode(roomCode);
    return { roomCode, myColor: guestColor, match };
  }

  if (match.status !== 'waiting' || match.guestUid !== '') {
    throw new Error(`Room ${roomCode} is already in progress or finished.`);
  }

  const guestName = formatSafePlayerName(user).slice(0, MAX_PLAYER_NAME_LEN);
  try {
    await updateDoc(ref, {
      guestUid: user.uid,
      guestName,
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }

  const guestColor: Color = match.hostColor === 'w' ? 'b' : 'w';
  saveLastRoomCode(roomCode);
  return {
    roomCode,
    myColor: guestColor,
    match: {
      ...match,
      guestUid: user.uid,
      guestName,
      status: 'active',
    },
  };
}

export async function commitLiveMove(params: {
  roomCode: string;
  user: User;
  ply: number;
  color: Color;
  from: Square;
  to: Square;
  promotion?: PieceSymbol;
  nextTurn: Color;
  isGameOver: boolean;
  winner: '' | Color | 'draw';
}): Promise<void> {
  if (!ROOM_CODE_RE.test(params.roomCode)) {
    throw new Error('Invalid room code.');
  }
  if (!SQUARE_RE.test(params.from) || !SQUARE_RE.test(params.to)) {
    throw new Error('Invalid move coordinates.');
  }
  if (params.ply < 1 || params.ply > MAX_LIVE_PLY) {
    throw new Error('Move ply out of range.');
  }

  const promo = params.promotion ?? '';
  const lastMoveUci = `${params.from}${params.to}${promo}`;
  const status: LiveRoomStatus = params.isGameOver ? 'finished' : 'active';
  const winner: '' | Color | 'draw' = params.isGameOver ? params.winner || 'draw' : '';

  const firestore = requireDb();
  const matchRef = doc(firestore, 'liveMatches', params.roomCode);
  const moveRef = doc(firestore, 'liveMatches', params.roomCode, 'moves', String(params.ply));
  const path = `liveMatches/${params.roomCode}/moves/${params.ply}`;

  const batch = writeBatch(firestore);
  batch.set(moveRef, {
    ply: params.ply,
    byUid: params.user.uid,
    color: params.color,
    from: params.from,
    to: params.to,
    promotion: promo,
    nextTurn: params.nextTurn,
    createdAt: serverTimestamp(),
  });
  batch.update(matchRef, {
    ply: params.ply,
    turn: params.nextTurn,
    lastMoveUci,
    status,
    winner,
    drawOfferBy: '',
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function resignLiveMatch(
  roomCode: string,
  resigningColor: Color
): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      status: 'finished',
      resignedBy: resigningColor,
      winner: resigningColor === 'w' ? 'b' : 'w',
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function flagLiveMatchTimeout(
  roomCode: string,
  flaggedColor: Color
): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      status: 'finished',
      winner: flaggedColor === 'w' ? 'b' : 'w',
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function offerLiveDraw(roomCode: string, offeringColor: Color): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      drawOfferBy: offeringColor,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function clearLiveDrawOffer(roomCode: string): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function acceptLiveDraw(roomCode: string): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      status: 'finished',
      winner: 'draw',
      drawOfferBy: '',
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function cancelWaitingRoom(roomCode: string): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${roomCode}`;
  const ref = doc(firestore, 'liveMatches', roomCode);
  try {
    await updateDoc(ref, {
      status: 'finished',
      updatedAt: serverTimestamp(),
    });
    saveLastRoomCode(null);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function requestLiveRematch(params: {
  prevRoomCode: string;
  user: User;
}): Promise<{ existingOfferByOpponent: boolean }> {
  const firestore = requireDb();
  const path = `liveMatches/${params.prevRoomCode}/rematches/next`;
  const rematchRef = doc(firestore, 'liveMatches', params.prevRoomCode, 'rematches', 'next');

  try {
    const existingSnap = await getDoc(rematchRef);
    if (existingSnap.exists()) {
      const existing = existingSnap.data() as LiveRematchDoc;
      if (existing.status === 'pending' && existing.requestedByUid !== params.user.uid) {
        return { existingOfferByOpponent: true };
      }
      return { existingOfferByOpponent: false };
    }
  } catch {
    // proceed to create
  }

  try {
    await setDoc(rematchRef, {
      status: 'pending',
      requestedByUid: params.user.uid,
      respondedByUid: '',
      nextRoomCode: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { existingOfferByOpponent: false };
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    // Simultaneous click race: check if opponent just created a pending offer
    try {
      const raceSnap = await getDoc(rematchRef);
      if (raceSnap.exists()) {
        const raceData = raceSnap.data() as LiveRematchDoc;
        if (raceData.status === 'pending' && raceData.requestedByUid !== params.user.uid) {
          return { existingOfferByOpponent: true };
        }
      }
    } catch {
      // fall through
    }
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function declineLiveRematch(params: {
  prevRoomCode: string;
  user: User;
}): Promise<void> {
  const firestore = requireDb();
  const path = `liveMatches/${params.prevRoomCode}/rematches/next`;
  const rematchRef = doc(firestore, 'liveMatches', params.prevRoomCode, 'rematches', 'next');

  try {
    await updateDoc(rematchRef, {
      status: 'declined',
      respondedByUid: params.user.uid,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    if (isQuotaExceededError(err)) {
      throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
    }
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function acceptLiveRematch(params: {
  prevRoomCode: string;
  prevMatch: LiveMatchDoc;
  user: User;
  newSeed: string;
}): Promise<{ nextRoomCode: string; nextMatch: LiveMatchDoc }> {
  const hostName = formatSafePlayerName(params.user).slice(0, MAX_PLAYER_NAME_LEN);
  // Swap colors from previous game for fairness
  const wasPrevHost = params.prevMatch.hostUid === params.user.uid;
  const prevMyColor: Color = wasPrevHost
    ? params.prevMatch.hostColor
    : params.prevMatch.hostColor === 'w'
      ? 'b'
      : 'w';
  const nextHostColor: Color = prevMyColor === 'w' ? 'b' : 'w';
  const safeSeed = sanitizeSeed(params.newSeed);

  const firestore = requireDb();

  for (let attempt = 0; attempt < 4; attempt++) {
    const nextRoomCode = generateRoomCode();
    if (nextRoomCode === params.prevRoomCode) continue;

    const nextMatchRef = doc(firestore, 'liveMatches', nextRoomCode);
    try {
      const existingSnap = await getDoc(nextMatchRef);
      if (existingSnap.exists()) continue;
    } catch {
      continue;
    }

    const nextMatch: LiveMatchDoc = {
      roomCode: nextRoomCode,
      hostUid: params.user.uid,
      hostName,
      hostColor: nextHostColor,
      guestUid: '',
      guestName: '',
      status: 'waiting',
      seed: safeSeed,
      cardsEnabled: params.prevMatch.cardsEnabled,
      cardVisibility: params.prevMatch.cardVisibility,
      enabledCardIds: sanitizeCardIds(params.prevMatch.enabledCardIds),
      cardCount: Math.min(12, Math.max(2, params.prevMatch.cardCount)),
      midMatchDrops: params.prevMatch.midMatchDrops,
      timeControl: params.prevMatch.timeControl,
      turn: 'w',
      ply: 0,
      lastMoveUci: '',
      resignedBy: '',
      winner: '',
      drawOfferBy: '',
    };

    const rematchRef = doc(firestore, 'liveMatches', params.prevRoomCode, 'rematches', 'next');
    const batch = writeBatch(firestore);
    batch.set(nextMatchRef, {
      ...nextMatch,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(rematchRef, {
      status: 'accepted',
      respondedByUid: params.user.uid,
      nextRoomCode,
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      saveLastRoomCode(nextRoomCode);
      return { nextRoomCode, nextMatch };
    } catch (err) {
      if (isQuotaExceededError(err)) {
        throw new Error('Daily Firebase quota exceeded. Quota resets at midnight Pacific.');
      }
      handleFirestoreError(err, OperationType.WRITE, `liveMatches/${params.prevRoomCode}/rematches/next`);
    }
  }

  throw new Error('Could not create rematch room. Please try again.');
}

export function subscribeToLiveMatch(params: {
  roomCode: string;
  uid: string;
  onMatch: (match: LiveMatchDoc) => void;
  onMoves: (moves: LiveMoveDoc[]) => void;
  onRematch: (rematch: LiveRematchDoc) => void;
  onError: (err: Error) => void;
}): () => void {
  const { roomCode, uid, onMatch, onMoves, onRematch, onError } = params;
  if (!db) {
    onError(new Error('Firebase is not configured yet.'));
    return () => {};
  }
  const firestore = db;
  const matchPath = `liveMatches/${roomCode}`;
  const movesPath = `liveMatches/${roomCode}/moves`;
  const rematchPath = `liveMatches/${roomCode}/rematches/next`;

  let unsubMoves: (() => void) | null = null;
  let unsubRematch: (() => void) | null = null;

  const ensureMovesSub = () => {
    if (unsubMoves) return;
    const movesQ = query(
      collection(firestore, 'liveMatches', roomCode, 'moves'),
      orderBy('ply', 'asc'),
      limit(MAX_LIVE_PLY)
    );
    unsubMoves = onSnapshot(
      movesQ,
      (snap) => {
        const list: LiveMoveDoc[] = [];
        snap.forEach((docSnap) => {
          list.push(docSnap.data() as LiveMoveDoc);
        });
        onMoves(list);
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.LIST, movesPath);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  };

  const ensureRematchSub = () => {
    if (unsubRematch) return;
    unsubRematch = onSnapshot(
      doc(firestore, 'liveMatches', roomCode, 'rematches', 'next'),
      (snap) => {
        if (snap.exists()) {
          onRematch(snap.data() as LiveRematchDoc);
        }
      },
      (error) => {
        try {
          handleFirestoreError(error, OperationType.GET, rematchPath);
        } catch (wrapped) {
          onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
        }
      }
    );
  };

  const unsubMatch = onSnapshot(
    doc(firestore, 'liveMatches', roomCode),
    (snap) => {
      if (!snap.exists()) return;
      const data = snap.data() as LiveMatchDoc;
      onMatch(data);
      const isParticipant = data.hostUid === uid || data.guestUid === uid;
      if (isParticipant && (data.status === 'active' || data.status === 'finished')) {
        ensureMovesSub();
      }
      if (isParticipant && data.status === 'finished' && data.guestUid !== '') {
        ensureRematchSub();
      }
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, matchPath);
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );

  return () => {
    unsubMatch();
    unsubMoves?.();
    unsubRematch?.();
  };
}
