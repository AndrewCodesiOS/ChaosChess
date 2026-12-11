import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ALL_TILE_EFFECT_IDS } from '../engine/traps';
import {
  ROOM_CODE_RE,
  extractRoomCodeFromHash,
  generateRoomCode,
  normalizeRoomCode,
} from '../utils/firebaseLiveMatch';

const rulesSource = readFileSync(resolve(process.cwd(), 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(
  readFileSync(resolve(process.cwd(), 'firebase-blueprint.json'), 'utf8')
) as {
  entities: Record<string, { required?: string[]; properties: Record<string, unknown> }>;
  firestore: Record<string, unknown>;
};

describe('Firebase Live Match room code & blueprint invariants', () => {
  it('generates valid 6-character room codes without ambiguous characters', () => {
    for (let i = 0; i < 40; i++) {
      const code = generateRoomCode();
      expect(code).toMatch(ROOM_CODE_RE);
      expect(code).not.toMatch(/[01IO]/);
    }
  });

  it('normalizes raw codes, dashed codes, share URLs, and chat messages', () => {
    expect(normalizeRoomCode('k7m2q9')).toBe('K7M2Q9');
    expect(normalizeRoomCode('k7m-2q9')).toBe('K7M2Q9');
    expect(normalizeRoomCode('https://example.app/#room=k7m2q9')).toBe('K7M2Q9');
    expect(normalizeRoomCode('Join my Chessaos room K7M2Q9 now!')).toBe('K7M2Q9');
    expect(normalizeRoomCode('invalid')).toBeNull();
    expect(normalizeRoomCode('000000')).toBeNull();
    expect(extractRoomCodeFromHash('#room=k7m2q9')).toBe('K7M2Q9');
  });

  it('keeps firestore.rules hardened against all Eight Pillars and Dirty Dozen invariants', () => {
    // Pillar 0: Global default-deny safety net
    expect(rulesSource).toContain("rules_version = '2';");
    expect(rulesSource).toContain('match /{document=**}');
    expect(rulesSource).toContain('allow read, write: if false;');

    // Pillar 2 & 3: Blueprint validation + Path ID hardening
    expect(rulesSource).toContain('function isValidLiveMatch(data, roomCode)');
    expect(rulesSource).toContain('function isValidLiveMove(data, moveId)');
    expect(rulesSource).toContain('function isValidRoomCode(code)');
    expect(rulesSource).toContain("code.matches('^[A-Z2-9]{6}$')");

    // Pillar 4 & 5: Action-based affectedKeys allowlists + bounded card IDs
    expect(rulesSource).toContain("affectedKeys().hasOnly(['guestUid', 'guestName', 'status', 'updatedAt'])");
    expect(rulesSource).toContain("affectedKeys().hasOnly(['ply', 'turn', 'lastMoveUci', 'status', 'winner', 'drawOfferBy', 'updatedAt'])");
    expect(rulesSource).toContain("affectedKeys().hasOnly(['status', 'resignedBy', 'winner', 'drawOfferBy', 'updatedAt'])");
    expect(rulesSource).toContain("affectedKeys().hasOnly(['drawOfferBy', 'updatedAt'])");
    expect(rulesSource).toContain("affectedKeys().hasOnly(['status', 'winner', 'drawOfferBy', 'updatedAt'])");
    expect(rulesSource).toContain('!isPlayerSeatForColor(existing(), existing().drawOfferBy)');
    expect(rulesSource).toContain('ids.size() <= 12');

    // Pillar 6: Verified Google email or explicit Anonymous Guest provider
    expect(rulesSource).toContain("request.auth.token.firebase.sign_in_provider == 'anonymous'");
    expect(rulesSource).toContain('request.auth.token.email_verified == true');

    // Pillar 7: Atomicity guarantee on moves & two-player rematch handshake
    expect(rulesSource).toContain('existsAfter(/databases/$(database)/documents/liveMatches/$(roomCode)/moves/$(string(incoming().ply)))');
    expect(rulesSource).toContain('existsAfter(/databases/$(database)/documents/liveMatches/$(incoming().nextRoomCode))');
    expect(rulesSource).toContain("existing().status == 'pending'");
    expect(rulesSource).toContain('request.auth.uid != existing().requestedByUid');
    expect(rulesSource).toContain("affectedKeys().hasOnly(['status', 'respondedByUid', 'nextRoomCode', 'updatedAt'])");
    expect(rulesSource).toContain("affectedKeys().hasOnly(['status', 'respondedByUid', 'updatedAt'])");

    // Pillar 8: No room scraping (list denied on liveMatches) + Terminal state locking
    expect(rulesSource).toContain('allow list: if false;');
    expect(rulesSource).toContain("existing().status != 'finished'");

    // Every blueprint collection path is represented in rules
    expect(Object.keys(blueprint.firestore)).toEqual([
      '/liveMatches/{roomCode}',
      '/liveMatches/{roomCode}/moves/{moveId}',
      '/liveMatches/{roomCode}/rematches/{rematchId}',
    ]);

    // Every TileEffectId from the game engine must be allowlisted in firestore.rules
    for (const tileId of ALL_TILE_EFFECT_IDS) {
      expect(rulesSource).toContain(`'${tileId}'`);
    }
  });
});
