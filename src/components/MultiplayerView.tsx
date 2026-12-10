import React, { useEffect, useState } from 'react';
import type { Color } from 'chess.js';
import type { User } from 'firebase/auth';
import {
  Check,
  ClipboardPaste,
  Copy,
  Link2,
  LogOut,
  Radio,
  Share2,
  UserRound,
  Users,
} from 'lucide-react';
import { TIME_CONTROLS, type TimeControlId } from '../types/chess';
import { formatSafePlayerName, isFirebaseConfigured } from '../firebase';
import {
  buildRoomShareUrl,
  type LiveRoomStatus,
} from '../utils/firebaseLiveMatch';

interface MultiplayerViewProps {
  cardsEnabled: boolean;
  timeControl: TimeControlId;
  authReady: boolean;
  authUser: User | null;
  liveRoomCode: string | null;
  liveRoomStatus: 'idle' | LiveRoomStatus;
  pendingInviteRoomCode: string | null;
  lastRoomCode: string | null;
  liveError: string | null;
  onClearLiveError: () => void;
  onSignInGoogle: () => Promise<void>;
  onSignInGuest: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onStartLocalMatch: (autoFlip: boolean, withCards: boolean, timeControl: TimeControlId) => void;
  onStartLinkDuel: (hostColor: Color, withCards: boolean) => void;
  onOpenDuelLink: (rawInput: string) => { ok: boolean; error?: string };
  onCreateLiveRoom: (
    hostColor: Color,
    withCards: boolean,
    timeControl: TimeControlId
  ) => Promise<string>;
  onJoinLiveRoom: (rawCode: string) => Promise<void>;
  onCancelLiveRoom: () => Promise<void>;
  onReturnToLiveBoard: () => void;
}

const CLOCK_IDS: TimeControlId[] = ['untimed', '3+2', '5+0', '10+0'];

function formatRoomCodeDisplay(code: string): string {
  if (code.length !== 6) return code;
  return `${code.slice(0, 3)} ${code.slice(3)}`;
}

