import React from 'react';
import { Heart, LayoutGrid, Package, ShoppingBag, Store, Tags } from 'lucide-react';

export type MarketStoreSection = 'tiendas' | 'tienda' | 'categorias' | 'favoritos' | 'carrito' | 'pedidos';

const ITEMS: Array<{ id: MarketStoreSection; label: string; Icon: typeof Store }> = [
  { id: 'tiendas', label: 'Tiendas', Icon: Store },
  { id: 'tienda', label: 'Catálogo', Icon: LayoutGrid },
  { id: 'categorias', label: 'Categorías', Icon: Tags },
  { id: 'favoritos', label: 'Favoritos', Icon: Heart },
  { id: 'carrito', label: 'Carrito', Icon: ShoppingBag },
  { id: 'pedidos', label: 'Pedidos', Icon: Package },
];

interface MarketStoreNavProps {
  section: MarketStoreSection;
  favoritesCount: number;
  onChange: (section: MarketStoreSection) => void;
  publicMode?: boolean;
  canShop?: boolean;
}

export const MarketStoreNav: React.FC<MarketStoreNavProps> = ({ section, favoritesCount, onChange, publicMode = false, canShop = true }) => {
  const visibleItems = publicMode
    ? ITEMS.filter((item) => item.id === 'tiendas' || item.id === 'tienda' || item.id === 'categorias' || (canShop && ['favoritos', 'carrito', 'pedidos'].includes(item.id)))
    : ITEMS.filter((item) => item.id !== 'tiendas');
  return (
    <nav className="zml-store-nav" aria-label="Navegación de Zoovio Market">
      <p className="zml-store-nav-brand">Zoovio Market</p>
      <div className="zml-store-nav-list">
        {visibleItems.map(({ id, label, Icon }) => (
          <button
            key={id}
            type="button"
            className={`zml-store-nav-item ${section === id ? 'is-active' : ''}`}
            aria-current={section === id ? 'page' : undefined}
            onClick={() => onChange(id)}
          >
            <Icon size={16} aria-hidden="true" />
            <span>{id === 'favoritos' ? `${label} (${favoritesCount})` : label}</span>
          </button>
        ))}
      </div>
      <p className="zml-store-nav-note">
        <LayoutGrid size={14} aria-hidden="true" /> Catálogo oficial multivendedor
      </p>
    </nav>
  );
};
