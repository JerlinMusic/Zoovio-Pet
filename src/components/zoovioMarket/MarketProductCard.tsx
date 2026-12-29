import React from 'react';
import { Heart, ShoppingBag } from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import type { MarketProductRecord } from '../../market/types.ts';
import { MarketProductImage } from './MarketProductImage';

interface MarketProductCardProps {
  product: MarketProductRecord;
  providerName?: string;
  providerVerified?: boolean;
  categoryName?: string;
  favorite: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onAdd: () => void;
  compareSelected?: boolean;
  onToggleCompare?: () => void;
}

export const MarketProductCard: React.FC<MarketProductCardProps> = ({
  product,
  providerName,
  providerVerified = true,
  categoryName,
  favorite,
  onOpen,
  onToggleFavorite,
  onAdd,
  compareSelected,
  onToggleCompare,
}) => {
  const available = product.stock > 0;
  const lowStock = available && product.stock <= 5;
  return (
    <article className="zml-card">
      <button type="button" className="zml-card-media" onClick={onOpen} aria-label={`Ver ficha de ${product.name}`}>
        <MarketProductImage src={product.photoUrls[0]} alt={product.name} />
      </button>
      <div className="zml-card-body">
        <div className="zml-badge-row">
          {product.brand ? <span className="zml-badge">{product.brand}</span> : null}
          {categoryName ? <span className="zml-badge is-soft">{categoryName}</span> : null}
          {providerVerified ? <span className="zml-badge is-verified">Proveedor verificado</span> : null}
        </div>
        <strong className="zml-card-title">{product.name}</strong>
        <span className="zml-muted">{providerName || 'Proveedor aliado'}</span>
        <span className="zml-price">{formatMarketCop(product.priceCop)}</span>
        <span className={`zml-stock tabular-nums ${!available ? 'is-out' : lowStock ? 'is-low' : 'is-ok'}`}>
          {!available
            ? 'Agotado · Sin existencias'
            : lowStock
              ? `Pocas unidades · ${product.stock}`
              : `Disponible · ${product.stock} unidades`}
        </span>
        <div className="zml-actions">
          <button type="button" className="pp-btn" onClick={onOpen}>Ver ficha</button>
          <button
            type="button"
            className="pp-btn"
            onClick={onAdd}
            disabled={!available}
            aria-label={available ? `Agregar ${product.name} al carrito` : `${product.name} agotado`}
          >
            <ShoppingBag size={14} aria-hidden="true" />
            {available ? 'Agregar' : 'Agotado'}
          </button>
          <button
            type="button"
            className="pp-btn alt"
            onClick={onToggleFavorite}
            aria-pressed={favorite}
            aria-label={favorite ? `Quitar ${product.name} de favoritos` : `Guardar ${product.name} en favoritos`}
          >
            <Heart size={14} aria-hidden="true" fill={favorite ? 'currentColor' : 'none'} />
            {favorite ? 'Guardado' : 'Favorito'}
          </button>
          {onToggleCompare ? (
            <button type="button" className="pp-btn alt" onClick={onToggleCompare} aria-pressed={compareSelected}>
              {compareSelected ? 'En comparación' : 'Comparar'}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
};
