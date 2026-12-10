import type { Color, PieceSymbol, Square } from 'chess.js';
import type { CardVisibility, TimeControlId, TrapCardId } from '../types/chess';

export type P2PMessage =
  | {
      type: 'init';
      hostColor: Color;
      seed: string;
      cardsEnabled: boolean;
      cardVisibility: CardVisibility;
      enabledCardIds: TrapCardId[];
      cardCount: number;
      midMatchDrops?: boolean;
      timeControl?: TimeControlId;
    }
  | {
      type: 'move';
      from: Square;
      to: Square;
      promotion?: PieceSymbol;
    }
  | {
      type: 'resign';
      color: Color;
    }
  | {
      type: 'rematch';
      seed: string;
    };

export type P2PConnectionStatus =
  | 'idle'
  | 'creating_offer'
  | 'awaiting_answer'
  | 'joining'
  | 'connecting'
  | 'connected'
  | 'disconnected';

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' },
  ],
};

const SQUARE_RE = /^[a-h][1-8]$/;
const PROMO_PIECES = new Set(['q', 'r', 'b', 'n']);

export function isValidP2PMessage(raw: unknown): raw is P2PMessage {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const msg = raw as Record<string, unknown>;
  if (msg.type === 'init') {
    return (
      (msg.hostColor === 'w' || msg.hostColor === 'b') &&
      typeof msg.seed === 'string' &&
      msg.seed.length > 0 &&
      typeof msg.cardsEnabled === 'boolean' &&
      (msg.cardVisibility === 'hidden' || msg.cardVisibility === 'revealed') &&
      Array.isArray(msg.enabledCardIds) &&
      typeof msg.cardCount === 'number'
    );
  }
  if (msg.type === 'move') {
    const validPromo =
      msg.promotion === undefined ||
      (typeof msg.promotion === 'string' && PROMO_PIECES.has(msg.promotion));
    return (
      typeof msg.from === 'string' &&
      SQUARE_RE.test(msg.from) &&
      typeof msg.to === 'string' &&
      SQUARE_RE.test(msg.to) &&
      validPromo
    );
  }
  if (msg.type === 'resign') {
    return msg.color === 'w' || msg.color === 'b';
  }
  if (msg.type === 'rematch') {
    return typeof msg.seed === 'string' && msg.seed.length > 0;
  }
  return false;
}

function encodeBase64UrlUtf8(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function decodeBase64UrlUtf8(b64: string): string {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const pad = norm.length % 4 === 0 ? '' : '='.repeat(4 - (norm.length % 4));
  const bin = atob(norm + pad);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeSignal(desc: RTCSessionDescriptionInit): string {
  return encodeBase64UrlUtf8(JSON.stringify({ t: desc.type, s: desc.sdp }));
}

function tryParseSignalToken(rawToken: string): RTCSessionDescriptionInit | null {
  const compact = rawToken
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/^CC-(?:INV|REP)-/i, '')
    .replace(/\s+/g, '');
  if (!compact || !/^[A-Za-z0-9+/_=-]+$/.test(compact)) return null;
  try {
    const parsed = JSON.parse(decodeBase64UrlUtf8(compact)) as {
      t?: RTCSdpType;
      s?: string;
    };
    if ((parsed.t === 'offer' || parsed.t === 'answer') && typeof parsed.s === 'string' && parsed.s.length > 0) {
      return { type: parsed.t, sdp: parsed.s };
    }
    return null;
  } catch {
    return null;
  }
}

export function decodeSignal(
  code: string,
  expectedType?: 'offer' | 'answer'
): RTCSessionDescriptionInit {
  const sanitized = (code ?? '').replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
  if (!sanitized) {
    throw new Error('Paste the full code first.');
  }

  // 1. Direct decode (handles wrapped newlines/spaces inside a copied code block)
  let decoded = tryParseSignalToken(sanitized);

  // 2. Fallback: extract a base64 JSON token (`eyJ...`) from surrounding chat text
  if (!decoded) {
    const jsonTokenMatch = sanitized.match(/eyJ[A-Za-z0-9+/_=\s-]+/);
    if (jsonTokenMatch) {
      decoded = tryParseSignalToken(jsonTokenMatch[0]);
    }
  }

  if (!decoded) {
    throw new Error(
      'Code looks incomplete or corrupted. Make sure you copied the entire code from start to finish.'
    );
  }

  if (expectedType && decoded.type !== expectedType) {
    if (expectedType === 'answer') {
      throw new Error(
        'That is an Invite code, not a Reply code. Paste the Reply code your friend sent back.'
      );
    }
    throw new Error(
      'That is a Reply code, not an Invite code. Paste the Invite code from the Host.'
    );
  }

  return decoded;
}

function waitForIceComplete(pc: RTCPeerConnection, timeoutMs = 5000): Promise<void> {
  if (pc.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    const timer = globalThis.setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onState);
      resolve();
    }, timeoutMs);
    const onState = () => {
      if (pc.iceGatheringState === 'complete') {
        globalThis.clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onState);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onState);
  });
}

