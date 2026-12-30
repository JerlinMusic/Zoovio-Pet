import React, { useEffect, useMemo, useState } from 'react';
import { Store } from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import { readMarketFavorites, toggleMarketFavorite } from '../../market/favorites.ts';
import { addMarketCartItem, fetchMarketCategories, fetchMarketProductDetail, fetchMarketProducts } from '../../market/marketApi.ts';
import type { MarketSuggestion } from '../../market/predictiveSearch.ts';
import { MarketLiveCartPanel } from './MarketLiveCartPanel';
import { MarketLiveAiPanel } from './MarketLiveAiPanel';
import { MarketLiveGrowthPanel } from './MarketLiveGrowthPanel';
import { MarketProductCard } from './MarketProductCard';
import { MarketProductImage } from './MarketProductImage';
import { MarketSearchSuggest } from './MarketSearchSuggest';
import { MarketStoreNav, type MarketStoreSection } from './MarketStoreNav';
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
  publicMode?: boolean;
  onSignIn?: () => void;
}

export const MarketLivePublicStore: React.FC<MarketLivePublicStoreProps> = ({ userUid, getIdToken, demoCommerce = false, pets = [], onStatusMessage, publicMode = false, onSignIn }) => {
  const isAuthenticatedBuyer = Boolean(userUid && getIdToken && !demoCommerce);
  const [section, setSection] = useState<MarketStoreSection>(publicMode ? 'tiendas' : 'tienda');
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [catalogSnapshot, setCatalogSnapshot] = useState<MarketProductRecord[]>([]);
  const [providers, setProviders] = useState<MarketProviderPublic[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [subcategory, setSubcategory] = useState('');
  const [species, setSpecies] = useState<MarketLiveSpecies | ''>('');
  const [brand, setBrand] = useState('');
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [favorites, setFavorites] = useState<string[]>(() => readMarketFavorites(userUid));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedProviderId, setSelectedProviderId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{
    product: MarketProductRecord;
    provider: MarketProviderPublic | null;
    related: MarketProductRecord[];
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [demoItems, setDemoItems] = useState<Array<{ productId: string; quantity: number }>>([]);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [storeQuery, setStoreQuery] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [storeCategory, setStoreCategory] = useState('');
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
  const categoriesById = useMemo(() => new Map(categories.map((category) => [category.id, category])), [categories]);
  const storeCities = useMemo(
    () => Array.from(new Set(providers.map((p) => (p.city || '').trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'es')),
    [providers],
  );
  const filteredProviders = useMemo(() => {
    const q = storeQuery.trim().toLowerCase();
    return providers.filter((provider) => {
      if (storeCity && (provider.city || '').trim() !== storeCity) return false;
      if (storeCategory && !(provider.categories || []).includes(storeCategory)) return false;
      if (!q) return true;
      return [provider.commercialName, provider.specialty, provider.description, provider.city]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [providers, storeQuery, storeCity, storeCategory]);
  const onlyFavorites = section === 'favoritos';

  useEffect(() => {
    setFavorites(readMarketFavorites(userUid));
  }, [userUid]);

  useEffect(() => {
    let cancelled = false;
    fetchMarketProducts({})
      .then((catalog) => {
        if (cancelled) return;
        setCatalogSnapshot(catalog.products);
        setProviders(catalog.providers);
        setBrands(catalog.brands);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, []);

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

  const visibleProducts = (onlyFavorites ? products.filter((product) => favorites.includes(product.id)) : products)
    .filter((product) => section !== 'tienda' || !selectedProviderId || product.providerId === selectedProviderId);
  const featured = products.filter((product) => product.featured && (!selectedProviderId || product.providerId === selectedProviderId)).slice(0, 4);
  const showCatalog = section === 'tienda' || section === 'favoritos' || section === 'categorias';
  const hasCatalogFilters = Boolean(query || categoryId || subcategory || species || brand || minPrice || maxPrice);
  const resetCatalogFilters = () => {
    setQuery('');
    setCategoryId('');
    setSubcategory('');
    setSpecies('');
    setBrand('');
    setMinPrice('');
    setMaxPrice('');
  };

  const addProduct = async (product: MarketProductRecord) => {
    if (publicMode && !isAuthenticatedBuyer) {
      onStatusMessage?.('Inicia sesión como propietario para agregar productos al carrito y comprar.');
      onSignIn?.();
      return;
    }
    if (demoCommerce || !getIdToken) {
      addDemoItem(product.id);
      onStatusMessage?.(`«${product.name}» se agregó al carrito.`);
      return;
    }
    try {
      await addMarketCartItem(getIdToken, product.id, 1);
      onStatusMessage?.(`«${product.name}» se agregó al carrito oficial.`);
    } catch (err) {
      onStatusMessage?.(err instanceof Error ? err.message : 'No se pudo agregar al carrito.');
    }
  };

  const changeSection = (next: MarketStoreSection) => {
    setSection(next);
    setSelectedId(null);
    if (next !== 'tienda') setSelectedProviderId(null);
  };

  const applySuggestion = (suggestion: MarketSuggestion) => {
    if (suggestion.kind === 'producto' && suggestion.productId) {
      setSelectedId(suggestion.productId);
      setQuery(suggestion.query);
      setSection('tienda');
      return;
    }
    if (suggestion.kind === 'categoria' && suggestion.categoryId) {
      setCategoryId(suggestion.categoryId);
      setSubcategory(suggestion.hint === 'Subcategoría' ? suggestion.label : '');
      setQuery('');
      setSection('categorias');
      return;
    }
    if (suggestion.kind === 'marca' && suggestion.brand) {
      setBrand(suggestion.brand);
      setQuery('');
      setSection('tienda');
      return;
    }
    if (suggestion.kind === 'especie' && suggestion.species) {
      setSpecies(suggestion.species);
      setQuery('');
      setSection('tienda');
      return;
    }
    setQuery(suggestion.query);
    setSection('tienda');
  };

  const renderCard = (product: MarketProductRecord, keyPrefix = '') => (
    <MarketProductCard
      key={`${keyPrefix}${product.id}`}
      product={product}
      providerName={providersById.get(product.providerId)?.commercialName}
      providerVerified={providersById.get(product.providerId)?.status === 'aprobado'}
      categoryName={categoriesById.get(product.categoryId)?.name}
      favorite={favorites.includes(product.id)}
      onOpen={() => setSelectedId(product.id)}
      onToggleFavorite={() => setFavorites(toggleMarketFavorite(userUid, product.id))}
      onAdd={() => {
        void addProduct(product);
      }}
      compareSelected={compareIds.includes(product.id)}
      onToggleCompare={() => toggleCompare(product.id)}
    />
  );

  return (
    <div className="zml-shell zml-market-app">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Market · Tienda multivendedor</p>
        <h2 className="zml-title">Zoovio Market</h2>
        <p className="zml-muted">
          {publicMode
            ? 'Descubre tiendas aliadas, conoce sus catálogos y encuentra productos para el bienestar de tu mascota. La compra está disponible al iniciar sesión como propietario.'
            : 'Catálogo oficial de proveedores y comercios aliados. Solo aparecen productos publicados por proveedores aprobados. El carrito es multivendedor, el total se calcula en servidor y el pago queda pendiente hasta la confirmación firmada de la pasarela.'}
        </p>
        {publicMode && !isAuthenticatedBuyer ? (
          <div className="zml-actions">
            <span className="zml-store-nav-note">Exploración pública · Compra protegida para propietarios autenticados</span>
            <button type="button" className="pp-btn" onClick={onSignIn}>Iniciar sesión para comprar</button>
          </div>
        ) : null}
      </section>

      <div className="zml-market-layout">
        <MarketStoreNav section={section} favoritesCount={favorites.length} onChange={changeSection} publicMode={publicMode} canShop={isAuthenticatedBuyer} />

        <div className="zml-market-main">
          {section === 'tiendas' ? (
            <section className="zml-panel" aria-labelledby="marketStoresTitle">
              <div className="zml-toolbar">
                <div>
                  <h3 id="marketStoresTitle">Tiendas aliadas</h3>
                  <p className="zml-muted">Comercios aprobados con productos publicados en Zoovio Market.</p>
                </div>
                <span className="zml-badge is-soft tabular-nums">{filteredProviders.length} tiendas</span>
              </div>
              {providers.length > 0 ? (
                <div className="zml-store-filters" role="search" aria-label="Filtrar tiendas aliadas">
                  <input
                    className="zml-input"
                    value={storeQuery}
                    onChange={(event) => setStoreQuery(event.target.value)}
                    placeholder="Buscar tienda o especialidad…"
                    aria-label="Buscar tienda o especialidad"
                  />
                  <select
                    className="zml-select"
                    value={storeCity}
                    onChange={(event) => setStoreCity(event.target.value)}
                    aria-label="Filtrar por ciudad o ubicación"
                  >
                    <option value="">Todas las ubicaciones</option>
                    {storeCities.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                  <select
                    className="zml-select"
                    value={storeCategory}
                    onChange={(event) => setStoreCategory(event.target.value)}
                    aria-label="Filtrar por categoría"
                  >
                    <option value="">Todas las categorías</option>
                    {parentCategories.map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                  {(storeQuery || storeCity || storeCategory) ? (
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => { setStoreQuery(''); setStoreCity(''); setStoreCategory(''); }}
                    >
                      Limpiar filtros
                    </button>
                  ) : null}
                </div>
              ) : null}
              {loading ? <p className="zml-muted" role="status">Cargando tiendas…</p> : null}
              {!loading && filteredProviders.length === 0 ? (
                <div className="zml-empty">
                  <Store size={22} aria-hidden="true" />
                  <p>
                    {providers.length === 0
                      ? 'Aún no hay tiendas disponibles. Vuelve a consultar más adelante.'
                      : 'No hay tiendas que coincidan con tu búsqueda o ubicación.'}
                  </p>
                </div>
              ) : (
                <div className="zml-store-directory">
                  {filteredProviders.map((provider) => {
                    const providerProducts = catalogSnapshot.filter((product) => product.providerId === provider.id);
                    return (
                      <article className="zml-store-card" key={provider.id}>
                        <div className="zml-store-card-mark"><Store size={22} aria-hidden="true" /></div>
                        <div className="zml-badge-row"><span className="zml-badge is-verified">Proveedor verificado</span><span className="zml-badge is-soft">{provider.city || 'Colombia'}</span></div>
                        <h4>{provider.commercialName}</h4>
                        <p className="zml-muted">{provider.specialty || 'Tienda aliada para mascotas'}</p>
                        <p>{provider.description || 'Explora su catálogo de productos para mascotas.'}</p>
                        <span className="zml-store-card-meta tabular-nums">{providerProducts.length} productos · {(provider.categories || []).map((id) => categoriesById.get(id)?.name || id).slice(0, 3).join(' · ') || 'Varias categorías'}</span>
                        <button type="button" className="pp-btn" onClick={() => { setSelectedProviderId(provider.id); setSection('tienda'); setSelectedId(null); }}>Visitar tienda</button>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          ) : null}

          {showCatalog ? (
            <section className="zml-panel">
              <div className="zml-toolbar">
                <MarketSearchSuggest
                  query={query}
                  products={catalogSnapshot.length > 0 ? catalogSnapshot : products}
                  categories={categories}
                  brands={brands}
                  providers={providers}
                  onQueryChange={setQuery}
                  onSubmitQuery={setQuery}
                  onPickSuggestion={applySuggestion}
                />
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
                      setSection('categorias');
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
                <input className="zml-input" inputMode="numeric" placeholder="Precio mín." aria-label="Precio mínimo" value={minPrice} onChange={(event) => setMinPrice(event.target.value)} />
                <input className="zml-input" inputMode="numeric" placeholder="Precio máx." aria-label="Precio máximo" value={maxPrice} onChange={(event) => setMaxPrice(event.target.value)} />
                {hasCatalogFilters ? (
                  <button type="button" className="pp-btn alt" onClick={resetCatalogFilters}>
                    Limpiar filtros
                  </button>
                ) : null}
              </div>
            </section>
          ) : null}

          {(!publicMode || isAuthenticatedBuyer) && (section === 'tienda' || section === 'pedidos') ? (
            <MarketLiveGrowthPanel
              getIdToken={getIdToken}
              demoCommerce={demoCommerce}
              products={products}
              onStatusMessage={onStatusMessage}
            />
          ) : null}

          {(!publicMode || isAuthenticatedBuyer) && section === 'tienda' ? (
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
          ) : null}

          {(!publicMode || isAuthenticatedBuyer) && (section === 'carrito' || section === 'pedidos') ? (
            <MarketLiveCartPanel
              getIdToken={getIdToken}
              demoCommerce={demoCommerce}
              demoProducts={products.slice(0, 4)}
              demoProviderNames={Object.fromEntries(providers.map((provider) => [provider.id, provider.commercialName]))}
              demoItems={demoItems}
              onDemoAdd={addDemoItem}
              onStatusMessage={onStatusMessage}
              requestedView={section === 'pedidos' ? 'pedidos' : 'carrito'}
            />
          ) : null}

          {showCatalog && featured.length > 0 && !onlyFavorites ? (
            <section className="zml-panel">
              <h3>Productos destacados</h3>
              <div className="zml-grid">{featured.map((product) => renderCard(product, 'featured-'))}</div>
            </section>
          ) : null}

          {showCatalog ? (
            <section className="zml-panel">
              <div className="zml-toolbar">
                <h3>
                  {onlyFavorites ? 'Favoritos' : selectedProviderId ? providersById.get(selectedProviderId)?.commercialName || 'Catálogo de tienda' : 'Catálogo'}
                </h3>
                <div className="zml-actions">
                  <span className="zml-badge is-soft tabular-nums">{visibleProducts.length} {visibleProducts.length === 1 ? 'producto' : 'productos'}</span>
                  {selectedProviderId ? <button type="button" className="pp-btn alt" onClick={() => { setSelectedProviderId(null); setSection('tiendas'); }}>Volver a tiendas</button> : null}
                </div>
              </div>
              {loading ? <p className="zml-muted" role="status">Cargando catálogo oficial…</p> : null}
              {error ? <p className="zml-status" role="alert">{error}</p> : null}
              {!loading && visibleProducts.length === 0 ? (
                <div className="zml-empty">
                  <Store size={22} aria-hidden="true" />
                  <p>
                    {onlyFavorites
                      ? 'Aún no tienes productos guardados en favoritos.'
                      : 'Aún no hay productos publicados con estos filtros. Prueba con otra búsqueda o categoría.'}
                  </p>
                  {!onlyFavorites && hasCatalogFilters ? (
                    <button type="button" className="pp-btn alt" onClick={resetCatalogFilters}>
                      Limpiar filtros
                    </button>
                  ) : null}
                </div>
              ) : (
                <div className="zml-grid">{visibleProducts.map((product) => renderCard(product))}</div>
              )}
            </section>
          ) : null}

          {detail ? (
            <section className="zml-panel" aria-live="polite">
              <div className="zml-actions">
                <button type="button" className="pp-btn alt" onClick={() => setSelectedId(null)}>Cerrar ficha</button>
                <button type="button" className="pp-btn" onClick={() => setFavorites(toggleMarketFavorite(userUid, detail.product.id))}>
                  {favorites.includes(detail.product.id) ? 'Quitar de favoritos' : 'Guardar en favoritos'}
                </button>
                {(!publicMode || isAuthenticatedBuyer) ? <button type="button" className="pp-btn" onClick={() => { void addProduct(detail.product); }}>Agregar al carrito</button> : <button type="button" className="pp-btn" onClick={onSignIn}>Iniciar sesión para comprar</button>}
              </div>
              <h3>{detail.product.name}</h3>
              <p className="zml-price">{formatMarketCop(detail.product.priceCop)}</p>
              <MarketProductImage src={detail.product.photoUrls[0]} alt={detail.product.name} className="zml-detail-photo" />
              <p>{detail.product.description}</p>
              <p className="zml-muted">
                {detail.product.brand} · {detail.product.subcategory || 'General'} · Stock {detail.product.stock} · {detail.provider?.commercialName || 'Proveedor'}
              </p>
              <p className="zml-muted">Especies: {detail.product.species.map((item) => MARKET_SPECIES_LABELS[item]).join(', ')}</p>
              {detail.related.length > 0 ? (
                <>
                  <h4>Productos relacionados</h4>
                  <div className="zml-grid">{detail.related.map((product) => renderCard(product, 'related-'))}</div>
                </>
              ) : null}
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
};
