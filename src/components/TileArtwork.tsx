import React from 'react';
import type { TileEffectId } from '../types/chess';

interface TileArtworkProps {
  id: TileEffectId;
  className?: string;
}

/**
 * Minimalist geometric SVG emblems styled to match the sculpted ChessPiece vector set.
 * Zero raster photos — crisp at every resolution in light and dark mode.
 */
export const TileArtwork: React.FC<TileArtworkProps> = ({ id, className = 'w-12 h-12' }) => {
  const uid = `tile-art-${id}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={`${uid}-stone`} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#F8FAFC" />
          <stop offset="55%" stopColor="#CBD5E1" />
          <stop offset="100%" stopColor="#64748B" />
        </linearGradient>
        <linearGradient id={`${uid}-dark`} x1="15%" y1="10%" x2="85%" y2="90%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#0F172A" />
        </linearGradient>
      </defs>

      {id === 'false_floor' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Dark chasm pit */}
          <polygon
            points="16,22 48,22 54,48 10,48"
            fill={`url(#${uid}-dark)`}
            stroke="#DC2626"
            strokeWidth="2"
          />
          {/* Left swinging trapdoor leaf */}
          <polygon
            points="16,22 25,22 22,42 10,48"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="1.9"
          />
          {/* Right swinging trapdoor leaf */}
          <polygon
            points="48,22 39,22 42,42 54,48"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="1.9"
          />
          {/* Downward drop arrows into chasm */}
          <path d="M32 14V37" stroke="#EF4444" strokeWidth="2.4" />
          <path d="M26.5 31.5L32 37.5L37.5 31.5" stroke="#EF4444" strokeWidth="2.4" />
          <ellipse cx="32" cy="44" rx="7" ry="2.2" fill="#DC2626" fillOpacity="0.45" />
        </g>
      )}

      {id === 'stasis_snare' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Outer frost octagon */}
          <polygon
            points="32,8 49,15 56,32 49,49 32,56 15,49 8,32 15,15"
            fill="#0284C7"
            fillOpacity="0.14"
            stroke="#38BDF8"
            strokeWidth="2"
          />
          {/* Crossed frost axes */}
          <path d="M32 12V52M12 32H52M18 18L46 46M46 18L18 46" stroke="#38BDF8" strokeWidth="1.5" strokeOpacity="0.55" />
          {/* Sculpted central diamond lock */}
          <polygon
            points="32,20 44,32 32,44 20,32"
            fill={`url(#${uid}-stone)`}
            stroke="#0F172A"
            strokeWidth="2.1"
          />
          <circle cx="32" cy="32" r="4" fill="#0284C7" />
        </g>
      )}

      {id === 'phantom_warp' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <circle cx="32" cy="32" r="22" stroke="#8B5CF6" strokeWidth="2" strokeDasharray="7 5" />
          <ellipse
            cx="32"
            cy="32"
            rx="16"
            ry="10"
            transform="rotate(-28 32 32)"
            fill="#7C3AED"
            fillOpacity="0.16"
            stroke="#A78BFA"
            strokeWidth="2"
          />
          <ellipse
            cx="32"
            cy="32"
            rx="16"
            ry="10"
            transform="rotate(28 32 32)"
            stroke="#7C3AED"
            strokeWidth="2"
          />
          {/* Core rift diamond */}
          <polygon
            points="32,23 39,32 32,41 25,32"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="2"
          />
        </g>
      )}

      {id === 'shatter_hex' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Left cracked crown half */}
          <path
            d="M14 44L17 20L27 28L25 44H14Z"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="2"
          />
          {/* Right cracked crown half offset */}
          <path
            d="M50 44L47 20L37 28L39 44H50Z"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="2"
          />
          {/* Jagged fracture bolt down the middle */}
          <path d="M34 11L28 24L35 30L29 48" stroke="#F43F5E" strokeWidth="2.6" />
          {/* Flying geometric shards */}
          <polygon points="20,13 24,11 23,16" fill="#F43F5E" />
          <polygon points="45,14 49,17 44,19" fill="#F43F5E" />
          <rect x="14" y="48" width="36" height="5" rx="2" fill={`url(#${uid}-dark)`} stroke="#F43F5E" strokeWidth="1.6" />
        </g>
      )}

      {id === 'tempo_surge' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          <circle cx="32" cy="32" r="22" fill="#D97706" fillOpacity="0.13" stroke="#F59E0B" strokeWidth="2" />
          {/* Twin upward speed chevrons */}
          <path
            d="M20 34L32 21L44 34"
            stroke="#F59E0B"
            strokeWidth="3"
          />
          <path
            d="M20 45L32 32L44 45"
            stroke={`url(#${uid}-stone)`}
            strokeWidth="3.2"
          />
          <circle cx="32" cy="14" r="3" fill="#F59E0B" />
        </g>
      )}

      {id === 'aegis_ward' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Hexagonal outer aura */}
          <polygon
            points="32,8 52,19 52,41 32,56 12,41 12,19"
            fill="#0F766E"
            fillOpacity="0.16"
            stroke="#2DD4BF"
            strokeWidth="2"
          />
          {/* Sculpted inner Extra Life shield */}
          <polygon
            points="32,13 46,21 46,38 32,49 18,38 18,21"
            fill={`url(#${uid}-stone)`}
            stroke="#0F172A"
            strokeWidth="2.1"
          />
          {/* Crisp heart emblem inside shield */}
          <path
            d="M32 39.5C32 39.5 23.5 33.8 23.5 28.2C23.5 25.3 25.7 23.2 28.3 23.2C30.1 23.2 31.4 24.2 32 25.5C32.6 24.2 33.9 23.2 35.7 23.2C38.3 23.2 40.5 25.3 40.5 28.2C40.5 33.8 32 39.5 32 39.5Z"
            fill="#14B8A6"
            stroke="#0F172A"
            strokeWidth="1.6"
          />
        </g>
      )}

      {id === 'line_barrier' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Crosshair energy beams */}
          <rect x="27" y="8" width="10" height="48" rx="3" fill="#0D9488" fillOpacity="0.22" stroke="#2DD4BF" strokeWidth="1.8" />
          <rect x="8" y="27" width="48" height="10" rx="3" fill="#0D9488" fillOpacity="0.22" stroke="#2DD4BF" strokeWidth="1.8" />
          {/* Core barrier pylon */}
          <rect x="22" y="22" width="20" height="20" rx="4" fill={`url(#${uid}-stone)`} stroke="#0F172A" strokeWidth="2.1" />
          <path d="M32 13V51M13 32H51" stroke="#0F766E" strokeWidth="2" strokeDasharray="3 3" />
          <circle cx="32" cy="32" r="4" fill="#14B8A6" stroke="#0F172A" strokeWidth="1.5" />
        </g>
      )}

      {id === 'chosen_one' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Sovereign golden halo */}
          <circle cx="32" cy="32" r="22" fill="#EAB308" fillOpacity="0.15" stroke="#FACC15" strokeWidth="2" />
          {/* Radiant crown rays */}
          <path d="M32 9V14M16 16L19.5 19.5M48 16L44.5 19.5" stroke="#FACC15" strokeWidth="2.2" />
          {/* Sculpted Queen Crown */}
          <path
            d="M16 44L13 24L23 31L32 17L41 31L51 24L48 44H16Z"
            fill={`url(#${uid}-stone)`}
            stroke="#0F172A"
            strokeWidth="2.1"
          />
          <rect x="16" y="44" width="32" height="6" rx="2" fill="#EAB308" stroke="#0F172A" strokeWidth="1.9" />
          <circle cx="32" cy="15.5" r="2.6" fill="#FACC15" stroke="#0F172A" strokeWidth="1.4" />
        </g>
      )}

      {id === 'shadow_cloak' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Stealth mist ring */}
          <circle cx="32" cy="32" r="22" fill="#4F46E5" fillOpacity="0.16" stroke="#818CF8" strokeWidth="2" strokeDasharray="6 4" />
          {/* Cloaked hood silhouette */}
          <path
            d="M32 13C22 16 17 26 15 47C21 43 26 42 32 42C38 42 43 43 49 47C47 26 42 16 32 13Z"
            fill={`url(#${uid}-dark)`}
            stroke="#818CF8"
            strokeWidth="2.1"
          />
          {/* Subtle veiled crescent */}
          <path
            d="M27 29C29.5 26.5 34.5 26.5 37 29"
            stroke="#C7D2FE"
            strokeWidth="2.2"
          />
          <circle cx="28" cy="33" r="1.8" fill="#A5B4FC" />
          <circle cx="36" cy="33" r="1.8" fill="#A5B4FC" />
        </g>
      )}

      {id === 'poison_curse' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Toxic outer ring */}
          <circle cx="32" cy="32" r="22" fill="#65A30D" fillOpacity="0.16" stroke="#84CC16" strokeWidth="2" />
          {/* Sculpted venom flask */}
          <path
            d="M27 14H37V22L47 40C48.8 43.2 46.5 47 42.8 47H21.2C17.5 47 15.2 43.2 17 40L27 22V14Z"
            fill={`url(#${uid}-stone)`}
            stroke="#0F172A"
            strokeWidth="2.1"
          />
          {/* Glowing lime poison level */}
          <path
            d="M20.5 36.5C25 34.5 39 38.5 43.5 36.5L46 41C47.2 43.2 45.6 46 43 46H21C18.4 46 16.8 43.2 18 41L20.5 36.5Z"
            fill="#84CC16"
            stroke="#0F172A"
            strokeWidth="1.5"
          />
          {/* Flask neck stopper + rising bubbles */}
          <rect x="25" y="11" width="14" height="4" rx="1.5" fill={`url(#${uid}-dark)`} stroke="#0F172A" strokeWidth="1.5" />
          <circle cx="29" cy="31" r="2" fill="#A3E635" />
          <circle cx="35.5" cy="27.5" r="1.6" fill="#BEF264" />
        </g>
      )}

      {id === 'pawn_ascension' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Rising light pillars */}
          <path d="M22 48V18M42 48V18" stroke="#EAB308" strokeWidth="1.8" strokeDasharray="3 3" strokeOpacity="0.7" />
          {/* Crowned diamond */}
          <polygon
            points="32,10 40,22 32,34 24,22"
            fill="#FACC15"
            stroke="#1E293B"
            strokeWidth="2"
          />
          {/* Architectural stepped plinth */}
          <path
            d="M24 38H40L44 46H20L24 38Z"
            fill={`url(#${uid}-stone)`}
            stroke="#1E293B"
            strokeWidth="2"
          />
          <rect x="16" y="46" width="32" height="6" rx="2" fill={`url(#${uid}-stone)`} stroke="#1E293B" strokeWidth="2" />
        </g>
      )}

      {id === 'reinforce' && (
        <g strokeLinejoin="round" strokeLinecap="round">
          {/* Summoning diamond halo */}
          <polygon
            points="32,9 55,32 32,55 9,32"
            fill="#059669"
            fillOpacity="0.14"
            stroke="#34D399"
            strokeWidth="2"
          />
          {/* Back twin pawn */}
          <circle cx="40" cy="25" r="5" fill="#10B981" stroke="#0F172A" strokeWidth="1.8" />
          <path d="M34 44L36.5 32H43.5L46 44H34Z" fill="#10B981" stroke="#0F172A" strokeWidth="1.8" />
          {/* Front sculpted pawn */}
          <circle cx="26" cy="24" r="6" fill={`url(#${uid}-stone)`} stroke="#0F172A" strokeWidth="2" />
          <path d="M19 46L22 32H30L33 46H19Z" fill={`url(#${uid}-stone)`} stroke="#0F172A" strokeWidth="2" />
          <rect x="16" y="46" width="20" height="5" rx="2" fill={`url(#${uid}-stone)`} stroke="#0F172A" strokeWidth="1.9" />
        </g>
      )}
    </svg>
  );
};
