import { Building2, User } from 'lucide-react';
import { useState } from 'react';

interface ResilientImageProps {
  src: string;
  alt: string;
  className?: string;
  variant?: 'property' | 'avatar';
  fallbackLabel?: string;
}

export function ResilientImage({
  src,
  alt,
  className = '',
  variant = 'property',
  fallbackLabel,
}: ResilientImageProps) {
  const [failed, setFailed] = useState(false);

  if (failed || !src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`flex flex-col items-center justify-center bg-slate-100 text-slate-500 border border-slate-200 ${className}`}
      >
        {variant === 'avatar' ? (
          <User className="w-5 h-5 text-slate-400" />
        ) : (
          <>
            <Building2 className="w-7 h-7 text-slate-400 mb-1.5" />
            {fallbackLabel ? (
              <span className="text-xs font-medium text-slate-500 px-3 text-center truncate max-w-full">
                {fallbackLabel}
              </span>
            ) : null}
          </>
        )}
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
