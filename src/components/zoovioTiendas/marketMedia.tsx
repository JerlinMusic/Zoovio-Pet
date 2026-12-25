import React, { useState } from 'react';
import { ShoppingBag } from 'lucide-react';
import type { MarketVisualKey } from '../../lib/zoovioMarket';

import foodImg from '../../assets/images/tiendas_food_nutrition_1798092047966.jpg';
import apparelImg from '../../assets/images/tiendas_pet_apparel_1798092048331.jpg';
import toysImg from '../../assets/images/tiendas_toys_enrichment_1798092048541.jpg';
import bedsImg from '../../assets/images/tiendas_beds_comfort_1798092048659.jpg';
import groomingImg from '../../assets/images/tiendas_grooming_spa_1798092049217.jpg';
import vetCareImg from '../../assets/images/market_vet_care_1798140621282.jpg';
import clinicServiceImg from '../../assets/images/market_clinic_service_1798140621832.jpg';
import heroImg from '../../assets/images/market_wellness_hero_1798140665595.jpg';

export const MARKET_VISUAL_ASSETS: Record<MarketVisualKey, string> = {
  food: foodImg,
  apparel: apparelImg,
  toys: toysImg,
  beds: bedsImg,
  grooming: groomingImg,
  vet_care: vetCareImg,
  clinic_service: clinicServiceImg,
  hero: heroImg,
};

export interface SafeMarketImageProps {
  visualKey: MarketVisualKey;
  alt: string;
  className?: string;
  loading?: 'lazy' | 'eager';
}

export const SafeMarketImage: React.FC<SafeMarketImageProps> = ({
  visualKey,
  alt,
  className = '',
  loading = 'lazy',
}) => {
  const [failed, setFailed] = useState(false);
  const src = MARKET_VISUAL_ASSETS[visualKey];

  if (!src || failed) {
    return (
      <div
        className={`zm-image-fallback ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShoppingBag size={26} strokeWidth={1.6} aria-hidden="true" />
        <span>{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading={loading}
      onError={() => setFailed(true)}
      className={`zm-image ${className}`}
    />
  );
};