function formatLiveStatusLabel(
  status: 'idle' | LiveRoomStatus,
  roomCode: string | null
): string | null {
  if (!roomCode || status === 'idle') return null;
  if (status === 'waiting') return `Waiting in ${roomCode}`;
  if (status === 'active') return `Live in ${roomCode}`;
  if (status === 'finished') return `Room ${roomCode} finished`;
  return null;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  cardsEnabled,
  timeControl,
  authReady,
  authUser,
  liveRoomCode,
  liveRoomStatus,
  pendingInviteRoomCode,
  lastRoomCode,
  liveError,
  onClearLiveError,
  onSignInGoogle,
  onSignInGuest,
  onSignOut,
  onStartLocalMatch,
  onStartLinkDuel,
  onOpenDuelLink,
  onCreateLiveRoom,
  onJoinLiveRoom,
  onCancelLiveRoom,
  onReturnToLiveBoard,
}) => {
  const [withCards, setWithCards] = useState(cardsEnabled);
  const [hostColor, setHostColor] = useState<Color>('w');
  const [autoFlip, setAutoFlip] = useState(true);
  const [clockId, setClockId] = useState<TimeControlId>(timeControl);

  const [duelPasteInput, setDuelPasteInput] = useState('');
  const [duelPasteError, setDuelPasteError] = useState<string | null>(null);

  const [liveTab, setLiveTab] = useState<'host' | 'join'>(
    pendingInviteRoomCode ? 'join' : 'host'
  );
  const [joinCodeInput, setJoinCodeInput] = useState(pendingInviteRoomCode ?? '');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);
  const [busyAction, setBusyAction] = useState<
    null | 'google' | 'guest' | 'create' | 'join' | 'cancel'
  >(null);

  useEffect(() => {
    if (pendingInviteRoomCode) {
      setLiveTab('join');
      setJoinCodeInput(pendingInviteRoomCode);
    }
  }, [pendingInviteRoomCode]);

  const errorMessage = localError ?? liveError;
  const clearErrors = () => {
    setLocalError(null);
    onClearLiveError();
  };

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setLocalError('Could not copy automatically. Select the code to copy it.');
    }
  };

  const shareRoomLink = async (roomCode: string) => {
    const url = buildRoomShareUrl(roomCode);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Chaos Chess — Room ${roomCode}`,
          text: `Join my Chaos Chess live match with code ${roomCode}`,
          url,
        });
        return;
      } catch (err) {
        if ((err as { name?: string })?.name === 'AbortError') return;
      }
    }
    await copyText(url, 'link');
  };

  const handleOpenPastedDuel = () => {
    setDuelPasteError(null);
    const res = onOpenDuelLink(duelPasteInput);
    if (!res.ok) {
      setDuelPasteError(res.error ?? 'Could not read that Link Duel URL.');
    } else {
      setDuelPasteInput('');
    }
  };

  const handlePasteFromClipboardDuel = async () => {
    setDuelPasteError(null);
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setDuelPasteError('Clipboard is empty. Copy a Link Duel message first.');
        return;
      }
      setDuelPasteInput(text);
      const res = onOpenDuelLink(text);
      if (!res.ok) {
        setDuelPasteError(res.error ?? 'Clipboard text did not contain a valid Link Duel.');
      } else {
        setDuelPasteInput('');
      }
    } catch {
      setDuelPasteError('Paste the link into the box below, then tap Open.');
    }
  };

  const handleGoogleLogin = async () => {
    clearErrors();
    setBusyAction('google');
    try {
      await onSignInGoogle();
    } catch (err) {
      const code = (err as { code?: string })?.code ?? '';
      if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') {
        setLocalError(
          err instanceof Error ? err.message : 'Could not sign in with Google. Please try again.'
        );
      }
    } finally {
      setBusyAction(null);
    }
  };

  const handleGuestLogin = async () => {
    clearErrors();
    setBusyAction('guest');
    try {
      await onSignInGuest();
    } catch (err) {
      setLocalError(
        err instanceof Error ? err.message : 'Could not start a guest session.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleCreateRoom = async () => {
    clearErrors();
    setBusyAction('create');
    try {
      await onCreateLiveRoom(hostColor, withCards, clockId);
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not create a room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (codeToJoin?: string) => {
    const target = (codeToJoin ?? joinCodeInput).trim();
    if (!target) return;
    clearErrors();
    setBusyAction('join');
    try {
      await onJoinLiveRoom(target);
      setJoinCodeInput('');
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not join that room.');
    } finally {
      setBusyAction(null);
    }
  };

  const handlePasteJoinCode = async () => {
    clearErrors();
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setLocalError('Clipboard is empty.');
        return;
      }
      setJoinCodeInput(text.trim());
    } catch {
      setLocalError('Tap the room code box to paste.');
    }
  };

  const handleCancelRoom = async () => {
    clearErrors();
    setBusyAction('cancel');
    try {
      await onCancelLiveRoom();
    } catch (err) {
      setLocalError(err instanceof Error ? err.message : 'Could not cancel the room.');
    } finally {
      setBusyAction(null);
    }
  };

  const liveStatusLabel = formatLiveStatusLabel(liveRoomStatus, liveRoomCode);
  const playerLabel = formatSafePlayerName(authUser);

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header + Compact Match Options */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Play With a Friend
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Host a live 6-character room, share one screen offline, or trade turn links.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {(['w', 'b'] as Color[]).map((side) => (
              <button
                key={side}
                type="button"
                onClick={() => setHostColor(side)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  hostColor === side
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {side === 'w' ? 'White' : 'Black'}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-lg bg-slate-200/70 dark:bg-slate-800/80">
            {CLOCK_IDS.map((cid) => (
              <button
                key={cid}
                type="button"
                onClick={() => setClockId(cid)}
                className={`px-2.5 py-1.5 font-mono tabular-nums text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  clockId === cid
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
                title={TIME_CONTROLS[cid].label}
              >
                {cid === 'untimed' ? 'Untimed' : cid}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setWithCards((v) => !v)}
            className={`px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap cursor-pointer ${
              withCards
                ? 'border-[#0F766E] bg-[#0F766E]/10 text-[#0F766E] dark:text-teal-300'
                : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            {withCards ? 'Tiles: On' : 'Tiles: Off'}
          </button>
        </div>
      </div>

      {/* Live Match (Cloud Room with 6-character Code) */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-50">
              <Radio className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="font-display text-lg font-semibold">Live Match</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Two devices · 6-character room code{liveStatusLabel ? ` · ${liveStatusLabel}` : ''}
            </p>
          </div>

          {authUser && (
            <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 self-start">
              <button
                type="button"
                onClick={() => {
                  setLiveTab('host');
                  clearErrors();
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  liveTab === 'host'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Host Room
              </button>
              <button
                type="button"
                onClick={() => {
                  setLiveTab('join');
                  clearErrors();
                }}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  liveTab === 'join'
                    ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                Join Room
              </button>
            </div>
          )}
        </div>

        {/* Account Gate / Compact Identity Strip */}
        {!isFirebaseConfigured ? (
          <p className="mt-4 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            Add <code className="font-mono">VITE_FIREBASE_API_KEY</code> in{' '}
            <strong>Settings → Secrets</strong> (and refresh) to activate cloud Live Matches. Offline Bots, Pass &amp; Play, and Link Duel are ready right now.
          </p>
        ) : !authReady ? (
          <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
            Checking account...
          </p>
        ) : !authUser ? (
          <div className="mt-4 space-y-3">
            {pendingInviteRoomCode && (
              <div className="rounded-lg border border-[#0F766E]/30 bg-[#0F766E]/10 px-3.5 py-2.5 text-xs text-[#0F766E] dark:text-teal-300">
                Room <strong className="font-mono">{pendingInviteRoomCode}</strong> is ready — sign in with Google or continue as Guest to join automatically.
              </div>
            )}
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Sign in with Google or play as a Guest to host or join a real-time room across Wi-Fi and cellular networks.
            </p>
            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGoogleLogin}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#111418] dark:bg-slate-100 text-xs font-medium text-white dark:text-[#111418] hover:opacity-90 disabled:opacity-50 transition-opacity cursor-pointer"
              >
                <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="currentColor"
                    d="M21.35 11.1h-9.18v2.92h5.27c-.23 1.48-1.72 4.35-5.27 4.35-3.17 0-5.76-2.63-5.76-5.87s2.59-5.87 5.76-5.87c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.79 4.1 14.69 3.2 12.17 3.2 7.12 3.2 3.03 7.29 3.03 12.5s4.09 9.3 9.14 9.3c5.27 0 8.77-3.7 8.77-8.92 0-.6-.06-1.06-.14-1.78z"
                  />
                </svg>
                <span>{busyAction === 'google' ? 'Signing in...' : 'Sign in with Google'}</span>
              </button>

              <button
                type="button"
                disabled={busyAction !== null}
                onClick={handleGuestLogin}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors cursor-pointer"
              >
                <UserRound className="w-3.5 h-3.5" />
                <span>{busyAction === 'guest' ? 'Starting...' : 'Continue as Guest'}</span>
              </button>
            </div>
          </div>
        ) : (
          <>
            {/* Compact signed-in identity strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800/80 text-xs">
              <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
                <UserRound className="w-3.5 h-3.5 text-[#0F766E] dark:text-teal-400 shrink-0" />
                <span>
                  Playing as <strong className="font-medium text-slate-900 dark:text-slate-100">{playerLabel}</strong>
                  <span className="text-slate-400 dark:text-slate-500">
                    {' '}
                    · {authUser.isAnonymous ? 'Guest' : 'Google'}
                  </span>
                </span>
              </div>
              <div className="flex items-center gap-3">
                {authUser.isAnonymous && (
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={handleGoogleLogin}
                    className="text-xs font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                  >
                    Switch to Google
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    clearErrors();
                    void onSignOut();
                  }}
                  className="inline-flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer"
                >
                  <LogOut className="w-3 h-3" />
                  <span>Sign out</span>
                </button>
              </div>
            </div>

            {liveTab === 'host' ? (
              <div className="mt-4">
                {liveRoomCode && liveRoomStatus === 'waiting' ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-900/60 p-4">
                    <div>
                      <p className="text-[11px] uppercase tracking-wider font-medium text-slate-500 dark:text-slate-400">
                        Room Code · Waiting for friend
                      </p>
                      <p className="mt-1 font-mono text-3xl sm:text-4xl font-semibold tracking-[0.18em] text-slate-900 dark:text-white select-all">
                        {formatRoomCodeDisplay(liveRoomCode)}
                      </p>
                      <p className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
                        The board opens automatically as soon as your friend enters this code.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => copyText(liveRoomCode, 'code')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer"
                      >
                        {copiedKey === 'code' ? (
                          <Check className="w-3.5 h-3.5" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'code' ? 'Copied' : 'Copy Code'}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => shareRoomLink(liveRoomCode)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer"
                      >
                        {copiedKey === 'link' ? (
                          <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                        ) : (
                          <Share2 className="w-3.5 h-3.5" />
                        )}
                        <span>{copiedKey === 'link' ? 'Link Copied' : 'Share Link'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={busyAction === 'cancel'}
                        onClick={handleCancelRoom}
                        className="px-3 py-2 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-sm text-slate-700 dark:text-slate-200">
                        Create a private 6-character room with your selected color, clock, and Chaos Tiles.
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        No reply code needed — your friend just enters the 6 characters and the match begins.
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {liveRoomCode && liveRoomStatus === 'active' && (
                        <button
                          type="button"
                          onClick={onReturnToLiveBoard}
                          className="px-4 py-2.5 rounded-lg border border-[#0F766E] text-xs font-medium text-[#0F766E] dark:text-teal-300 hover:bg-[#0F766E]/10 transition-colors cursor-pointer"
                        >
                          Return to {liveRoomCode}
                        </button>
                      )}
                      {!liveRoomCode && lastRoomCode && (
                        <button
                          type="button"
                          disabled={busyAction !== null}
                          onClick={() => handleJoinRoom(lastRoomCode)}
                          className="px-3.5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          Rejoin {lastRoomCode}
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={handleCreateRoom}
                        className="px-4 py-2.5 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-50 transition-colors cursor-pointer"
                      >
                        {busyAction === 'create' ? 'Creating Room...' : 'Create Room'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="mt-4 space-y-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                  <div className="relative flex-1 max-w-md">
                    <input
                      type="text"
                      value={joinCodeInput}
                      onChange={(e) => {
                        setJoinCodeInput(e.target.value);
                        if (errorMessage) clearErrors();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && joinCodeInput.trim() && busyAction === null) {
                          void handleJoinRoom();
                        }
                      }}
                      placeholder="Enter 6-letter code (e.g. K7M2Q9)"
                      autoCapitalize="characters"
                      autoCorrect="off"
                      spellCheck={false}
                      className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 pr-20 font-mono text-sm tracking-wider text-slate-900 dark:text-slate-100 placeholder:font-sans placeholder:tracking-normal placeholder:text-slate-400"
                    />
                    <button
                      type="button"
                      onClick={handlePasteJoinCode}
                      className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-medium text-[#0F766E] dark:text-teal-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      <ClipboardPaste className="w-3 h-3" />
                      <span>Paste</span>
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={busyAction !== null || !joinCodeInput.trim()}
                    onClick={() => handleJoinRoom()}
                    className="px-5 py-2.5 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-40 transition-colors cursor-pointer shrink-0"
                  >
                    {busyAction === 'join' ? 'Joining...' : 'Join Room'}
                  </button>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Accepts a 6-character code or a shared room link. Only the two seated players can view or move in the room.
                </p>
              </div>
            )}
          </>
        )}

        {errorMessage && (
          <p className="mt-3 text-xs text-red-600 dark:text-red-400" role="alert">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Link Duel & Pass & Play (Offline / No Login Required) */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-50">
              <Link2 className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="font-display text-lg font-semibold">Link Duel</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Turn-based · No login · Text or AirDrop
            </p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Make your move and send the link. Each player can only move on their own turn—or paste a received link below to stay inside the web app.
            </p>

            {/* In-App Duel Link Opener */}
            <div className="mt-4 pt-3.5 border-t border-slate-100 dark:border-slate-800 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  Received a move link?
                </span>
                <button
                  type="button"
                  onClick={handlePasteFromClipboardDuel}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#0F766E] dark:text-teal-400 hover:underline cursor-pointer"
                >
                  <ClipboardPaste className="w-3 h-3" />
                  <span>Paste &amp; Open</span>
                </button>
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={duelPasteInput}
                  onChange={(e) => {
                    setDuelPasteInput(e.target.value);
                    if (duelPasteError) setDuelPasteError(null);
                  }}
                  placeholder="Paste duel link or message..."
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
                />
                <button
                  type="button"
                  disabled={!duelPasteInput.trim()}
                  onClick={handleOpenPastedDuel}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-40 cursor-pointer shrink-0"
                >
                  Open
                </button>
              </div>
              {duelPasteError && (
                <p className="text-[11px] text-red-600 dark:text-red-400" role="alert">
                  {duelPasteError}
                </p>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onStartLinkDuel(hostColor, withCards)}
            className="mt-4 w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer"
          >
            Start New Link Duel
          </button>
        </div>

        <div className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-50">
              <Users className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="font-display text-lg font-semibold">Pass &amp; Play</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              One device · Offline · No login
            </p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Play face-to-face on the same screen. Lay your phone or tablet flat between you with Tabletop Spin enabled so you never have to rotate the device.
            </p>

            <label className="mt-3.5 flex items-start gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFlip}
                onChange={(e) => setAutoFlip(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              <span>
                <strong className="font-medium text-slate-800 dark:text-slate-100">
                  Tabletop 180° spin each turn
                </strong>
                <span className="block text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Pieces and opponent header spin 180° to face whoever is moving.
                </span>
              </span>
            </label>
          </div>

          <button
            type="button"
            onClick={() => onStartLocalMatch(autoFlip, withCards, clockId)}
            className="mt-5 w-full rounded-lg bg-[#111418] dark:bg-slate-100 px-4 py-2.5 text-sm font-medium text-white dark:text-[#111418] hover:opacity-90 transition-opacity cursor-pointer"
          >
            Start Pass &amp; Play
          </button>
        </div>
      </div>
    </section>
  );
};
