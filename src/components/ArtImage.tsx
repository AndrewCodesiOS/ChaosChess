import React, { useState } from 'react';

interface ArtImageProps {
  src: string;
  alt: string;
  title?: string;
  className?: string;
}

/**
 * Resilient image wrapper enforcing referrerPolicy and styled architectural fallback
 * so no broken image frame can ever appear.
 */
export const ArtImage: React.FC<ArtImageProps> = ({
  src,
  alt,
  title,
  className = 'w-full h-full object-cover',
}) => {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-4 text-center ${className}`}
        role="img"
        aria-label={alt}
      >
        <svg className="w-8 h-8 text-teal-400/70 mb-2" viewBox="0 0 32 32" fill="none">
          <rect x="6" y="6" width="20" height="20" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M16 10L22 16L16 22L10 16L16 10Z" stroke="currentColor" strokeWidth="1.5" />
        </svg>
        {title && <span className="font-display text-xs text-slate-200">{title}</span>}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
      loading="lazy"
    />
  );
};
