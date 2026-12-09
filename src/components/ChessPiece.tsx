import React from 'react';
import type { Color, PieceSymbol } from 'chess.js';
import type { PieceStyleId } from '../types/chess';

interface ChessPieceProps {
  type: PieceSymbol;
  color: Color;
  styleId?: PieceStyleId;
  className?: string;
}

/**
 * Custom computer-generated geometric vector chess artwork.
 * Two cohesive styles: "architectural" (sculpted stone minimalism) and "staunton" (classic tournament curves).
 */
export const ChessPiece: React.FC<ChessPieceProps> = ({
  type,
  color,
  styleId = 'architectural',
  className = 'w-full h-full',
}) => {
  const isWhite = color === 'w';
  const uid = `${styleId}-${color}-${type}`;

  // Sculpted ivory limestone vs matte obsidian basalt gradients
  const fillGradId = `fill-${uid}`;
  const highlightGradId = `hl-${uid}`;
  const strokeColor = isWhite ? '#1E293B' : '#0B0E14';
  const detailStroke = isWhite ? '#64748B' : '#94A3B8';

  const defs = (
    <defs>
      <linearGradient id={fillGradId} x1="18%" y1="8%" x2="85%" y2="95%">
        {isWhite ? (
          <>
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="55%" stopColor="#EEF1F5" />
            <stop offset="100%" stopColor="#CBD4DF" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#3B4554" />
            <stop offset="48%" stopColor="#1E242E" />
            <stop offset="100%" stopColor="#0E1218" />
          </>
        )}
      </linearGradient>
      <linearGradient id={highlightGradId} x1="0%" y1="0%" x2="100%" y2="100%">
        {isWhite ? (
          <>
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.9" />
            <stop offset="100%" stopColor="#94A3B8" stopOpacity="0.15" />
          </>
        ) : (
          <>
            <stop offset="0%" stopColor="#94A3B8" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#0F172A" stopOpacity="0" />
          </>
        )}
      </linearGradient>
    </defs>
  );

  if (styleId === 'architectural') {
    return (
      <svg
        viewBox="6 5 52 52"
        fill="none"
        className={className}
        aria-hidden="true"
        style={{ filter: 'drop-shadow(0 2px 3px rgba(15, 23, 42, 0.24))' }}
      >
        {defs}
        {type === 'p' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round">
            <circle cx="32" cy="21" r="7.5" fill={`url(#${fillGradId})`} />
            <path
              d="M25 32.5C25 29.8 28 28.5 32 28.5C36 28.5 39 29.8 39 32.5L43 47H21L25 32.5Z"
              fill={`url(#${fillGradId})`}
            />
            <rect x="17" y="47" width="30" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
            <line x1="25" y1="33" x2="39" y2="33" stroke={detailStroke} strokeWidth="1.4" />
          </g>
        )}

        {type === 'r' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round">
            <path
              d="M19 14H25V19H29V14H35V19H39V14H45V24L41 27.5H23L19 24V14Z"
              fill={`url(#${fillGradId})`}
            />
            <path d="M23 27.5H41L44 47H20L23 27.5Z" fill={`url(#${fillGradId})`} />
            <rect x="15.5" y="47" width="33" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
            <line x1="24" y1="33" x2="40" y2="33" stroke={detailStroke} strokeWidth="1.4" />
            <line x1="22" y1="42" x2="42" y2="42" stroke={detailStroke} strokeWidth="1.4" />
          </g>
        )}

        {type === 'n' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path
              d="M22 47L24 35L17 31L18.5 23.5L26 16L29.5 11.5L33 15.5C40.5 16.5 46 22.5 46 31.5C46 38 43.5 43 43.5 47H22Z"
              fill={`url(#${fillGradId})`}
            />
            <path d="M26 26L33.5 23.5L38 30.5" stroke={detailStroke} strokeWidth="1.6" />
            <circle cx="25.5" cy="21.5" r="1.4" fill={strokeColor} stroke="none" />
            <rect x="16" y="47" width="32" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
          </g>
        )}

        {type === 'b' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <circle cx="32" cy="12" r="3" fill={`url(#${fillGradId})`} />
            <path
              d="M32 15C24.5 20.5 21.5 27.5 23.5 34.5L21 47H43L40.5 34.5C42.5 27.5 39.5 20.5 32 15Z"
              fill={`url(#${fillGradId})`}
            />
            <path d="M28 24L36 30" stroke={detailStroke} strokeWidth="1.8" />
            <line x1="23.5" y1="36.5" x2="40.5" y2="36.5" stroke={detailStroke} strokeWidth="1.5" />
            <rect x="16" y="47" width="32" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
          </g>
        )}

        {type === 'q' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <circle cx="15" cy="19" r="2.6" fill={`url(#${fillGradId})`} />
            <circle cx="23.5" cy="14" r="2.6" fill={`url(#${fillGradId})`} />
            <circle cx="32" cy="11.5" r="2.8" fill={`url(#${fillGradId})`} />
            <circle cx="40.5" cy="14" r="2.6" fill={`url(#${fillGradId})`} />
            <circle cx="49" cy="19" r="2.6" fill={`url(#${fillGradId})`} />
            <path
              d="M16 22L22 36L24 17.5L30.5 34L32 15L33.5 34L40 17.5L42 36L48 22L44 47H20L16 22Z"
              fill={`url(#${fillGradId})`}
            />
            <line x1="21.5" y1="41" x2="42.5" y2="41" stroke={detailStroke} strokeWidth="1.5" />
            <rect x="15.5" y="47" width="33" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
          </g>
        )}

        {type === 'k' && (
          <g stroke={strokeColor} strokeWidth="2.1" strokeLinejoin="round" strokeLinecap="round">
            <path d="M32 8.5V18.5M27.5 13H36.5" stroke={strokeColor} strokeWidth="2.8" />
            <path
              d="M22 25.5C22 20.5 26 18 32 18C38 18 42 20.5 42 25.5C42 29.8 39.5 33 38 36.5L42.5 47H21.5L26 36.5C24.5 33 22 29.8 22 25.5Z"
              fill={`url(#${fillGradId})`}
            />
            <path d="M24 26H40" stroke={detailStroke} strokeWidth="1.5" />
            <line x1="24" y1="39.5" x2="40" y2="39.5" stroke={detailStroke} strokeWidth="1.5" />
            <rect x="15.5" y="47" width="33" height="6.5" rx="2.5" fill={`url(#${fillGradId})`} />
          </g>
        )}
      </svg>
    );
  }

  // Classic Staunton silhouette variant
  return (
    <svg
      viewBox="6 5 52 52"
      fill="none"
      className={className}
      aria-hidden="true"
      style={{ filter: 'drop-shadow(0 2px 2.5px rgba(15, 23, 42, 0.22))' }}
    >
      {defs}
      {type === 'p' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round">
          <circle cx="32" cy="19.5" r="7" fill={`url(#${fillGradId})`} />
          <path d="M24 30C24 27.5 27.5 26.5 32 26.5C36.5 26.5 40 27.5 40 30C40 31.8 38.5 33 37 33.5C38.5 39 42.5 44 45 48H19C21.5 44 25.5 39 27 33.5C25.5 33 24 31.8 24 30Z" fill={`url(#${fillGradId})`} />
          <path d="M16 53.5C16 50.5 18 48 20.5 48H43.5C46 48 48 50.5 48 53.5H16Z" fill={`url(#${fillGradId})`} />
        </g>
      )}
      {type === 'r' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round">
          <path d="M17 14H24V19H28.5V14H35.5V19H40V14H47V23.5L42 27.5V43L46 48H18L22 43V27.5L17 23.5V14Z" fill={`url(#${fillGradId})`} />
          <line x1="22" y1="27.5" x2="42" y2="27.5" stroke={detailStroke} strokeWidth="1.5" />
          <line x1="22" y1="43" x2="42" y2="43" stroke={detailStroke} strokeWidth="1.5" />
          <rect x="15" y="48" width="34" height="5.5" rx="2" fill={`url(#${fillGradId})`} />
        </g>
      )}
      {type === 'n' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M20 48C20 42 24 37.5 26 34.5C22.5 34.5 19.5 36 17.5 33.5C15.5 31 18 25.5 21 21.5C23.5 18 27 15 29 12.5L32.5 15.5C41 16 47 22.5 47 33.5C47 39.5 45 44.5 44.5 48H20Z" fill={`url(#${fillGradId})`} />
          <circle cx="24.5" cy="22.5" r="1.5" fill={strokeColor} stroke="none" />
          <path d="M34 21C39 23.5 42 29 41.5 37" stroke={detailStroke} strokeWidth="1.6" />
          <rect x="16" y="48" width="32" height="5.5" rx="2" fill={`url(#${fillGradId})`} />
        </g>
      )}
      {type === 'b' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="32" cy="11.5" r="3" fill={`url(#${fillGradId})`} />
          <path d="M32 14.5C25 18.5 21 25 22 32C22.5 36 25 38.5 25 40.5L20 48H44L39 40.5C39 38.5 41.5 36 42 32C43 25 39 18.5 32 14.5Z" fill={`url(#${fillGradId})`} />
          <path d="M32 21.5V29.5M28 25.5H36" stroke={detailStroke} strokeWidth="1.8" />
          <rect x="16" y="48" width="32" height="5.5" rx="2" fill={`url(#${fillGradId})`} />
        </g>
      )}
      {type === 'q' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round">
          <circle cx="13.5" cy="21" r="2.5" fill={`url(#${fillGradId})`} />
          <circle cx="22.5" cy="14.5" r="2.5" fill={`url(#${fillGradId})`} />
          <circle cx="32" cy="12" r="2.7" fill={`url(#${fillGradId})`} />
          <circle cx="41.5" cy="14.5" r="2.5" fill={`url(#${fillGradId})`} />
          <circle cx="50.5" cy="21" r="2.5" fill={`url(#${fillGradId})`} />
          <path d="M15 24L22 36L23.5 18L30.5 34.5L32 15.5L33.5 34.5L40.5 18L42 36L49 24L44 48H20L15 24Z" fill={`url(#${fillGradId})`} />
          <path d="M21 43C25.5 41 38.5 41 43 43" stroke={detailStroke} strokeWidth="1.5" />
          <rect x="15.5" y="48" width="33" height="5.5" rx="2" fill={`url(#${fillGradId})`} />
        </g>
      )}
      {type === 'k' && (
        <g stroke={strokeColor} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round">
          <path d="M32 8V18M27.5 12.5H36.5" stroke={strokeColor} strokeWidth="2.8" />
          <path d="M32 19C26.5 19 23 22 23 26C23 29.5 25 32 25 35C22.5 34 19 30 19 25C19 20.5 23 18 27 20C29 21 30.5 22.5 32 24C33.5 22.5 35 21 37 20C41 18 45 20.5 45 25C45 30 41.5 34 39 35C39 32 41 29.5 41 26C41 22 37.5 19 32 19Z" fill={`url(#${fillGradId})`} />
          <path d="M20 35C23 39 22 44 20 48H44C42 44 41 39 44 35C38.5 37.5 25.5 37.5 20 35Z" fill={`url(#${fillGradId})`} />
          <rect x="15.5" y="48" width="33" height="5.5" rx="2" fill={`url(#${fillGradId})`} />
        </g>
      )}
    </svg>
  );
};
