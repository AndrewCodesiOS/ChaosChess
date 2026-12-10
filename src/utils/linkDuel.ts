import { Chess, type Color, type Square } from 'chess.js';
import type { CardVisibility, TrapCardId } from '../types/chess';

export interface LinkDuelPayload {
  v: 1;
  moves: string[]; // UCI-like move tokens: e2e4 or e7e8q, or "ward:e4e5" for shield strike
  seed: string;
  cards: boolean;
  vis: CardVisibility;
  deck: TrapCardId[];
  count: number;
  drops?: boolean;
  hostColor: Color;
}

const LINK_SEATS_STORAGE_KEY = 'chaos_chess_link_seats_v1';
const MAX_STORED_SEATS = 50;

function toBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeDuelLink(payload: LinkDuelPayload, baseUrl?: string): string {
  const token = toBase64Url(JSON.stringify(payload));
  const resolvedBase =
    baseUrl ??
    (typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://chaoschess.local/');
  return `${resolvedBase}#duel=${token}`;
}

/**
 * Decodes a Link Duel payload from a URL hash, a full URL, a pasted chat message
 * containing `#duel=...`, or a raw base64url duel token.
 */
export function decodeDuelFromHash(input: string): LinkDuelPayload | null {
  if (!input || typeof input !== 'string') return null;

  const cleaned = input.replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!cleaned) return null;

  let rawToken: string | null = null;

  const duelIdx = cleaned.indexOf('duel=');
  if (duelIdx !== -1) {
    // Grab the base64url token immediately following duel= (stopping at &, whitespace, or punctuation)
    const after = cleaned.slice(duelIdx + 5);
    const match = after.match(/^([A-Za-z0-9_-]+)/);
    if (match) {
      rawToken = match[1];
    }
  } else {
    // Allow pasting a raw base64url token directly (whitespace stripped)
    const compact = cleaned.replace(/\s+/g, '');
    if (/^[A-Za-z0-9_-]{16,}$/.test(compact)) {
      rawToken = compact;
    }
  }

  if (!rawToken) return null;

  try {
    const parsed = JSON.parse(fromBase64Url(rawToken)) as LinkDuelPayload;
    if (
      parsed.v !== 1 ||
      !Array.isArray(parsed.moves) ||
      typeof parsed.seed !== 'string' ||
      (parsed.hostColor !== 'w' && parsed.hostColor !== 'b')
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Remembers which color belongs to this device for a given Link Duel seed so
 * neither player can accidentally move for their opponent.
 */
export function getStoredLinkSeat(seed: string): Color | null {
  if (typeof window === 'undefined' || !seed) return null;
  try {
    const raw = window.localStorage.getItem(LINK_SEATS_STORAGE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, unknown>;
    const val = map?.[seed];
    return val === 'w' || val === 'b' ? val : null;
  } catch {
    return null;
  }
}

export function saveStoredLinkSeat(seed: string, color: Color): void {
  if (typeof window === 'undefined' || !seed) return;
  try {
    const raw = window.localStorage.getItem(LINK_SEATS_STORAGE_KEY);
    const existing: Record<string, Color> = raw ? (JSON.parse(raw) as Record<string, Color>) : {};
    existing[seed] = color;
    const keys = Object.keys(existing);
    if (keys.length > MAX_STORED_SEATS) {
      const trimmed: Record<string, Color> = {};
      for (const k of keys.slice(keys.length - MAX_STORED_SEATS)) {
        trimmed[k] = existing[k];
      }
      window.localStorage.setItem(LINK_SEATS_STORAGE_KEY, JSON.stringify(trimmed));
    } else {
      window.localStorage.setItem(LINK_SEATS_STORAGE_KEY, JSON.stringify(existing));
    }
  } catch {
    // Ignore storage quota / private-mode restrictions
  }
}

/**
 * Verifies classic chess move history from move 1 so a tampered URL can never
 * inject illegal pieces or skip turns.
 */
export function verifyClassicMoves(uciMoves: string[]): { valid: boolean; chess: Chess } {
  const chess = new Chess();
  for (const token of uciMoves) {
    if (token.startsWith('ward:')) continue;
    const from = token.slice(0, 2) as Square;
    const to = token.slice(2, 4) as Square;
    const promotion = token.length === 5 ? token[4] : undefined;
    try {
      const res = chess.move({ from, to, promotion });
      if (!res) return { valid: false, chess: new Chess() };
    } catch {
      return { valid: false, chess: new Chess() };
    }
  }
  return { valid: true, chess };
}
