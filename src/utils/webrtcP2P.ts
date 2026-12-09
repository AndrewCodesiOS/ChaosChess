import type { Color, PieceSymbol, Square } from 'chess.js';
import type { CardVisibility, TrapCardId } from '../types/chess';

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

export type P2PConnectionStatus = 'idle' | 'creating_offer' | 'awaiting_answer' | 'joining' | 'connected' | 'disconnected';

const ICE_CONFIG: RTCConfiguration = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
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

export function encodeSignal(desc: RTCSessionDescriptionInit): string {
  return btoa(JSON.stringify({ t: desc.type, s: desc.sdp }))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function decodeSignal(code: string): RTCSessionDescriptionInit {
  const cleaned = code.trim().replace(/-/g, '+').replace(/_/g, '/');
  const pad = cleaned.length % 4 === 0 ? '' : '='.repeat(4 - (cleaned.length % 4));
  const parsed = JSON.parse(atob(cleaned + pad)) as { t: RTCSdpType; s: string };
  if (!parsed.t || !parsed.s) {
    throw new Error('Invalid invite code format');
  }
  return { type: parsed.t, sdp: parsed.s };
}

function waitForIceComplete(pc: RTCPeerConnection, timeoutMs = 4000): Promise<void> {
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

  public async createHostOffer(): Promise<string> {
    this.close();
    this.onStatusCb?.('creating_offer');
    const pc = new RTCPeerConnection(ICE_CONFIG);
    this.pc = pc;
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        this.onStatusCb?.('disconnected');
      }
    };

    const channel = pc.createDataChannel('gambit-chess', { ordered: true });
    this.setupDataChannel(channel);

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceComplete(pc);

    this.onStatusCb?.('awaiting_answer');
    if (!pc.localDescription) throw new Error('Failed to generate offer');
    return encodeSignal(pc.localDescription);
  }

  public async acceptGuestAnswer(answerCode: string): Promise<void> {
    if (!this.pc) throw new Error('No active host session');
    const answer = decodeSignal(answerCode);
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
  }

  public async joinWithOffer(offerCode: string): Promise<string> {
    this.close();
    this.onStatusCb?.('joining');
    const pc = new RTCPeerConnection(ICE_CONFIG);
    this.pc = pc;
    pc.ondatachannel = (event) => {
      this.setupDataChannel(event.channel);
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'disconnected' || pc.connectionState === 'failed') {
        this.onStatusCb?.('disconnected');
      }
    };

    const offer = decodeSignal(offerCode);
    await pc.setRemoteDescription(new RTCSessionDescription(offer));
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceComplete(pc);

    if (!pc.localDescription) throw new Error('Failed to generate answer');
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
