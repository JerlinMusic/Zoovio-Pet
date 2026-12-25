import React, { useEffect, useMemo, useState } from 'react';
import { Heart, Search, Store } from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import { readMarketFavorites, toggleMarketFavorite } from '../../market/favorites.ts';
import { addMarketCartItem, fetchMarketCategories, fetchMarketProductDetail, fetchMarketProducts } from '../../market/marketApi.ts';
import { MarketLiveCartPanel } from './MarketLiveCartPanel';
import { MarketLiveAiPanel } from './MarketLiveAiPanel';
import { MarketLiveGrowthPanel } from './MarketLiveGrowthPanel';
import type { MarketPetProfileInput } from '../../market/intelligence.ts';
import {
  MARKET_SPECIES_LABELS,
  type MarketCategoryRecord,
  type MarketLiveSpecies,
  type MarketProductRecord,
  type MarketProviderPublic,
} from '../../market/types.ts';
import './zoovio-market-live.css';

interface MarketLivePublicStoreProps {
  userUid?: string;
  getIdToken?: () => Promise<string | undefined | null>;
  demoCommerce?: boolean;
  pets?: MarketPetProfileInput[];
  onStatusMessage?: (msg: string) => void;
}

export const MarketLivePublicStore: React.FC<MarketLivePublicStoreProps> = ({ userUid, getIdToken, demoCommerce = false, pets = [], onStatusMessage }) => {
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [providers, setProviders] = useState<MarketProviderPublic[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [species, setSpecies] = useState<MarketLiveSpecies | ''>('');
  const [brand, setBrand] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [favorites, setFavorites] = useState<string[]>(() => readMarketFavorites(userUid));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    product: MarketProductRecord;
    provider: MarketProviderPublic | null;
    related: MarketProductRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoItems, setDemoItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const toggleCompare = (productId: string) => {
    setCompareIds((current) => {
      if (current.includes(productId)) return current.filter((id) => id !== productId);
      if (current.length >= 4) return current;
      return [...current, productId];
    });
  };
  const addDemoItem = (productId: string) => {
    setDemoItems((current) => {
      const existing = current.find((item) => item.productId === productId);
      if (existing) return current.map((item) => (item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item));
      return [...current, { productId, quantity: 1 }];
    });
  };

  const parentCategories = categories.filter((category) => !category.parentId);
  const childCategories = categories.filter((category) => category.parentId === categoryId);
  const providersById = useMemo(() => new Map(providers.map((provider) => [provider.id, provider])), [providers]);

  useEffect(() => {
    setFavorites(readMarketFavorites(userUid));
  }, [userUid]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      fetchMarketCategories(),
      fetchMarketProducts({
        q: query,
        categoryId,
        subcategory,
        species,
        brand,
        minPriceCop: minPrice,
        maxPriceCop: maxPrice,
      }),
    ])
      .then(([nextCategories, catalog]) => {
        if (cancelled) return;
        setCategories(nextCategories);
        setProducts(catalog.products);
        setProviders(catalog.providers);
        setBrands(catalog.brands);
        setError('');
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'No se pudo cargar el marketplace.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [query, categoryId, subcategory, species, brand, minPrice, maxPrice]);

  useEffect(() => {
    if (!selectedId) {
      setDetail(null);
      return;
    }
    let cancelled = false;
    fetchMarketProductDetail(selectedId)
      .then((payload) => {
        if (!cancelled) setDetail(payload);
      })
      .catch((err: unknown) => {
        if (!cancelled) onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo abrir la ficha.');
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId, onStatusMessage]);

  const visibleProducts = onlyFavorites ? products.filter((product) => favorites.includes(product.id)) : products;
  const featured = products.filter((product) => product.featured).slice(0, 4);

  return (
    <div className="zml-shell">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Market · Tienda multivendedor</p>
        <h2 className="zml-title">Catálogo oficial de proveedores y comercios aliados</h2>
        <p className="zml-muted">
          Solo aparecen productos publicados por proveedores aprobados. El carrito es multivendedor, el total se calcula en servidor y el pago queda pendiente hasta la confirmación firmada de la pasarela.
        </p>
      </section>

      <section className="zml-panel">
        <div className="zml-toolbar">
          <label className="zml-muted" htmlFor="zmlSearch">
            <Search size={15} aria-hidden="true" /> Buscar
          </label>
          <input
            id="zmlSearch"
            className="zml-input"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Producto, marca o proveedor"
          />
          <button type="button" className={`pp-btn ${onlyFavorites ? '' : 'alt'}`} onClick={() => setOnlyFavorites((value) => !value)}>
            <Heart size={15} aria-hidden="true" />
            Favoritos ({favorites.length})
          </button>
        </div>

        <div className="zml-chip-row" role="group" aria-label="Categorías">
          <button type="button" className={`zml-chip ${!categoryId ? 'is-active' : ''}`} onClick={() => { setCategoryId(''); setSubcategory(''); }}>
            Todas
          </button>
          {parentCategories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`zml-chip ${categoryId === category.id ? 'is-active' : ''}`}
              onClick={() => {
                setCategoryId(category.id);
                setSubcategory('');
              }}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="zml-filters">
          <select className="zml-select" aria-label="Subcategoría" value={subcategory} onChange={(event) => setSubcategory(event.target.value)}>
            <option value="">Subcategoría</option>
            {childCategories.map((category) => (
              <option key={category.id} value={category.name}>{category.name}</option>
            ))}
          </select>
          <select className="zml-select" aria-label="Especie" value={species} onChange={(event) => setSpecies(event.target.value as MarketLiveSpecies | '')}>
            <option value="">Especie</option>
            {Object.entries(MARKET_SPECIES_LABELS).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
          <select className="zml-select" aria-label="Marca" value={brand} onChange={(event) => setBrand(event.target.value)}>
            <option value="">Marca</option>
            {brands.map((item) => (
              <option key={item} value={item}>{item}</option>
            ))}
          </select>
          <input className="zml-input" inputMode="numeric" placeholder="Precio mín." value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
          <input className="zml-input" inputMode="numeric" placeholder="Precio máx." value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
        </div>
      </section>

      <MarketLiveAiPanel
        products={products}
        providers={providers}
        pets={pets}
        getIdToken={getIdToken}
        demoCommerce={demoCommerce}
        compareIds={compareIds}
        onToggleCompare={toggleCompare}
        onOpenProduct={setSelectedId}
        onDemoAdd={addDemoItem}
        onStatusMessage={onStatusMessage}
      />

      <MarketLiveGrowthPanel
        getIdToken={getIdToken}
        demoCommerce={demoCommerce}
        products={products}
        onStatusMessage={onStatusMessage}
      />

      <MarketLiveCartPanel
        getIdToken={getIdToken}
        demoCommerce={demoCommerce}
        demoProducts={products.slice(0, 4)}
        demoProviderNames={Object.fromEntries(providers.map((provider) => [provider.id, provider.commercialName]))}
        demoItems={demoItems}
        onDemoAdd={addDemoItem}
        onStatusMessage={onStatusMessage}
      />

      {featured.length > 0 && !onlyFavorites ? (
        <section className="zml-panel">
          <h3>Productos destacados</h3>
          <div className="zml-grid">
            {featured.map((product) => (
              <ProductCard
                key={`featured-${product.id}`}
                product={product}
                providerName={providersById.get(product.providerId)?.commercialName}
                favorite={favorites.includes(product.id)}
                onOpen={() => setSelectedId(product.id)}
                onToggleFavorite={() => setFavorites(toggleMarketFavorite(userUid, product.id))}
                onAdd={async () => {
                  if (demoCommerce || !getIdToken) {
                    addDemoItem(product.id);
                    onStatusMessage?.(`«${product.name}» se agregó al carrito de demostración.`);
                    return;
                  }
                  try {
                    await addMarketCartItem(getIdToken, product.id, 1);
                    onStatusMessage?.(`«${product.name}» se agregó al carrito oficial.`);
                  } catch (err) {
                    onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo agregar al carrito.');
                  }
                }}
                compareSelected={compareIds.includes(product.id)}
                onToggleCompare={() => toggleCompare(product.id)}
              />
            ))}
          </div>
        </section>
      ) : null}

      <section className="zml-panel">
        <h3>Catálogo</h3>
        {loading ? <p className="zml-muted">Cargando catálogo oficial…</p> : null}
        {error ? <p className="zml-status">{error}</p> : null}
        {!loading && visibleProducts.length === 0 ? (
          <div className="zml-empty">
            <Store size={22} aria-hidden="true" />
            <p>Aún no hay productos publicados con estos filtros. El catálogo de demostración sigue disponible en la pestaña Catálogo.</p>
          </div>
        ) : (
          <div className="zml-grid">
            {visibleProducts.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                providerName={providersById.get(product.providerId)?.commercialName}
                favorite={favorites.includes(product.id)}
                onOpen={() => setSelectedId(product.id)}
                onToggleFavorite={() => setFavorites(toggleMarketFavorite(userUid, product.id))}
                onAdd={async () => {
                  if (demoCommerce || !getIdToken) {
                    addDemoItem(product.id);
                    onStatusMessage?.(`«${product.name}» se agregó al carrito de demostración.`);
                    return;
                  }
                  try {
                    await addMarketCartItem(getIdToken, product.id, 1);
                    onStatusMessage?.(`«${product.name}» se agregó al carrito oficial.`);
                  } catch (err) {
                    onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo agregar al carrito.');
                  }
                }}
                compareSelected={compareIds.includes(product.id)}
                onToggleCompare={() => toggleCompare(product.id)}
              />
            ))}
          </div>
        )}
      </section>

      {detail ? (
        <section className="zml-panel" aria-live="polite">
          <div className="zml-actions">
            <button type="button" className="pp-btn alt" onClick={() => setSelectedId(null)}>Cerrar ficha</button>
            <button type="button" className="pp-btn" onClick={() => setFavorites(toggleMarketFavorite(userUid, detail.product.id))}>
              {favorites.includes(detail.product.id) ? 'Quitar de favoritos' : 'Guardar en favoritos'}
            </button>
            <button
              type="button"
              className="pp-btn"
              onClick={async () => {
                if (demoCommerce || !getIdToken) {
                  addDemoItem(detail.product.id);
                  onStatusMessage?.(`«${detail.product.name}» se agregó al carrito de demostración.`);
                  return;
                }
                try {
                  await addMarketCartItem(getIdToken, detail.product.id, 1);
                  onStatusMessage?.(`«${detail.product.name}» se agregó al carrito oficial.`);
                } catch (err) {
                  onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo agregar al carrito.');
                }
              }}
            >
              Agregar al carrito
            </button>
          </div>
          <h3>{detail.product.name}</h3>
          <p className="zml-price">{formatMarketCop(detail.product.priceCop)}</p>
          <p>{detail.product.description}</p>
          <p className="zml-muted">
            {detail.product.brand} · {detail.product.subcategory || 'General'} · Stock {detail.product.stock} · {detail.provider?.commercialName || 'Proveedor'}
          </p>
          <p className="zml-muted">Especies: {detail.product.species.map((item) => MARKET_SPECIES_LABELS[item]).join(', ')}</p>
          {detail.product.photoUrls[0] ? <img src={detail.product.photoUrls[0]} alt={detail.product.name} /> : null}
          {detail.related.length > 0 ? (
            <>
              <h4>Productos relacionados</h4>
              <div className="zml-grid">
                {detail.related.map((product) => (
                  <ProductCard
                    key={`related-${product.id}`}
                    product={product}
                    providerName={providersById.get(product.providerId)?.commercialName}
                    favorite={favorites.includes(product.id)}
                    onOpen={() => setSelectedId(product.id)}
                    onToggleFavorite={() => setFavorites(toggleMarketFavorite(userUid, product.id))}
                    onAdd={() => undefined}
                  />
                ))}
              </div>
            </>
          ) : null}
        </section>
      ) : null}
    </div>
  );
};

function ProductCard(props: {
  product: MarketProductRecord;
  providerName?: string;
  favorite: boolean;
  onOpen: () => void;
  onToggleFavorite: () => void;
  onAdd: () => void;
  compareSelected?: boolean;
  onToggleCompare?: () => void;
}) {
  return (
    <article className="zml-card">
      {props.product.photoUrls[0] ? (
        <img src={props.product.photoUrls[0]} alt="" />
      ) : (
        <div className="zml-photo-fallback" aria-hidden="true" />
      )}
      <div className="zml-card-body">
        <strong>{props.product.name}</strong>
        <span className="zml-muted">{props.product.brand} · {props.providerName || 'Proveedor aliado'}</span>
        <span className="zml-price">{formatMarketCop(props.product.priceCop)}</span>
        <span className="zml-muted">{props.product.stock > 0 ? `${props.product.stock} disponibles` : 'Sin existencias'}</span>
        <div className="zml-actions">
          <button type="button" className="pp-btn" onClick={props.onOpen}>Ver ficha</button>
          <button type="button" className="pp-btn" onClick={props.onAdd} disabled={props.product.stock <= 0}>
            {props.product.stock > 0 ? 'Agregar' : 'Agotado'}
          </button>
          <button type="button" className="pp-btn alt" onClick={props.onToggleFavorite} aria-pressed={props.favorite}>
            <Heart size={14} aria-hidden="true" />
            {props.favorite ? 'Guardado' : 'Favorito'}
          </button>
          {props.onToggleCompare ? (
            <button type="button" className="pp-btn alt" onClick={props.onToggleCompare} aria-pressed={props.compareSelected}>
              {props.compareSelected ? 'En comparación' : 'Comparar'}
            </button>
          ) : null}
        </div>
      </div>
    </article>
  );
}
