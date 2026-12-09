import React from 'react';
import { MasterHandSvg } from './GameMasterHand';

interface BotEmblemProps {
  botId: string;
  className?: string;
}

/**
 * Minimalist geometric vector emblems for all 6 Omen opponents,
 * culminating in the floating white-gloved Game Master hand.
 */
export const BotEmblem: React.FC<BotEmblemProps> = ({ botId, className = 'w-10 h-10' }) => {
  if (botId === 'master-2100') {
    return <MasterHandSvg pose="emblem" className={className} />;
  }

  const uid = `bot-emblem-${botId}`;

  return (
    <svg viewBox="0 0 64 64" fill="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={`${uid}-stone`} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
      </defs>

      {botId === 'novice-400' && (
        /* The Initiate — single sculpted pawn silhouette with subtle halo */
        <g stroke="#0F172A" strokeWidth="2.1" strokeLinejoin="round">
          <circle cx="32" cy="32" r="22" stroke="#64748B" strokeWidth="1.5" strokeDasharray="4 4" fill="none" />
          <circle cx="32" cy="22" r="6.5" fill={`url(#${uid}-stone)`} />
          <path d="M25.5 32.5C25.5 30 28 29 32 29C36 29 38.5 30 38.5 32.5L42 46H22L25.5 32.5Z" fill={`url(#${uid}-stone)`} />
          <rect x="19" y="46" width="26" height="5" rx="2" fill={`url(#${uid}-stone)`} />
        </g>
      )}

      {botId === 'casual-800' && (
        /* The Wanderer — compass diamond & stylized knight crest */
        <g stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <polygon points="32,8 56,32 32,56 8,32" fill="#0F766E" fillOpacity="0.14" stroke="#2DD4BF" strokeWidth="1.8" />
          <path
            d="M24 45L26 35L20 31.5L21.5 25L28 19L31 15.5L34 19C40 20 44 25 44 32.5C44 37.5 42 42 42 45H24Z"
            fill={`url(#${uid}-stone)`}
          />
          <circle cx="27" cy="24" r="1.4" fill="#0F172A" stroke="none" />
        </g>
      )}

      {botId === 'club-1200' && (
        /* The Sentinel — fortified rook battlement shield */
        <g stroke="#0F172A" strokeWidth="2.1" strokeLinejoin="round">
          <polygon points="32,8 52,18 52,38 32,56 12,38 12,18" fill="#3B82F6" fillOpacity="0.14" stroke="#60A5FA" strokeWidth="1.8" />
          <path d="M22 20H27V24H30V20H34V24H37V20H42V28L39 31H25L22 28V20Z" fill={`url(#${uid}-stone)`} />
          <path d="M25 31H39L41 45H23L25 31Z" fill={`url(#${uid}-stone)`} />
        </g>
      )}

      {botId === 'candidate-1500' && (
        /* The Oracle — geometric all-seeing prism & mitre */
        <g stroke="#0F172A" strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
          <path d="M10 32C16 20 24 15 32 15C40 15 48 20 54 32C48 44 40 49 32 49C24 49 16 44 10 32Z" fill="#7C3AED" fillOpacity="0.16" stroke="#A78BFA" strokeWidth="1.9" />
          <polygon points="32,20 42,32 32,44 22,32" fill={`url(#${uid}-stone)`} />
          <circle cx="32" cy="32" r="4" fill="#7C3AED" stroke="#0F172A" strokeWidth="1.6" />
        </g>
      )}

      {botId === 'expert-1800' && (
        /* The Architect — precision drafting square & crowned bastion */
        <g stroke="#0F172A" strokeWidth="2.1" strokeLinejoin="round">
          <rect x="12" y="12" width="40" height="40" rx="6" fill="#D97706" fillOpacity="0.14" stroke="#F59E0B" strokeWidth="1.8" />
          <polygon points="32,16 44,32 32,48 20,32" stroke="#F59E0B" strokeWidth="1.6" fill="none" />
          <path d="M20 42L23 24L32 31L41 24L44 42H20Z" fill={`url(#${uid}-stone)`} />
          <circle cx="32" cy="19" r="2.6" fill="#F59E0B" />
        </g>
      )}
    </svg>
  );
};
