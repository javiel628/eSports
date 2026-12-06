import React, { useState } from 'react';
import { Shield, User } from 'lucide-react';

interface ResilientImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  variant?: 'avatar' | 'banner';
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  variant = 'banner',
  fallbackLabel = '',
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    if (variant === 'avatar') {
      return (
        <div
          className={`flex items-center justify-center bg-gradient-to-br from-[#0F1730] to-[#1D6FFF]/30 border border-[#1E2D52] text-[#00E5FF] font-display font-bold select-none ${className}`}
          aria-label={alt}
        >
          {fallbackLabel ? (
            <span className="text-xs uppercase">{fallbackLabel.slice(0, 2)}</span>
          ) : (
            <User className="w-4 h-4" />
          )}
        </div>
      );
    }

    return (
      <div
        className={`flex flex-col items-center justify-center bg-gradient-to-br from-[#0A1024] via-[#0F1730] to-[#1D6FFF]/20 border border-[#1E2D52] text-slate-300 ${className}`}
        aria-label={alt}
      >
        <Shield className="w-8 h-8 text-[#00E5FF]/70 mb-2" />
        <span className="text-xs font-display tracking-wide text-slate-300 px-4 text-center">
          {fallbackLabel || alt}
        </span>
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
    />
  );
}
