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

export function decodeDuelFromHash(hash: string): LinkDuelPayload | null {
  if (!hash || !hash.includes('duel=')) return null;
  try {
    const raw = hash.split('duel=')[1].split('&')[0];
    const parsed = JSON.parse(fromBase64Url(raw)) as LinkDuelPayload;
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