/**
 * Serverless WebRTC Peer-to-Peer manager using manual SDP Offer/Answer exchange.
 * Zero backend servers, zero accounts, DTLS-encrypted DataChannel directly between browsers.
 */
export class ServerlessP2PClient {
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private onMessageCb: ((msg: P2PMessage) => void) | null = null;
  private onStatusCb: ((status: P2PConnectionStatus) => void) | null = null;

  public setHandlers(
    onMessage: (msg: P2PMessage) => void,
    onStatus: (status: P2PConnectionStatus) => void
  ): void {
    this.onMessageCb = onMessage;
    this.onStatusCb = onStatus;
  }

  private setupDataChannel(channel: RTCDataChannel): void {
    this.dc = channel;
    channel.onopen = () => {
      this.onStatusCb?.('connected');
    };
    channel.onclose = () => {
      this.onStatusCb?.('disconnected');
    };
    channel.onmessage = (event) => {
      try {
        const parsed: unknown = JSON.parse(String(event.data));
        if (isValidP2PMessage(parsed)) {
          this.onMessageCb?.(parsed);
        }
      } catch {
        // Ignore malformed payloads
      }
    };
  }

  private attachConnectionListeners(pc: RTCPeerConnection): void {
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        this.onStatusCb?.('disconnected');
      }
    };
    pc.oniceconnectionstatechange = () => {
      if (pc.iceConnectionState === 'failed') {
        this.onStatusCb?.('disconnected');
      }
    };
  }

  public async createHostOffer(): Promise<string> {
    this.close();
    this.onStatusCb?.('creating_offer');
    const pc = new RTCPeerConnection(ICE_CONFIG);
    this.pc = pc;
    this.attachConnectionListeners(pc);

    const channel = pc.createDataChannel('gambit-chess', { ordered: true });
    this.setupDataChannel(channel);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceComplete(pc);

    this.onStatusCb?.('awaiting_answer');
    if (!pc.localDescription) throw new Error('Failed to generate invite code.');
    return encodeSignal(pc.localDescription);
  }

  public async acceptGuestAnswer(answerCode: string): Promise<void> {
    if (!this.pc) {
      throw new Error(
        'Your host session was reset (the page may have reloaded). Tap "Create Invite Code" to start a fresh invite.'
      );
    }
    if (this.pc.signalingState && this.pc.signalingState !== 'have-local-offer') {
      throw new Error(
        'This invite is no longer waiting for a reply. Tap "Create Invite Code" to start a new match.'
      );
    }
    const answer = decodeSignal(answerCode, 'answer');
    this.onStatusCb?.('connecting');
    try {
      await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
    } catch {
      this.onStatusCb?.('awaiting_answer');
      throw new Error(
        'That Reply code matches a different or older Invite code. Send your latest Invite code and ask your friend to generate a fresh Reply.'
      );
    }
  }

  public async joinWithOffer(offerCode: string): Promise<string> {
    const offer = decodeSignal(offerCode, 'offer');
    this.close();
    this.onStatusCb?.('joining');
    const pc = new RTCPeerConnection(ICE_CONFIG);
    this.pc = pc;
    pc.ondatachannel = (event) => {
      this.setupDataChannel(event.channel);
    };
    this.attachConnectionListeners(pc);

    try {
      await pc.setRemoteDescription(new RTCSessionDescription(offer));
    } catch {
      this.close();
      this.onStatusCb?.('idle');
      throw new Error('Could not read that Invite code. Ask the Host to copy the full code again.');
    }

    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceComplete(pc);

    this.onStatusCb?.('connecting');
    if (!pc.localDescription) throw new Error('Failed to generate reply code.');
    return encodeSignal(pc.localDescription);
  }

  public send(msg: P2PMessage): boolean {
    if (!this.dc || this.dc.readyState !== 'open') return false;
    this.dc.send(JSON.stringify(msg));
    return true;
  }

  public close(): void {
    try {
      this.dc?.close();
    } catch {
      // ignore
    }
    try {
      this.pc?.close();
    } catch {
      // ignore
    }
    this.dc = null;
    this.pc = null;
  }
}
