import { Chess, type Color, type Square } from 'chess.js';
import { afterEach, describe, expect, it } from 'vitest';
import {
  applyChaosMove,
  extractSnapshot,
  makeInitialSnapshot,
  replayDuelTokens,
} from '../engine/matchRules';
import { ALL_TILE_EFFECT_IDS, generateBoardTraps } from '../engine/traps';
import type { MatchConfig, Snapshot } from '../types/chess';
import { decodeDuelFromHash, encodeDuelLink, type LinkDuelPayload } from '../utils/linkDuel';
import {
  ServerlessP2PClient,
  decodeSignal,
  encodeSignal,
  isValidP2PMessage,
  type P2PConnectionStatus,
  type P2PMessage,
} from '../utils/webrtcP2P';

const DETERMINISTIC_OPTS = {
  pickKillStyle: () => 'topple_fade' as const,
  now: () => 1700000002000,
};

// Lightweight in-memory mock WebRTC pair to test ServerlessP2PClient end-to-end without network
class MockDataChannel {
  public readyState: RTCDataChannelState = 'connecting';
  public onopen: (() => void) | null = null;
  public onclose: (() => void) | null = null;
  public onmessage: ((ev: { data: string }) => void) | null = null;
  public peer: MockDataChannel | null = null;

  public send(data: string): void {
    if (this.readyState !== 'open') throw new Error('Channel not open');
    this.peer?.onmessage?.({ data });
  }

  public close(): void {
    this.readyState = 'closed';
    this.onclose?.();
  }
}

class MockPeerConnection {
  public static instances: MockPeerConnection[] = [];
  public iceGatheringState: RTCIceGatheringState = 'complete';
  public connectionState: RTCPeerConnectionState = 'new';
  public localDescription: RTCSessionDescriptionInit | null = null;
  public remoteDescription: RTCSessionDescriptionInit | null = null;
  public ondatachannel: ((ev: { channel: MockDataChannel }) => void) | null = null;
  public onconnectionstatechange: (() => void) | null = null;
  public channel: MockDataChannel | null = null;

  constructor() {
    MockPeerConnection.instances.push(this);
  }

  public createDataChannel(): MockDataChannel {
    this.channel = new MockDataChannel();
    return this.channel;
  }

  public async createOffer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'offer', sdp: 'v=0\r\no=- 1 2 IN IP4 127.0.0.1\r\ns=ChaosChessOffer\r\n' };
  }

  public async createAnswer(): Promise<RTCSessionDescriptionInit> {
    return { type: 'answer', sdp: 'v=0\r\no=- 3 4 IN IP4 127.0.0.1\r\ns=ChaosChessAnswer\r\n' };
  }

  public async setLocalDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.localDescription = desc;
  }

  public async setRemoteDescription(desc: RTCSessionDescriptionInit): Promise<void> {
    this.remoteDescription = desc;
  }

  public addEventListener(): void {}
  public removeEventListener(): void {}
  public close(): void {
    this.connectionState = 'closed';
  }
}

