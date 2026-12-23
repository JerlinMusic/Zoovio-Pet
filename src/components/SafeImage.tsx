import { useState } from 'react';
import { AvatarInitial } from './AvatarInitial';

interface SafeImageProps {
  src?: string;
  alt: string;
  className?: string;
  fallbackType?: 'pet' | 'clinic';
  fallbackLabel?: string;
}

export function SafeImage({
  src,
  alt,
  className = '',
  fallbackLabel,
}: SafeImageProps) {
  const [failedSrc, setFailedSrc] = useState<string | undefined>();

  if (!src || failedSrc === src) {
    return (
      <div
        role="img"
        aria-label={alt}
        className={`zoovio-safe-avatar flex items-center justify-center ${className}`}
      >
        <AvatarInitial name={fallbackLabel || alt} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailedSrc(src)}
      className={className}
    />
  );
}
