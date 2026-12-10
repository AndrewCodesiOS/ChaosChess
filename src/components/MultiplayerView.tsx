import React, { useState } from 'react';
import type { Color } from 'chess.js';
import { Check, ClipboardPaste, Copy, Link2, Radio, Users } from 'lucide-react';
import { TIME_CONTROLS, type TimeControlId } from '../types/chess';
import type { P2PConnectionStatus } from '../utils/webrtcP2P';

interface MultiplayerViewProps {
  cardsEnabled: boolean;
  timeControl: TimeControlId;
  p2pStatus: P2PConnectionStatus;
  p2pOfferCode: string;
  p2pGeneratedAnswer: string;
  onStartLocalMatch: (autoFlip: boolean, withCards: boolean, timeControl: TimeControlId) => void;
  onStartLinkDuel: (hostColor: Color, withCards: boolean) => void;
  onOpenDuelLink: (rawInput: string) => { ok: boolean; error?: string };
  onCreateP2PHost: (hostColor: Color, withCards: boolean, timeControl: TimeControlId) => Promise<string>;
  onAcceptP2PAnswer: (answerCode: string) => Promise<void>;
  onJoinP2POffer: (offerCode: string) => Promise<string>;
}

const CLOCK_IDS: TimeControlId[] = ['untimed', '3+2', '5+0', '10+0'];