describe('Multiplayer synchronization (Link Duel & WebRTC P2P)', () => {
  const originalRTCPeerConnection = globalThis.RTCPeerConnection;
  const originalRTCSessionDescription = globalThis.RTCSessionDescription;

  afterEach(() => {
    MockPeerConnection.instances = [];
    if (originalRTCPeerConnection) {
      globalThis.RTCPeerConnection = originalRTCPeerConnection;
    } else {
      delete (globalThis as Record<string, unknown>).RTCPeerConnection;
    }
    if (originalRTCSessionDescription) {
      globalThis.RTCSessionDescription = originalRTCSessionDescription;
    } else {
      delete (globalThis as Record<string, unknown>).RTCSessionDescription;
    }
  });

  describe('Link Duel encoding, verification & replay convergence', () => {
    it('roundtrips a Chaos Link Duel URL and converges sender & receiver to identical game state', () => {
      const cfg: MatchConfig = {
        mode: 'link',
        botId: 'club-1200',
        playerColor: 'w',
        autoFlipLocal: false,
        cardsEnabled: true,
        cardVisibility: 'hidden',
        enabledCardIds: ['aegis_ward', 'poison_curse', 'reinforce', 'shadow_cloak'],
        cardCount: 8,
        midMatchDrops: true,
        timeControl: 'untimed',
        seed: 'SYNC42',
      };

      const initialTraps = generateBoardTraps(cfg.seed, cfg.enabledCardIds, cfg.cardCount);
      let senderSnap: Snapshot = makeInitialSnapshot(initialTraps);

      // Sender plays 4 moves
      const moves: Array<[Square, Square]> = [
        ['d2', 'd4'],
        ['d7', 'd5'],
        ['c2', 'c4'],
        ['e7', 'e6'],
      ];
      for (const [from, to] of moves) {
        const res = applyChaosMove(senderSnap, from, to, undefined, cfg, DETERMINISTIC_OPTS);
        expect(res.ok).toBe(true);
        senderSnap = extractSnapshot(res.next!);
      }

      const payload: LinkDuelPayload = {
        v: 1,
        moves: senderSnap.uciTokens,
        seed: cfg.seed,
        cards: cfg.cardsEnabled,
        vis: cfg.cardVisibility,
        deck: cfg.enabledCardIds,
        count: cfg.cardCount,
        drops: cfg.midMatchDrops,
        hostColor: cfg.playerColor,
      };

      const url = encodeDuelLink(payload, 'https://chaoschess.app/');
      expect(url).toContain('#duel=');

      const hash = url.slice(url.indexOf('#'));
      const decoded = decodeDuelFromHash(hash);
      expect(decoded).toEqual(payload);

      const receiverReplay = replayDuelTokens(decoded!.moves, cfg, DETERMINISTIC_OPTS);
      expect(receiverReplay.valid).toBe(true);
      const receiverSnap = receiverReplay.timeline[receiverReplay.timeline.length - 1];

      expect(receiverSnap.fen).toBe(senderSnap.fen);
      expect(receiverSnap.traps).toEqual(senderSnap.traps);
      expect(receiverSnap.wards).toEqual(senderSnap.wards);
      expect(receiverSnap.poisonedPieces).toEqual(senderSnap.poisonedPieces);
      expect(receiverSnap.moves).toEqual(senderSnap.moves);
    });

    it('rejects tampered Link Duel move histories and malformed hashes', () => {
      expect(decodeDuelFromHash('')).toBeNull();
      expect(decodeDuelFromHash('#duel=!!!not-valid-base64!!!')).toBeNull();

      const badVersionUrl = encodeDuelLink(
        {
          v: 99 as 1,
          moves: ['e2e4'],
          seed: 'BAD1',
          cards: false,
          vis: 'hidden',
          deck: [],
          count: 4,
          hostColor: 'w',
        },
        'https://chaoschess.app/'
      );
      expect(decodeDuelFromHash(badVersionUrl.slice(badVersionUrl.indexOf('#')))).toBeNull();

      // Tampered illegal move (White tries to teleport King from e1 to e5)
      const cfg: MatchConfig = {
        mode: 'link',
        botId: 'club-1200',
        playerColor: 'w',
        autoFlipLocal: false,
        cardsEnabled: false,
        cardVisibility: 'hidden',
        enabledCardIds: [...ALL_TILE_EFFECT_IDS],
        cardCount: 4,
        midMatchDrops: false,
        timeControl: 'untimed',
        seed: 'TAMPER',
      };
      const tampered = replayDuelTokens(['e2e4', 'e7e5', 'e1e5'], cfg, DETERMINISTIC_OPTS);
      expect(tampered.valid).toBe(false);
    });

    it('extracts Link Duel payloads from full URLs, chat messages, and raw tokens', () => {
      const payload: LinkDuelPayload = {
        v: 1,
        moves: ['e2e4'],
        seed: 'MSG99',
        cards: true,
        vis: 'hidden',
        deck: ['aegis_ward'],
        count: 4,
        hostColor: 'w',
      };
      const url = encodeDuelLink(payload, 'https://chaoschess.app/');
      const rawToken = url.split('#duel=')[1];
      const chatBubble = `Move 1 played (e4). Tap to reply:\n${url}\nLet me know!`;

      expect(decodeDuelFromHash(url)).toEqual(payload);
      expect(decodeDuelFromHash(chatBubble)).toEqual(payload);
      expect(decodeDuelFromHash(rawToken)).toEqual(payload);
    });
  });

  describe('WebRTC P2P signaling, message validation & Host/Guest convergence', () => {
    it('encodes and decodes SDP offer/answer strings even with line breaks or chat wrappers and validates offer vs answer', () => {
      const desc: RTCSessionDescriptionInit = {
        type: 'offer',
        sdp: 'v=0\r\no=- 999 2 IN IP4 127.0.0.1\r\na=ice-ufrag:test+1/2\r\n',
      };
      const encoded = encodeSignal(desc);
      expect(encoded).not.toMatch(/[+/=]/);
      expect(decodeSignal(`  ${encoded}  `, 'offer')).toEqual(desc);

      // Wrapped across SMS/iMessage lines with zero-width characters & chat prefix
      const wrapped = `Here is my code:\n${encoded.slice(0, 20)}\n ${encoded.slice(20, 45)}\u200B\r\n${encoded.slice(45)}`;
      expect(decodeSignal(wrapped, 'offer')).toEqual(desc);

      // Mismatched type gives a clear error
      expect(() => decodeSignal(encoded, 'answer')).toThrow(/Invite code, not a Reply code/i);
      expect(() => decodeSignal('not-valid-json')).toThrow();
    });

    it('validates incoming P2P protocol messages strictly', () => {
      expect(
        isValidP2PMessage({
          type: 'init',
          hostColor: 'w',
          seed: 'ABC123',
          cardsEnabled: true,
          cardVisibility: 'hidden',
          enabledCardIds: ['aegis_ward'],
          cardCount: 6,
        })
      ).toBe(true);
      expect(isValidP2PMessage({ type: 'move', from: 'e2', to: 'e4' })).toBe(true);
      expect(isValidP2PMessage({ type: 'move', from: 'a7', to: 'a8', promotion: 'q' })).toBe(true);
      expect(isValidP2PMessage({ type: 'resign', color: 'b' })).toBe(true);
      expect(isValidP2PMessage({ type: 'rematch', seed: 'NEW999' })).toBe(true);

      // Invalid payloads rejected
      expect(isValidP2PMessage(null)).toBe(false);
      expect(isValidP2PMessage({ type: 'move', from: 'z9', to: 'e4' })).toBe(false);
      expect(isValidP2PMessage({ type: 'move', from: 'a7', to: 'a8', promotion: 'k' })).toBe(false);
      expect(isValidP2PMessage({ type: 'init', hostColor: 'x', seed: '' })).toBe(false);
      expect(isValidP2PMessage({ type: 'unknown' })).toBe(false);
    });

    it('synchronizes a complete Host <-> Guest Chaos match including init, moves, resign, and rematch', async () => {
      (globalThis as Record<string, unknown>).RTCPeerConnection = MockPeerConnection;
      (globalThis as Record<string, unknown>).RTCSessionDescription = class {
        public type: RTCSdpType;
        public sdp: string;
        constructor(init: RTCSessionDescriptionInit) {
          this.type = init.type;
          this.sdp = init.sdp ?? '';
        }
      };

      interface PeerState {
        cfg: MatchConfig | null;
        snap: Snapshot | null;
        myColor: Color;
        resignedBy: Color | null;
        status: P2PConnectionStatus;
      }

      const hostClient = new ServerlessP2PClient();
      const guestClient = new ServerlessP2PClient();

      const hostState: PeerState = { cfg: null, snap: null, myColor: 'w', resignedBy: null, status: 'idle' };
      const guestState: PeerState = { cfg: null, snap: null, myColor: 'b', resignedBy: null, status: 'idle' };

      const startPeerMatch = (peer: PeerState, cfg: MatchConfig) => {
        peer.cfg = cfg;
        const traps = cfg.cardsEnabled
          ? generateBoardTraps(cfg.seed, cfg.enabledCardIds, cfg.cardCount)
          : [];
        peer.snap = makeInitialSnapshot(traps);
        peer.resignedBy = null;
      };

      const handlePeerMessage = (peer: PeerState, msg: P2PMessage) => {
        if (msg.type === 'init') {
          const guestColor: Color = msg.hostColor === 'w' ? 'b' : 'w';
          peer.myColor = guestColor;
          startPeerMatch(peer, {
            mode: 'p2p',
            botId: 'club-1200',
            playerColor: guestColor,
            autoFlipLocal: false,
            cardsEnabled: msg.cardsEnabled,
            cardVisibility: msg.cardVisibility,
            enabledCardIds: msg.enabledCardIds,
            cardCount: msg.cardCount,
            midMatchDrops: Boolean(msg.midMatchDrops),
            timeControl: 'untimed',
            seed: msg.seed,
          });
        } else if (msg.type === 'move' && peer.snap && peer.cfg) {
          const res = applyChaosMove(
            peer.snap,
            msg.from,
            msg.to,
            msg.promotion,
            peer.cfg,
            DETERMINISTIC_OPTS
          );
          expect(res.ok).toBe(true);
          peer.snap = extractSnapshot(res.next!);
        } else if (msg.type === 'resign') {
          peer.resignedBy = msg.color;
        } else if (msg.type === 'rematch' && peer.cfg) {
          startPeerMatch(peer, { ...peer.cfg, seed: msg.seed });
        }
      };

      hostClient.setHandlers(
        (msg) => handlePeerMessage(hostState, msg),
        (status) => {
          hostState.status = status;
        }
      );
      guestClient.setHandlers(
        (msg) => handlePeerMessage(guestState, msg),
        (status) => {
          guestState.status = status;
        }
      );

      // 1. SDP Offer/Answer handshake
      const offerCode = await hostClient.createHostOffer();
      expect(hostState.status).toBe('awaiting_answer');
      const answerCode = await guestClient.joinWithOffer(offerCode);
      await hostClient.acceptGuestAnswer(answerCode);

      // Connect the two mock data channels
      const [hostPc, guestPc] = MockPeerConnection.instances;
      const hostChannel = hostPc.channel!;
      const guestChannel = new MockDataChannel();
      hostChannel.peer = guestChannel;
      guestChannel.peer = hostChannel;
      guestPc.ondatachannel?.({ channel: guestChannel });

      hostChannel.readyState = 'open';
      guestChannel.readyState = 'open';
      hostChannel.onopen?.();
      guestChannel.onopen?.();

      expect(hostState.status).toBe('connected');
      expect(guestState.status).toBe('connected');

      // 2. Host sends match init
      const hostCfg: MatchConfig = {
        mode: 'p2p',
        botId: 'club-1200',
        playerColor: 'w',
        autoFlipLocal: false,
        cardsEnabled: true,
        cardVisibility: 'hidden',
        enabledCardIds: ['aegis_ward', 'shadow_cloak', 'poison_curse', 'reinforce'],
        cardCount: 8,
        midMatchDrops: false,
        timeControl: 'untimed',
        seed: 'P2PSEED',
      };
      startPeerMatch(hostState, hostCfg);
      expect(
        hostClient.send({
          type: 'init',
          hostColor: hostCfg.playerColor,
          seed: hostCfg.seed,
          cardsEnabled: hostCfg.cardsEnabled,
          cardVisibility: hostCfg.cardVisibility,
          enabledCardIds: hostCfg.enabledCardIds,
          cardCount: hostCfg.cardCount,
          midMatchDrops: hostCfg.midMatchDrops,
        })
      ).toBe(true);

      // Guest received identical initial traps & board
      expect(guestState.myColor).toBe('b');
      expect(guestState.snap?.traps).toEqual(hostState.snap?.traps);
      expect(guestState.snap?.fen).toBe(hostState.snap?.fen);

      // 3. Alternating synchronized moves (Host=White, Guest=Black)
      const playTurn = (
        moverState: PeerState,
        moverClient: ServerlessP2PClient,
        from: Square,
        to: Square
      ) => {
        const res = applyChaosMove(
          moverState.snap!,
          from,
          to,
          undefined,
          moverState.cfg!,
          DETERMINISTIC_OPTS
        );
        expect(res.ok).toBe(true);
        moverState.snap = extractSnapshot(res.next!);
        expect(moverClient.send({ type: 'move', from, to })).toBe(true);
      };

      playTurn(hostState, hostClient, 'e2', 'e4');
      expect(guestState.snap?.fen).toBe(hostState.snap?.fen);

      playTurn(guestState, guestClient, 'e7', 'e5');
      expect(hostState.snap?.fen).toBe(guestState.snap?.fen);

      playTurn(hostState, hostClient, 'g1', 'f3');
      expect(guestState.snap?.fen).toBe(hostState.snap?.fen);
      expect(guestState.snap?.traps).toEqual(hostState.snap?.traps);
      expect(guestState.snap?.wards).toEqual(hostState.snap?.wards);
      expect(guestState.snap?.poisonedPieces).toEqual(hostState.snap?.poisonedPieces);

      // 4. Malformed message injected on the wire is safely ignored without corrupting state
      const fenBeforeNoise = guestState.snap!.fen;
      guestChannel.onmessage?.({ data: JSON.stringify({ type: 'move', from: 'bad', to: 'sq' }) });
      guestChannel.onmessage?.({ data: '{invalid json' });
      expect(guestState.snap!.fen).toBe(fenBeforeNoise);

      // 5. Resign sync
      hostClient.send({ type: 'resign', color: 'w' });
      expect(guestState.resignedBy).toBe('w');

      // 6. Rematch sync with fresh deterministic seed
      const rematchSeed = 'REMATCH2';
      startPeerMatch(hostState, { ...hostCfg, seed: rematchSeed });
      hostClient.send({ type: 'rematch', seed: rematchSeed });
      expect(guestState.resignedBy).toBeNull();
      expect(guestState.snap?.fen).toBe(new Chess().fen());
      expect(guestState.snap?.traps).toEqual(hostState.snap?.traps);

      hostClient.close();
      guestClient.close();
    });
  });
});
