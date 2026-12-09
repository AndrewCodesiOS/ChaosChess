import React, { useState } from 'react';
import type { Color } from 'chess.js';
import { Check, Copy, Link2, Radio, Users } from 'lucide-react';
import { TIME_CONTROLS, type TimeControlId } from '../types/chess';
import type { P2PConnectionStatus } from '../utils/webrtcP2P';

interface MultiplayerViewProps {
  cardsEnabled: boolean;
  timeControl: TimeControlId;
  p2pStatus: P2PConnectionStatus;
  onStartLocalMatch: (autoFlip: boolean, withCards: boolean, timeControl: TimeControlId) => void;
  onStartLinkDuel: (hostColor: Color, withCards: boolean) => void;
  onCreateP2PHost: (hostColor: Color, withCards: boolean, timeControl: TimeControlId) => Promise<string>;
  onAcceptP2PAnswer: (answerCode: string) => Promise<void>;
  onJoinP2POffer: (offerCode: string) => Promise<string>;
}

const CLOCK_IDS: TimeControlId[] = ['untimed', '3+2', '5+0', '10+0'];

function formatLiveStatus(status: P2PConnectionStatus): string | null {
  if (status === 'connected') return 'Connected';
  if (status === 'creating_offer' || status === 'joining') return 'Connecting...';
  if (status === 'awaiting_answer') return 'Waiting for reply';
  if (status === 'disconnected') return 'Disconnected';
  return null;
}

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  cardsEnabled,
  timeControl,
  p2pStatus,
  onStartLocalMatch,
  onStartLinkDuel,
  onCreateP2PHost,
  onAcceptP2PAnswer,
  onJoinP2POffer,
}) => {
  const [withCards, setWithCards] = useState(cardsEnabled);
  const [hostColor, setHostColor] = useState<Color>('w');
  const [autoFlip, setAutoFlip] = useState(true);
  const [clockId, setClockId] = useState<TimeControlId>(timeControl);

  const [p2pTab, setP2pTab] = useState<'host' | 'join'>('host');
  const [offerCode, setOfferCode] = useState('');
  const [answerInput, setAnswerInput] = useState('');
  const [joinOfferInput, setJoinOfferInput] = useState('');
  const [generatedAnswer, setGeneratedAnswer] = useState('');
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

  const handleGenerateOffer = async () => {
    setBusy(true);
    setP2pError(null);
    try {
      const code = await onCreateP2PHost(hostColor, withCards, clockId);
      setOfferCode(code);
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
    } catch {
      setP2pError('Invalid reply code. Paste the full code from your friend.');
    } finally {
      setBusy(false);
    }
  };

  const handleJoinOffer = async () => {
    if (!joinOfferInput.trim()) return;
    setBusy(true);
    setP2pError(null);
    try {
      const reply = await onJoinP2POffer(joinOfferInput.trim());
      setGeneratedAnswer(reply);
    } catch {
      setP2pError('Invalid invite code. Ask your friend to copy the full code.');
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
              Play a move and send the link. Your friend taps it to reply whenever they’re ready.
            </p>
          </div>

          <button
            type="button"
            onClick={() => onStartLinkDuel(hostColor, withCards)}
            className="mt-5 w-full rounded-lg bg-[#0F766E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0D655E] transition-colors cursor-pointer"
          >
            Start Link Duel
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
              Play face-to-face on the same screen.
            </p>

            <label className="mt-3.5 inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={autoFlip}
                onChange={(e) => setAutoFlip(e.target.checked)}
                className="rounded border-slate-300 text-[#0F766E] focus:ring-[#0F766E]"
              />
              <span>Auto-flip board each turn</span>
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
              Two devices · Real-time{liveStatus ? ` · ${liveStatus}` : ''}
            </p>
          </div>

          <div className="inline-flex items-center p-1 rounded-lg bg-slate-100 dark:bg-slate-800/90 self-start">
            <button
              type="button"
              onClick={() => setP2pTab('host')}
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
              onClick={() => setP2pTab('join')}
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
                1. Send an invite code to your friend
              </p>
              <button
                type="button"
                disabled={busy}
                onClick={handleGenerateOffer}
                className="px-4 py-2 rounded-lg bg-[#111418] dark:bg-slate-100 text-xs font-medium text-white dark:text-[#111418] hover:opacity-90 disabled:opacity-50 cursor-pointer"
              >
                {busy ? 'Creating...' : 'Create Invite Code'}
              </button>
              {offerCode && (
                <div className="space-y-2">
                  <textarea
                    readOnly
                    value={offerCode}
                    rows={2}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(offerCode, 'offer')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'offer' ? (
                      <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'offer' ? 'Copied' : 'Copy Code'}</span>
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                2. Paste their reply code to connect
              </p>
              <textarea
                value={answerInput}
                onChange={(e) => setAnswerInput(e.target.value)}
                rows={2}
                placeholder="Paste reply code..."
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-800 dark:text-slate-200 placeholder:text-slate-400"
              />
              <button
                type="button"
                disabled={busy || !offerCode || !answerInput.trim()}
                onClick={handleConnectAnswer}
                className="px-4 py-2 rounded-lg bg-[#0F766E] text-xs font-medium text-white hover:bg-[#0D655E] disabled:opacity-40 cursor-pointer"
              >
                Connect
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="space-y-2.5">
              <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                1. Paste the invite code
              </p>
              <textarea
                value={joinOfferInput}
                onChange={(e) => setJoinOfferInput(e.target.value)}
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
                2. Send this reply code back
              </p>
              {generatedAnswer ? (
                <>
                  <textarea
                    readOnly
                    value={generatedAnswer}
                    rows={2}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-2 font-mono text-[11px] text-slate-700 dark:text-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => copyText(generatedAnswer, 'answer')}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    {copiedKey === 'answer' ? (
                      <Check className="w-3.5 h-3.5 text-[#0F766E]" />
                    ) : (
                      <Copy className="w-3.5 h-3.5" />
                    )}
                    <span>{copiedKey === 'answer' ? 'Copied' : 'Copy Code'}</span>
                  </button>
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
