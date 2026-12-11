import React from 'react';
import { MasterHandSvg } from './GameMasterHand';

interface BotEmblemProps {
  botId: string;
  className?: string;
}

/**
 * Minimalist geometric vector emblems for all 6 Chessaos opponents,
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

      {botId === 'boss-illusionist' && (
        /* The Illusionist — split mirrored diamond mask & twin mirage reflections */
        <g stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <polygon points="32,7 55,32 32,57 9,32" fill="#6366F1" fillOpacity="0.18" stroke="#818CF8" strokeWidth="1.8" />
          <path d="M32 14L46 32L32 50V14Z" fill="#818CF8" fillOpacity="0.55" stroke="#312E81" />
          <path d="M32 14L18 32L32 50V14Z" fill={`url(#${uid}-stone)`} />
          <line x1="32" y1="10" x2="32" y2="54" stroke="#C7D2FE" strokeWidth="1.6" />
          <circle cx="25.5" cy="31" r="2.2" fill="#0F172A" stroke="none" />
          <circle cx="38.5" cy="31" r="2.2" fill="#EEF2FF" stroke="none" />
        </g>
      )}

      {botId === 'boss-storywalker' && (
        /* The Storywalker — open chronicle folio crowned by an astral compass star */
        <g stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="32" cy="32" r="23" fill="#D97706" fillOpacity="0.14" stroke="#F59E0B" strokeWidth="1.7" />
          <path d="M15 41C21 38 27 38 32 42C37 38 43 38 49 41V27C43 24 37 24 32 28C27 24 21 24 15 27V41Z" fill={`url(#${uid}-stone)`} />
          <line x1="32" y1="28" x2="32" y2="42" stroke="#0F172A" strokeWidth="1.8" />
          <polygon points="32,11 34.8,18.2 42,21 34.8,23.8 32,31 29.2,23.8 22,21 29.2,18.2" fill="#F59E0B" stroke="#0F172A" strokeWidth="1.6" />
        </g>
      )}

      {botId === 'boss-shapeshifter' && (
        /* The Shapeshifter — fluid octagonal prism with dual-form morphing crest */
        <g stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <polygon points="22,9 42,9 55,22 55,42 42,55 22,55 9,42 9,22" fill="#10B981" fillOpacity="0.16" stroke="#34D399" strokeWidth="1.8" />
          <path d="M20 45C20 35 24 28 32 24C29 19 33 15 39 18C44 21 44 28 38 33C42 36 44 40 44 45H20Z" fill={`url(#${uid}-stone)`} />
          <polygon points="32,27 38,34 32,41 26,34" fill="#10B981" stroke="#0F172A" strokeWidth="1.6" />
          <circle cx="32" cy="34" r="2" fill="#ECFDF5" stroke="none" />
        </g>
      )}

      {botId === 'boss-overseer' && (
        /* The Overseer — panopticon grid bastion & crimson judgment lens */
        <g stroke="#0F172A" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round">
          <polygon points="32,7 53,16 53,42 32,57 11,42 11,16" fill="#E11D48" fillOpacity="0.16" stroke="#FB7185" strokeWidth="1.8" />
          <path d="M19 20H25V25H29V20H35V25H39V20H45V30H19V20Z" fill={`url(#${uid}-stone)`} />
          <line x1="19" y1="35" x2="45" y2="35" stroke="#FB7185" strokeWidth="2" />
          <line x1="32" y1="30" x2="32" y2="48" stroke="#FB7185" strokeWidth="2" />
          <circle cx="32" cy="39" r="5.5" fill="#E11D48" stroke="#0F172A" strokeWidth="1.8" />
          <circle cx="32" cy="39" r="1.9" fill="#FFF1F2" stroke="none" />
        </g>
      )}
    </svg>
  );
};
