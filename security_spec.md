# Chessaos Live Match — Security Specification (Phase 0)

## 1. Data Invariants & Relationship Mapping
- **Master Source of Truth:** `/liveMatches/{roomCode}` defines the two seats (`hostUid` with `hostColor`, and `guestUid` with the opposite color) and authoritative match state (`status`, `turn`, `ply`, `drawOfferBy`).
- **Derived Access (Master Gate):** Access to `/liveMatches/{roomCode}/moves/{moveId}` and `/liveMatches/{roomCode}/rematches/{rematchId}` is strictly derived from `get(/databases/$(database)/documents/liveMatches/$(roomCode))`. Only `hostUid` and `guestUid` may read or write subcollection documents.
- **No Room Enumeration:** `allow list: if false;` on `/liveMatches`. Players can only `get` a specific 6-character room code when waiting (`status == 'waiting'`) or when seated as `hostUid` / `guestUid`.
- **Two-Seat Lock & Turn Integrity:**
  - `hostUid` is set to `request.auth.uid` on creation and is immortal/immutable.
  - `guestUid` transitions from `''` to `request.auth.uid` exactly once (`waiting` → `active`) by a user other than `hostUid`, and is immutable thereafter.
  - Moves can only be submitted when `status == 'active'`, strictly by the UID owning the color matching `existing().turn`, incrementing `ply` by exactly `1`.
- **Mutual Draw Agreement:** A seated participant may set `drawOfferBy` only to their own color while `status == 'active'` and no draw offer is pending. Only the opposing seated participant (`!isPlayerSeatForColor(existing(), existing().drawOfferBy)`) may accept the draw to finish the match with `winner == 'draw'`. Either participant may clear/decline the pending offer, and committing a move clears any pending offer.
- **Two-Player Rematch Handshake & Atomicity Guarantee:** Every move update on `/liveMatches/{roomCode}` must atomically create `/liveMatches/{roomCode}/moves/{nextPly}` in the same write batch (`existsAfter` / `getAfter`). A rematch starts as `status == 'pending'` in `/liveMatches/{roomCode}/rematches/next` created by one seated participant; only the opposing seated participant (`request.auth.uid != existing().requestedByUid`) may update it once to `status == 'declined'` or `status == 'accepted'` (atomically creating `/liveMatches/{nextRoomCode}` via `existsAfter`).
- **Terminal State Locking:** Once `/liveMatches/{roomCode}.status == 'finished'`, zero subsequent updates are allowed on the match document. Once `/liveMatches/{roomCode}/rematches/next.status` leaves `'pending'`, zero subsequent updates are allowed.
- **Zero PII & Strict Auth:** No emails, phone numbers, or addresses are stored in Firestore. Only Google users with `email_verified == true` or Anonymous guest sessions (`sign_in_provider == 'anonymous'`) are authorized.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return PERMISSION_DENIED)

1. **Identity Spoofing on Create:** Creating `/liveMatches/K7M2Q9` with `hostUid: "victim-uid"` when `request.auth.uid == "attacker-uid"`.
2. **Shadow Field Injection on Create:** Creating `/liveMatches/K7M2Q9` with all valid fields plus an extra ghost key `isAdmin: true`.
3. **ID Poisoning on Path Variable:** Creating `/liveMatches/INVALID_LONG_CODE_123456789` (fails 6-char `^[A-Z2-9]{6}$` guard).
4. **Timestamp Forgery:** Creating `/liveMatches/K7M2Q9` with a client-supplied past timestamp (`createdAt != request.time`).
5. **Host Self-Join:** Host trying to join their own room (`guestUid == hostUid`).
6. **Third-Party Seat Hijack:** A third user (`uid: "charlie"`) attempting to overwrite `guestUid` on an already `active` room.
7. **Out-of-Turn Move / Opponent Impersonation:** Black player trying to submit ply 1 when `existing().turn == 'w'`.
8. **Orphaned Move Update (Missing Atomic Batch):** Updating `/liveMatches/K7M2Q9` (`ply: 1, turn: 'b'`) without atomically creating `/liveMatches/K7M2Q9/moves/1`.
9. **Orphaned Subcollection Move (Skipping Parent Update):** Creating `/liveMatches/K7M2Q9/moves/1` without updating parent `/liveMatches/K7M2Q9` `ply` to `1`.
10. **Terminal State Mutation:** Updating `winner` or `status` on a `/liveMatches/K7M2Q9` document whose `existing().status == 'finished'`.
11. **Value Poisoning on Allowed Update Key:** Submitting a move with a 10KB string in `lastMoveUci` or an invalid enum in `winner: "hacked"`.
12. **Unverified Email Spoofing & Unbounded Array Poisoning:** Writing with an unverified non-anonymous auth token (`email_verified: false`), or creating a match with `enabledCardIds` containing 25 invalid entries.
