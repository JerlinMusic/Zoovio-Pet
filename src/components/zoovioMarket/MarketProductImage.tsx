import React, { useState } from 'react';

interface MarketProductImageProps {
  src?: string;
  alt: string;
  className?: string;
}

export const MarketProductImage: React.FC<MarketProductImageProps> = ({ src, alt, className }) => {
  const [failed, setFailed] = useState(!src);

  if (failed || !src) {
    return <div className={`zml-photo-fallback ${className || ''}`.trim()} role="img" aria-label={alt} />;
  }

  return (
    <img
      className={className}
      src={src}
      alt={alt}
      loading="lazy"
      decoding="async"
      width={640}
      height={480}
      onError={() => setFailed(true)}
    />
  );
};