function formatLiveStatus(status: P2PConnectionStatus): string | null {
  if (status === 'connected') return 'Connected';
  if (status === 'creating_offer' || status === 'joining') return 'Preparing code...';
  if (status === 'connecting') return 'Connecting to friend...';
  if (status === 'awaiting_answer') return 'Waiting for reply';
  if (status === 'disconnected') return 'Disconnected';
  return null;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  cardsEnabled,
  timeControl,
  p2pStatus,
  p2pOfferCode,
  p2pGeneratedAnswer,
  onStartLocalMatch,
  onStartLinkDuel,
  onOpenDuelLink,
  onCreateP2PHost,
  onAcceptP2PAnswer,
  onJoinP2POffer,
}) => {
  const [withCards, setWithCards] = useState(cardsEnabled);
  const [hostColor, setHostColor] = useState<Color>('w');
  const [autoFlip, setAutoFlip] = useState(true);
  const [clockId, setClockId] = useState<TimeControlId>(timeControl);

  const [duelPasteInput, setDuelPasteInput] = useState('');
  const [duelPasteError, setDuelPasteError] = useState<string | null>(null);

  const [p2pTab, setP2pTab] = useState<'host' | 'join'>('host');
  const [answerInput, setAnswerInput] = useState('');
  const [joinOfferInput, setJoinOfferInput] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [p2pError, setP2pError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const copyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      setP2pError('Could not copy automatically. Select the code to copy it.');
    }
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

  const handleGenerateOffer = async () => {
    setBusy(true);
    setP2pError(null);
    setAnswerInput('');
    try {
      await onCreateP2PHost(hostColor, withCards, clockId);
    } catch (err) {
      setP2pError(err instanceof Error ? err.message : 'Could not create invite code.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectAnswer = async () => {
    if (!answerInput.trim()) return;
    setBusy(true);
    setP2pError(null);
    try {
      await onAcceptP2PAnswer(answerInput.trim());
    } catch (err) {
      setP2pError(
        err instanceof Error
          ? err.message
          : 'Invalid reply code. Paste the full code from your friend.'
      );
    } finally {
      setBusy(false);
    }
  };

  const handleJoinOffer = async () => {
    if (!joinOfferInput.trim()) return;
    setBusy(true);
    setP2pError(null);
    try {
      await onJoinP2POffer(joinOfferInput.trim());
    } catch (err) {
      setP2pError(
        err instanceof Error
          ? err.message
          : 'Invalid invite code. Ask your friend to copy the full code.'
      );
    } finally {
      setBusy(false);
    }
  };

  const liveStatus = formatLiveStatus(p2pStatus);

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header + Compact Match Options */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-xl">
          <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]">
            Play With a Friend
          </h1>
          <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
            Share one screen, trade move links, or connect two devices live.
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

      {/* Link Duel & Pass & Play */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-stretch">
        <div className="flex flex-col justify-between rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-50">
              <Link2 className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="font-display text-lg font-semibold">Link Duel</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Turn-based · Text or AirDrop
            </p>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              Make your move and send the link. Each player can only move on their own turn—or paste a received link below to stay inside the web app.
            </p>

            {/* In-App Duel Link Opener (avoids iOS jumping out of PWA into Safari) */}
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
              One device · Offline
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

      {/* Live Match */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#151921] p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-slate-900 dark:text-slate-50">
              <Radio className="w-4 h-4 text-[#0F766E] dark:text-teal-400 shrink-0" />
              <h2 className="font-display text-lg font-semibold">Live Match</h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
              Two devices · Direct peer-to-peer{liveStatus ? ` · ${liveStatus}` : ''}
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 self-start">
            <button
              type="button"
              onClick={() => {
                setP2pTab('host');
                setP2pError(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                p2pTab === 'host'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Host
            </button>
            <button
              type="button"
              onClick={() => {
                setP2pTab('join');
                setP2pError(null);
              }}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                p2pTab === 'join'
                  ? 'bg-white dark:bg-slate-950 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              Join
            </button>
          </div>
        </div>

        {p2pError && (
          <p className="mt-3 text-xs text-red-600 dark:text-red-400" role="alert">
            {p2pError}
          </p>
        )}

        {p2pTab === 'host' ? (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                1. Create &amp; send an invite code to your friend
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGenerateOffer}
                className="px-4 py-2 rounded-lg bg-[#111418] dark:bg-slate-100 text-xs font-medium text-white dark:text-[#111418] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busy
                  ? 'Creating...'
                  : p2pOfferCode
                    ? 'Create Fresh Invite Code'
                    : 'Create Invite Code'}
              </button>
              {p2pOfferCode && (
                <div className="space-y-2">
                  <textarea
                    readOnly
                    value={p2pOfferCode}
                    rows={2}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(p2pOfferCode, 'offer')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedKey === 'offer' ? (
                        <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'offer' ? 'Copied' : 'Copy Invite Code'}</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Keep this page open while waiting for their reply.
                    </span>
                  </div>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                2. Paste their reply code to connect
              </p>
              <textarea
                value={answerInput}
                onChange={(e) => {
                  setAnswerInput(e.target.value);
                  if (p2pError) setP2pError(null);
                }}
                rows={2}
                placeholder="Paste reply code from your friend..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={busy || !p2pOfferCode || !answerInput.trim()}
                onClick={handleConnectAnswer}
                className="px-4 py-2 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-40 cursor-pointer"
              >
                {p2pStatus === 'connecting' ? 'Connecting...' : 'Connect'}
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                1. Paste the invite code from the Host
              </p>
              <textarea
                value={joinOfferInput}
                onChange={(e) => {
                  setJoinOfferInput(e.target.value);
                  if (p2pError) setP2pError(null);
                }}
                rows={2}
                placeholder="Paste invite code..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={busy || !joinOfferInput.trim()}
                onClick={handleJoinOffer}
                className="px-4 py-2 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-40 cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create Reply Code'}
              </button>
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                2. Send this reply code back to the Host
              </p>
              {p2pGeneratedAnswer ? (
                <>
                  <textarea
                    readOnly
                    value={p2pGeneratedAnswer}
                    rows={2}
                    onFocus={(e) => e.currentTarget.select()}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => copyText(p2pGeneratedAnswer, 'answer')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                    >
                      {copiedKey === 'answer' ? (
                        <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                      <span>{copiedKey === 'answer' ? 'Copied' : 'Copy Reply Code'}</span>
                    </button>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400">
                      Stay on this page—the match starts automatically once Host connects.
                    </span>
                  </div>
                </>
              ) : (
                <p className="text-xs text-slate-500 dark:text-slate-400 py-3">
                  Your reply code will appear here.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
