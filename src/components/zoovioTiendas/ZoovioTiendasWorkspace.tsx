import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Heart,
  MapPin,
  Minus,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Store,
  Trash2,
  Truck,
  X,
  CalendarClock,
  Clock,
  MessageCircle,
  Sparkles,
} from 'lucide-react';
import {
  buildSafeTelUrl,
  buildSafeWhatsAppUrl,
  DEFAULT_TIENDA_PRODUCTS,
  DEFAULT_TIENDA_SERVICES,
  DEFAULT_ZOOVIO_TIENDAS,
  formatCop,
  readTiendasJson,
  TIENDA_PRODUCT_CATEGORY_LABELS,
  TIENDA_SERVICE_CATEGORY_LABELS,
  TIENDA_SPECIES_LABELS,
  TIENDAS_IMAGES,
  TIENDAS_STORAGE_KEYS,
  writeTiendasJson,
  type TiendaCartItem,
  type TiendaPetSpecies,
  type TiendaProductCategory,
  type TiendaServiceBooking,
  type TiendaServiceCategory,
  type ZoovioTienda,
  type ZoovioTiendaProduct,
  type ZoovioTiendaService,
} from '../../modules/zoovioTiendasData';

type TiendasTab = 'productos' | 'tiendas' | 'servicios';

export interface ZoovioTiendasWorkspaceProps {
  activePetName?: string;
  userDisplayName?: string;
  onStatusMessage?: (msg: string) => void;
}

function SafeCatalogImage({
  src,
  alt,
  className = '',
}: {
  src: string;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 bg-[var(--bg-subtle)] text-[var(--text-muted)] ${className}`}
        role="img"
        aria-label={alt}
      >
        <ShoppingBag size={28} strokeWidth={1.6} aria-hidden="true" />
        <span className="text-xs font-medium px-3 text-center">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={`object-cover ${className}`}
    />
  );
}

const PRODUCT_CATEGORY_KEYS: Array<'todo' | TiendaProductCategory> = [
  'todo',
  'comida',
  'ropa',
  'juguetes',
  'descanso',
  'higiene',
  'transporte',
];

const SERVICE_CATEGORY_KEYS: Array<'todo' | TiendaServiceCategory> = [
  'todo',
  'peluqueria',
  'spa',
  'guarderia',
  'paseos',
  'adiestramiento',
];

const SPECIES_KEYS: TiendaPetSpecies[] = ['todos', 'perro', 'gato', 'pequenos', 'aves'];

export const ZoovioTiendasWorkspace: React.FC<ZoovioTiendasWorkspaceProps> = ({
  activePetName,
  userDisplayName,
  onStatusMessage,
}) => {
  const [activeTab, setActiveTab] = useState<TiendasTab>('productos');
  const [query, setQuery] = useState('');
  const [selectedSpecies, setSelectedSpecies] = useState<TiendaPetSpecies>('todos');
  const [selectedProductCat, setSelectedProductCat] = useState<'todo' | TiendaProductCategory>('todo');
  const [selectedServiceCat, setSelectedServiceCat] = useState<'todo' | TiendaServiceCategory>('todo');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  const [customStores, setCustomStores] = useState<ZoovioTienda[]>(() =>
    readTiendasJson<ZoovioTienda[]>(TIENDAS_STORAGE_KEYS.customStores, [])
  );
  const [customProducts, setCustomProducts] = useState<ZoovioTiendaProduct[]>(() =>
    readTiendasJson<ZoovioTiendaProduct[]>(TIENDAS_STORAGE_KEYS.customProducts, [])
  );
  const [cart, setCart] = useState<TiendaCartItem[]>(() =>
    readTiendasJson<TiendaCartItem[]>(TIENDAS_STORAGE_KEYS.cart, [])
  );
  const [favorites, setFavorites] = useState<string[]>(() =>
    readTiendasJson<string[]>(TIENDAS_STORAGE_KEYS.favorites, [])
  );
  const [bookings, setBookings] = useState<TiendaServiceBooking[]>(() =>
    readTiendasJson<TiendaServiceBooking[]>(TIENDAS_STORAGE_KEYS.serviceBookings, [])
  );

  const [cartOpen, setCartOpen] = useState(false);
  const [deliveryMode, setDeliveryMode] = useState<'domicilio' | 'recogida'>('domicilio');
  const [orderNotice, setOrderNotice] = useState('');

  const [selectedStoreId, setSelectedStoreId] = useState<string | null>(null);
  const [bookingService, setBookingService] = useState<ZoovioTiendaService | null>(null);
  const [bookingPetName, setBookingPetName] = useState(activePetName || '');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlot, setBookingSlot] = useState('10:00');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingNotice, setBookingNotice] = useState('');

  const [registerOpen, setRegisterOpen] = useState(false);
  const [storeName, setStoreName] = useState('');
  const [storeSpecialty, setStoreSpecialty] = useState('');
  const [storeCity, setStoreCity] = useState('');
  const [storeNeighborhood, setStoreNeighborhood] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [storeHours, setStoreHours] = useState('Lun–Sáb 9:00–19:00');
  const [storePhone, setStorePhone] = useState('');
  const [storeDelivery, setStoreDelivery] = useState(true);
  const [storeCategory, setStoreCategory] = useState<TiendaProductCategory>('comida');
  const [firstProductName, setFirstProductName] = useState('');
  const [firstProductPrice, setFirstProductPrice] = useState('');
  const [registerError, setRegisterError] = useState('');

  useEffect(() => { writeTiendasJson(TIENDAS_STORAGE_KEYS.cart, cart); }, [cart]);
  useEffect(() => { writeTiendasJson(TIENDAS_STORAGE_KEYS.favorites, favorites); }, [favorites]);
  useEffect(() => { writeTiendasJson(TIENDAS_STORAGE_KEYS.customStores, customStores); }, [customStores]);
  useEffect(() => { writeTiendasJson(TIENDAS_STORAGE_KEYS.customProducts, customProducts); }, [customProducts]);
  useEffect(() => { writeTiendasJson(TIENDAS_STORAGE_KEYS.serviceBookings, bookings); }, [bookings]);

  useEffect(() => {
    if (activePetName && !bookingPetName) {
      setBookingPetName(activePetName);
    }
  }, [activePetName, bookingPetName]);

  const allStores = useMemo(
    () => [...customStores, ...DEFAULT_ZOOVIO_TIENDAS],
    [customStores]
  );

  const allProducts = useMemo(
    () => [...customProducts, ...DEFAULT_TIENDA_PRODUCTS],
    [customProducts]
  );

  const storeById = useMemo(() => {
    const map = new Map<string, ZoovioTienda>();
    for (const s of allStores) map.set(s.id, s);
    return map;
  }, [allStores]);

  const normalizedQuery = query.trim().toLowerCase();

  const matchesText = (parts: Array<string | undefined>) => {
    if (!normalizedQuery) return true;
    return parts.filter(Boolean).join(' ').toLowerCase().includes(normalizedQuery);
  };

  const filteredProducts = useMemo(() => {
    return allProducts.filter((prod) => {
      if (selectedProductCat !== 'todo' && prod.category !== selectedProductCat) return false;
      if (selectedSpecies !== 'todos' && !prod.species.includes(selectedSpecies)) return false;
      if (onlyFavorites && !favorites.includes(prod.id)) return false;
      const store = storeById.get(prod.storeId);
      return matchesText([
        prod.name,
        prod.brand,
        prod.description,
        TIENDA_PRODUCT_CATEGORY_LABELS[prod.category],
        store?.name,
        store?.city,
        store?.neighborhood,
      ]);
    });
  }, [allProducts, selectedProductCat, selectedSpecies, onlyFavorites, favorites, storeById, normalizedQuery]);

  const filteredStores = useMemo(() => {
    return allStores.filter((store) => {
      if (selectedSpecies !== 'todos' && !store.species.includes(selectedSpecies)) return false;
      return matchesText([
        store.name,
        store.specialty,
        store.description,
        store.city,
        store.neighborhood,
        store.address,
      ]);
    });
  }, [allStores, selectedSpecies, normalizedQuery]);

  const filteredServices = useMemo(() => {
    return DEFAULT_TIENDA_SERVICES.filter((srv) => {
      if (selectedServiceCat !== 'todo' && srv.category !== selectedServiceCat) return false;
      if (selectedSpecies !== 'todos' && !srv.species.includes(selectedSpecies)) return false;
      const store = storeById.get(srv.storeId);
      return matchesText([
        srv.name,
        srv.description,
        TIENDA_SERVICE_CATEGORY_LABELS[srv.category],
        store?.name,
        store?.city,
      ]);
    });
  }, [selectedServiceCat, selectedSpecies, storeById, normalizedQuery]);

  const cartDetails = useMemo(() => {
    return cart
      .map((item) => {
        const product = allProducts.find((p) => p.id === item.productId);
        if (!product) return null;
        return {
          ...item,
          product,
          store: storeById.get(product.storeId),
          lineTotal: product.priceCop * item.quantity,
        };
      })
      .filter((row): row is NonNullable<typeof row> => Boolean(row));
  }, [cart, allProducts, storeById]);

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const cartSubtotal = useMemo(
    () => cartDetails.reduce((sum, item) => sum + item.lineTotal, 0),
    [cartDetails]
  );

  const shippingFee = deliveryMode === 'domicilio' && cartSubtotal > 0 && cartSubtotal < 120000 ? 8900 : 0;
  const cartTotal = cartSubtotal + shippingFee;

  const toggleFavorite = (productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  };

  const addToCart = (product: ZoovioTiendaProduct) => {
    setOrderNotice('');
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === product.id);
      if (existing) {
        return prev.map((i) =>
          i.productId === product.id ? { ...i, quantity: Math.min(20, i.quantity + 1) } : i
        );
      }
      return [...prev, { productId: product.id, quantity: 1 }];
    });
    onStatusMessage?.(`«${product.name}» se agregó a tu lista de compra.`);
  };

  const updateCartQty = (productId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) =>
          i.productId === productId ? { ...i, quantity: Math.min(20, i.quantity + delta) } : i
        )
        .filter((i) => i.quantity > 0)
    );
  };

  const removeCartItem = (productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  };

  const handleConfirmOrderList = () => {
    if (cartDetails.length === 0) return;
    setOrderNotice(
      `Lista preparada (${cartCount} ${cartCount === 1 ? 'producto' : 'productos'} · ${formatCop(cartTotal)} · ${
        deliveryMode === 'domicilio' ? 'entrega a domicilio' : 'recogida en tienda'
      }). Usa el contacto directo de cada tienda para confirmar disponibilidad y pago.`
    );
  };

  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingService) return;
    const store = storeById.get(bookingService.storeId);
    const cleanPet = bookingPetName.trim();
    if (!cleanPet || !bookingDate) {
      setBookingNotice('Indica el nombre de tu mascota y la fecha preferida.');
      return;
    }
    const created: TiendaServiceBooking = {
      id: `tbk-${Date.now()}`,
      serviceId: bookingService.id,
      storeId: bookingService.storeId,
      storeName: store?.name || 'Tienda Zoovio',
      serviceName: bookingService.name,
      petName: cleanPet.slice(0, 60),
      preferredDate: bookingDate,
      preferredSlot: bookingSlot,
      notes: bookingNotes.trim().slice(0, 240),
      createdAtIso: new Date().toISOString(),
    };
    setBookings((prev) => [created, ...prev].slice(0, 30));
    setBookingNotes('');
    setBookingNotice(`Solicitud guardada para ${cleanPet} el ${bookingDate} a las ${bookingSlot}.`);
    onStatusMessage?.(`Solicitud de ${bookingService.name} registrada en tu historial.`);
  };

  const handleRegisterStore = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = storeName.trim();
    const cleanCity = storeCity.trim();
    const cleanAddr = storeAddress.trim();
    if (!cleanName || !cleanCity || !cleanAddr) {
      setRegisterError('Completa nombre, ciudad y dirección de la tienda.');
      return;
    }
    const imageMap: Record<TiendaProductCategory, string> = {
      comida: TIENDAS_IMAGES.food,
      ropa: TIENDAS_IMAGES.apparel,
      juguetes: TIENDAS_IMAGES.toys,
      descanso: TIENDAS_IMAGES.beds,
      higiene: TIENDAS_IMAGES.grooming,
      transporte: TIENDAS_IMAGES.beds,
    };
    const newId = `custom-store-${Date.now()}`;
    const newStore: ZoovioTienda = {
      id: newId,
      name: cleanName.slice(0, 80),
      specialty: storeSpecialty.trim().slice(0, 120) || `Especialistas en ${TIENDA_PRODUCT_CATEGORY_LABELS[storeCategory].toLowerCase()}`,
      description: `Comercio registrado en este dispositivo para productos y servicios no veterinarios de mascotas en ${cleanCity}.`,
      city: cleanCity.slice(0, 50),
      neighborhood: storeNeighborhood.trim().slice(0, 50) || cleanCity.slice(0, 50),
      address: cleanAddr.slice(0, 100),
      hours: storeHours.trim().slice(0, 60) || 'Lun–Sáb 9:00–19:00',
      phone: storePhone.trim().slice(0, 24),
      deliveryAvailable: storeDelivery,
      deliveryEstimate: storeDelivery ? 'Coordinación directa con la tienda' : 'Solo recogida en tienda',
      pickupAvailable: true,
      categories: [storeCategory],
      species: ['perro', 'gato'],
      coverImage: imageMap[storeCategory],
      isCustom: true,
    };
    setCustomStores((prev) => [newStore, ...prev]);

    const cleanProd = firstProductName.trim();
    const parsedPrice = Number(firstProductPrice.replace(/[^\d]/g, ''));
    if (cleanProd && parsedPrice > 0) {
      const newProduct: ZoovioTiendaProduct = {
        id: `custom-prod-${Date.now()}`,
        storeId: newId,
        name: cleanProd.slice(0, 90),
        brand: cleanName.slice(0, 50),
        category: storeCategory,
        species: ['perro', 'gato'],
        priceCop: Math.min(20000000, parsedPrice),
        unitLabel: 'Unidad',
        description: `Producto publicado por ${cleanName}.`,
        inStock: true,
        imageUrl: imageMap[storeCategory],
        tag: 'Recién agregado',
      };
      setCustomProducts((prev) => [newProduct, ...prev]);
    }

    setStoreName('');
    setStoreSpecialty('');
    setStoreCity('');
    setStoreNeighborhood('');
    setStoreAddress('');
    setStorePhone('');
    setFirstProductName('');
    setFirstProductPrice('');
    setRegisterError('');
    setRegisterOpen(false);
    setActiveTab('tiendas');
    onStatusMessage?.(`Tienda «${newStore.name}» añadida al directorio local de Zoovio Market.`);
  };

  const selectedStore = selectedStoreId ? storeById.get(selectedStoreId) || null : null;
  const selectedStoreProducts = selectedStore
    ? allProducts.filter((p) => p.storeId === selectedStore.id)
    : [];
  const selectedStoreServices = selectedStore
    ? DEFAULT_TIENDA_SERVICES.filter((s) => s.storeId === selectedStore.id)
    : [];

  return (
    <div className="space-y-6 pb-8" data-workspace-content>
      {/* Top toolbar card: concise overview, tabs, search, cart & store publishing */}
      <section className="rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 md:p-6 shadow-[var(--zp-shadow)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-xl md:text-2xl font-bold text-[var(--text-primary)] tracking-tight m-0">
              Productos y servicios para tu mascota
            </h2>
            <p className="text-sm text-[var(--text-muted)] m-0">
              Explora tiendas especializadas en comida, ropa, juguetes, descanso e higiene, además de peluquería, spa, guardería y paseos — independiente de las clínicas veterinarias.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => {
                setRegisterError('');
                setRegisterOpen(true);
              }}
              className="pp-btn alt whitespace-nowrap shrink-0 min-h-[42px]"
            >
              <Store size={16} aria-hidden="true" />
              Registrar tienda
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderNotice('');
                setCartOpen(true);
              }}
              className="pp-btn whitespace-nowrap shrink-0 min-h-[42px]"
              aria-label={`Abrir lista de compra (${cartCount} productos)`}
            >
              <ShoppingBag size={16} aria-hidden="true" />
              Lista ({cartCount})
            </button>
          </div>
        </div>

        {/* Navigation segmented tabs + Search */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pt-4 border-t border-[var(--border-row)]">
          <div
            role="tablist"
            aria-label="Secciones de Zoovio Market"
            className="inline-flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)] w-fit"
          >
            {(
              [
                { id: 'productos', label: `Productos (${allProducts.length})` },
                { id: 'tiendas', label: `Tiendas (${allStores.length})` },
                { id: 'servicios', label: `Servicios (${DEFAULT_TIENDA_SERVICES.length})` },
              ] as const
            ).map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-3.5 py-2 min-h-[40px] rounded-lg text-sm font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full md:max-w-xs">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar comida, ropa, tienda o ciudad…"
              aria-label="Buscar en Zoovio Market"
              className="w-full min-h-[42px] pl-10 pr-3.5 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
          </div>
        </div>

        {/* Interactive filters */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          {activeTab === 'productos' ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar por categoría">
              {PRODUCT_CATEGORY_KEYS.map((key) => {
                const active = selectedProductCat === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedProductCat(key)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[var(--bg-hero)] text-[var(--accent-text)] border-[var(--accent-text)]/30'
                        : 'bg-transparent text-[var(--text-muted)] border-[var(--border-row)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {key === 'todo' ? 'Todo' : TIENDA_PRODUCT_CATEGORY_LABELS[key]}
                  </button>
                );
              })}
              <button
                type="button"
                aria-pressed={onlyFavorites}
                onClick={() => setOnlyFavorites((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                  onlyFavorites
                    ? 'bg-[var(--bg-hero)] text-[var(--accent-text)] border-[var(--accent-text)]/30'
                    : 'bg-transparent text-[var(--text-muted)] border-[var(--border-row)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Heart size={13} fill={onlyFavorites ? 'currentColor' : 'none'} aria-hidden="true" />
                Guardados ({favorites.length})
              </button>
            </div>
          ) : activeTab === 'servicios' ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filtrar servicios">
              {SERVICE_CATEGORY_KEYS.map((key) => {
                const active = selectedServiceCat === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedServiceCat(key)}
                    className={`px-3 py-1.5 min-h-[36px] rounded-lg text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer border ${
                      active
                        ? 'bg-[var(--bg-hero)] text-[var(--accent-text)] border-[var(--accent-text)]/30'
                        : 'bg-transparent text-[var(--text-muted)] border-[var(--border-row)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {key === 'todo' ? 'Todos' : TIENDA_SERVICE_CATEGORY_LABELS[key]}
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-[var(--text-muted)] m-0">
              {filteredStores.length} {filteredStores.length === 1 ? 'tienda encontrada' : 'tiendas encontradas'} · Sin servicios veterinarios clínicos
            </p>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <label htmlFor="tiendasSpeciesSelect" className="text-xs font-medium text-[var(--text-muted)] whitespace-nowrap">
              Mascota:
            </label>
            <select
              id="tiendasSpeciesSelect"
              value={selectedSpecies}
              onChange={(e) => setSelectedSpecies(e.target.value as TiendaPetSpecies)}
              className="min-h-[36px] px-2.5 py-1 rounded-lg border border-[var(--border-card)] bg-[var(--bg-card)] text-xs font-semibold text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            >
              {SPECIES_KEYS.map((sp) => (
                <option key={sp} value={sp}>
                  {TIENDA_SPECIES_LABELS[sp]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      {/* PRODUCTS GRID */}
      {activeTab === 'productos' ? (
        filteredProducts.length === 0 ? (
          <section className="rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-10 text-center space-y-3">
            <p className="text-base font-semibold text-[var(--text-primary)] m-0">
              No hay productos que coincidan con tu filtro.
            </p>
            <p className="text-sm text-[var(--text-muted)] m-0">
              Prueba otra categoría, cambia el tipo de mascota o limpia la búsqueda.
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setSelectedProductCat('todo');
                setSelectedSpecies('todos');
                setOnlyFavorites(false);
              }}
              className="pp-btn alt mt-2"
            >
              Mostrar todo el catálogo
            </button>
          </section>
        ) : (
          <section
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5"
            aria-label="Catálogo de productos"
          >
            {filteredProducts.map((product) => {
              const store = storeById.get(product.storeId);
              const isFav = favorites.includes(product.id);
              const inCartQty = cart.find((c) => c.productId === product.id)?.quantity || 0;
              return (
                <article
                  key={product.id}
                  className="group flex flex-col rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] overflow-hidden transition-transform duration-200 hover:-translate-y-0.5 shadow-[var(--zp-shadow)]"
                >
                  <div className="relative aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)]">
                    <SafeCatalogImage
                      src={product.imageUrl}
                      alt={product.name}
                      className="w-full h-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <button
                      type="button"
                      onClick={() => toggleFavorite(product.id)}
                      aria-label={isFav ? `Quitar ${product.name} de guardados` : `Guardar ${product.name}`}
                      aria-pressed={isFav}
                      className="absolute top-3 right-3 w-10 h-10 rounded-full bg-[var(--bg-card)]/92 backdrop-blur-sm border border-[var(--border-card)] flex items-center justify-center text-[var(--text-primary)] cursor-pointer transition-transform active:scale-95"
                    >
                      <Heart
                        size={17}
                        fill={isFav ? '#c0266c' : 'none'}
                        color={isFav ? '#c0266c' : 'currentColor'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="flex-1 flex flex-col p-4 gap-2.5">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <span>{TIENDA_PRODUCT_CATEGORY_LABELS[product.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.unitLabel}</span>
                      {product.tag ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--accent-text)]">{product.tag}</span>
                        </>
                      ) : null}
                    </div>

                    <h3 className="text-[0.98rem] font-bold text-[var(--text-primary)] leading-snug m-0">
                      {product.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0 line-clamp-2">
                      {product.description}
                    </p>

                    {store ? (
                      <button
                        type="button"
                        onClick={() => setSelectedStoreId(store.id)}
                        className="text-left text-xs font-medium text-[var(--accent-text)] hover:underline cursor-pointer bg-transparent border-0 p-0 w-fit"
                      >
                        {store.name} · {store.city}
                      </button>
                    ) : null}

                    <div className="mt-auto pt-3 border-t border-[var(--border-row)] flex items-center justify-between gap-3">
                      <div>
                        <span className="block text-[0.72rem] text-[var(--text-muted)]">{product.brand}</span>
                        <strong className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                          {formatCop(product.priceCop)}
                        </strong>
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(product)}
                        className="pp-btn whitespace-nowrap shrink-0 min-h-[40px] px-3.5 py-2 text-xs"
                      >
                        {inCartQty > 0 ? (
                          <>
                            <Check size={14} aria-hidden="true" />
                            En lista ({inCartQty})
                          </>
                        ) : (
                          <>
                            <Plus size={14} aria-hidden="true" />
                            Agregar
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        )
      ) : null}

      {/* STORES DIRECTORY */}
      {activeTab === 'tiendas' ? (
        <section
          className="grid grid-cols-1 md:grid-cols-2 gap-5"
          aria-label="Directorio de tiendas para mascotas"
        >
          {filteredStores.map((store) => {
            const productCount = allProducts.filter((p) => p.storeId === store.id).length;
            const serviceCount = DEFAULT_TIENDA_SERVICES.filter((s) => s.storeId === store.id).length;
            const waUrl = buildSafeWhatsAppUrl(
              store.phone,
              `Hola ${store.name}, te escribo desde Zoovio Market${activePetName ? ` por productos para ${activePetName}` : ''}.`
            );
            return (
              <article
                key={store.id}
                className="flex flex-col rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] overflow-hidden shadow-[var(--zp-shadow)]"
              >
                <div className="aspect-[16/9] overflow-hidden bg-[var(--bg-subtle)]">
                  <SafeCatalogImage
                    src={store.coverImage}
                    alt={store.name}
                    className="w-full h-full"
                  />
                </div>
                <div className="flex-1 flex flex-col p-5 gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 text-xs text-[var(--text-muted)]">
                      <span>{store.city}</span>
                      <span aria-hidden="true">·</span>
                      <span>{store.neighborhood}</span>
                      {store.isCustom ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--accent-text)]">Registrada localmente</span>
                        </>
                      ) : null}
                    </div>
                    <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">{store.name}</h3>
                    <p className="text-xs font-medium text-[var(--accent-text)] m-0">{store.specialty}</p>
                  </div>

                  <p className="text-sm text-[var(--text-muted)] leading-relaxed m-0">
                    {store.description}
                  </p>

                  <div className="space-y-1.5 text-xs text-[var(--text-muted)]">
                    <div className="flex items-center gap-2">
                      <MapPin size={14} aria-hidden="true" className="shrink-0" />
                      <span>{store.address}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock size={14} aria-hidden="true" className="shrink-0" />
                      <span>{store.hours}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Truck size={14} aria-hidden="true" className="shrink-0" />
                      <span>{store.deliveryEstimate}</span>
                    </div>
                  </div>

                  <div className="mt-auto pt-3 border-t border-[var(--border-row)] flex flex-wrap items-center justify-between gap-2.5">
                    <span className="text-xs text-[var(--text-muted)] tabular-nums">
                      {productCount} {productCount === 1 ? 'producto' : 'productos'}
                      {serviceCount > 0 ? ` · ${serviceCount} servicios` : ''}
                    </span>
                    <div className="flex items-center gap-2">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pp-btn alt min-h-[40px] px-3 py-1.5 text-xs no-underline whitespace-nowrap"
                        >
                          <MessageCircle size={14} aria-hidden="true" />
                          WhatsApp
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setSelectedStoreId(store.id)}
                        className="pp-btn min-h-[40px] px-3.5 py-1.5 text-xs whitespace-nowrap"
                      >
                        Ver catálogo
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </section>
      ) : null}

      {/* NON-VETERINARY SERVICES */}
      {activeTab === 'servicios' ? (
        <div className="space-y-6">
          <section
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
            aria-label="Servicios no veterinarios para mascotas"
          >
            {filteredServices.map((srv) => {
              const store = storeById.get(srv.storeId);
              return (
                <article
                  key={srv.id}
                  className="flex flex-col rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] overflow-hidden shadow-[var(--zp-shadow)]"
                >
                  <div className="aspect-[4/3] overflow-hidden bg-[var(--bg-subtle)]">
                    <SafeCatalogImage src={srv.imageUrl} alt={srv.name} className="w-full h-full" />
                  </div>
                  <div className="flex-1 flex flex-col p-4 gap-2.5">
                    <div className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
                      <span>{TIENDA_SERVICE_CATEGORY_LABELS[srv.category]}</span>
                      <span aria-hidden="true">·</span>
                      <span>{srv.durationLabel}</span>
                    </div>
                    <h3 className="text-[0.98rem] font-bold text-[var(--text-primary)] leading-snug m-0">
                      {srv.name}
                    </h3>
                    <p className="text-xs text-[var(--text-muted)] leading-relaxed m-0">
                      {srv.description}
                    </p>
                    {store ? (
                      <p className="text-xs font-medium text-[var(--accent-text)] m-0">
                        {store.name} · {store.city}
                      </p>
                    ) : null}
                    <div className="mt-auto pt-3 border-t border-[var(--border-row)] flex items-center justify-between gap-2">
                      <strong className="text-base font-bold text-[var(--text-primary)] tabular-nums">
                        {formatCop(srv.priceCop)}
                      </strong>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingNotice('');
                          setBookingPetName(activePetName || '');
                          setBookingService(srv);
                        }}
                        className="pp-btn min-h-[40px] px-3.5 py-2 text-xs whitespace-nowrap"
                      >
                        <CalendarClock size={14} aria-hidden="true" />
                        Solicitar turno
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>

          {bookings.length > 0 ? (
            <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Sparkles size={16} className="text-[var(--accent-text)]" aria-hidden="true" />
                <h3 className="text-base font-bold text-[var(--text-primary)] m-0">
                  Tus solicitudes recientes de servicios
                </h3>
              </div>
              <div className="divide-y divide-[var(--border-row)]">
                {bookings.slice(0, 5).map((bk) => (
                  <div key={bk.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <strong className="text-[var(--text-primary)]">{bk.serviceName}</strong>
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        {bk.storeName} · {bk.petName} · {bk.preferredDate} · {bk.preferredSlot}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBookings((prev) => prev.filter((item) => item.id !== bk.id))}
                      className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer bg-transparent border-0"
                    >
                      Quitar
                    </button>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      ) : null}

      {/* STORE DETAIL MODAL */}
      {selectedStore ? (
        <div
          className="fixed inset-0 z-[1400] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Catálogo de ${selectedStore.name}`}
          onClick={() => setSelectedStoreId(null)}
        >
          <div
            className="pp-modal-panel w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 md:p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs text-[var(--text-muted)] m-0">
                  {selectedStore.city} · {selectedStore.neighborhood}
                </p>
                <h3 className="text-xl font-bold text-[var(--text-primary)] m-0 mt-0.5">
                  {selectedStore.name}
                </h3>
                <p className="text-sm text-[var(--text-muted)] m-0 mt-1">{selectedStore.specialty}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedStoreId(null)}
                aria-label="Cerrar detalle de tienda"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span>{selectedStore.address}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedStore.hours}</span>
              {buildSafeTelUrl(selectedStore.phone) ? (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={buildSafeTelUrl(selectedStore.phone) || undefined}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] no-underline"
                  >
                    <Phone size={13} aria-hidden="true" />
                    {selectedStore.phone}
                  </a>
                </>
              ) : null}
            </div>

            {selectedStoreProducts.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">Productos disponibles</h4>
                <div className="divide-y divide-[var(--border-row)]">
                  {selectedStoreProducts.map((prod) => (
                    <div key={prod.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="block text-sm text-[var(--text-primary)]">{prod.name}</strong>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {prod.unitLabel} · {formatCop(prod.priceCop)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => addToCart(prod)}
                        className="pp-btn alt min-h-[38px] px-3 py-1.5 text-xs shrink-0 whitespace-nowrap"
                      >
                        Agregar
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {selectedStoreServices.length > 0 ? (
              <div className="space-y-3">
                <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">Servicios no veterinarios</h4>
                <div className="divide-y divide-[var(--border-row)]">
                  {selectedStoreServices.map((srv) => (
                    <div key={srv.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <strong className="block text-sm text-[var(--text-primary)]">{srv.name}</strong>
                        <span className="text-xs text-[var(--text-muted)] tabular-nums">
                          {srv.durationLabel} · {formatCop(srv.priceCop)}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStoreId(null);
                          setBookingNotice('');
                          setBookingPetName(activePetName || '');
                          setBookingService(srv);
                        }}
                        className="pp-btn min-h-[38px] px-3 py-1.5 text-xs shrink-0 whitespace-nowrap"
                      >
                        Solicitar turno
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* SHOPPING CART / ORDER LIST MODAL */}
      {cartOpen ? (
        <div
          className="fixed inset-0 z-[1410] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Lista de compra en Zoovio Market"
          onClick={() => setCartOpen(false)}
        >
          <div
            className="pp-modal-panel w-full max-w-lg max-h-[88dvh] flex flex-col rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 p-5 border-b border-[var(--border-row)]">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">Tu lista de compra</h3>
                <p className="text-xs text-[var(--text-muted)] m-0 tabular-nums">
                  {cartCount} {cartCount === 1 ? 'producto seleccionado' : 'productos seleccionados'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCartOpen(false)}
                aria-label="Cerrar lista de compra"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto flex-1 space-y-4">
              {orderNotice ? (
                <div role="status" className="rounded-xl bg-[var(--bg-hero)] border border-[var(--accent-text)]/25 p-3.5 text-sm text-[var(--text-primary)]">
                  {orderNotice}
                </div>
              ) : null}

              {cartDetails.length === 0 ? (
                <p className="text-sm text-[var(--text-muted)] text-center py-6 m-0">
                  Aún no has agregado productos. Explora comida, ropa, juguetes o accesorios para armar tu lista.
                </p>
              ) : (
                <>
                  <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('domicilio')}
                      className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                        deliveryMode === 'domicilio'
                          ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      A domicilio
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryMode('recogida')}
                      className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer ${
                        deliveryMode === 'recogida'
                          ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                          : 'text-[var(--text-muted)]'
                      }`}
                    >
                      Recoger en tienda
                    </button>
                  </div>

                  <div className="divide-y divide-[var(--border-row)]">
                    {cartDetails.map((item) => (
                      <div key={item.productId} className="py-3 flex items-center gap-3">
                        <SafeCatalogImage
                          src={item.product.imageUrl}
                          alt={item.product.name}
                          className="w-14 h-14 rounded-xl shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <strong className="block text-sm text-[var(--text-primary)] truncate">
                            {item.product.name}
                          </strong>
                          <span className="block text-xs text-[var(--text-muted)]">
                            {item.store?.name || 'Tienda'} · {formatCop(item.product.priceCop)}
                          </span>
                          <div className="flex items-center gap-2 mt-2">
                            <button
                              type="button"
                              aria-label="Disminuir cantidad"
                              onClick={() => updateCartQty(item.productId, -1)}
                              className="w-8 h-8 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <span className="text-sm font-semibold tabular-nums min-w-[20px] text-center text-[var(--text-primary)]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Aumentar cantidad"
                              onClick={() => updateCartQty(item.productId, 1)}
                              className="w-8 h-8 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              aria-label="Eliminar producto"
                              onClick={() => removeCartItem(item.productId)}
                              className="ml-auto w-8 h-8 rounded-lg text-[var(--text-muted)] hover:text-red-600 flex items-center justify-center cursor-pointer bg-transparent border-0"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-3 border-t border-[var(--border-row)] space-y-1.5 text-sm">
                    <div className="flex justify-between text-[var(--text-muted)]">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatCop(cartSubtotal)}</span>
                    </div>
                    <div className="flex justify-between text-[var(--text-muted)]">
                      <span>Envío estimado</span>
                      <span className="tabular-nums">{shippingFee === 0 ? 'Gratis' : formatCop(shippingFee)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-base text-[var(--text-primary)] pt-1">
                      <span>Total estimado</span>
                      <span className="tabular-nums">{formatCop(cartTotal)}</span>
                    </div>
                    {deliveryMode === 'domicilio' && shippingFee > 0 ? (
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        Envío gratis en pedidos desde {formatCop(120000)}.
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </div>

            {cartDetails.length > 0 ? (
              <div className="p-4 border-t border-[var(--border-row)] flex items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setCart([]);
                    setOrderNotice('');
                  }}
                  className="pp-btn alt min-h-[42px]"
                >
                  Vaciar
                </button>
                <button
                  type="button"
                  onClick={handleConfirmOrderList}
                  className="pp-btn min-h-[42px] flex-1"
                >
                  Preparar pedido
                </button>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* NON-VET SERVICE BOOKING MODAL */}
      {bookingService ? (
        <div
          className="fixed inset-0 z-[1420] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Solicitar ${bookingService.name}`}
          onClick={() => setBookingService(null)}
        >
          <form
            onSubmit={handleSubmitBooking}
            className="pp-modal-panel w-full max-w-md rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">
                  {bookingService.name}
                </h3>
                <p className="text-xs text-[var(--text-muted)] m-0 mt-1 tabular-nums">
                  {storeById.get(bookingService.storeId)?.name} · {bookingService.durationLabel} · {formatCop(bookingService.priceCop)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingService(null)}
                aria-label="Cerrar solicitud"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {bookingNotice ? (
              <div role="status" className="rounded-xl bg-[var(--bg-hero)] p-3 text-xs text-[var(--text-primary)]">
                {bookingNotice}
              </div>
            ) : null}

            <div className="space-y-3">
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Mascota
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={bookingPetName}
                  onChange={(e) => setBookingPetName(e.target.value)}
                  placeholder={userDisplayName ? `Mascota de ${userDisplayName}` : 'Nombre de tu mascota'}
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Fecha preferida
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Franja horaria
                  <select
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value)}
                    className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                  >
                    <option value="09:00">09:00</option>
                    <option value="10:00">10:00</option>
                    <option value="11:30">11:30</option>
                    <option value="14:00">14:00</option>
                    <option value="16:00">16:00</option>
                  </select>
                </label>
              </div>
              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Notas o preferencias (opcional)
                <textarea
                  rows={2}
                  maxLength={240}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="Ej. Prefiere corte corto o se pone nervioso con el secador."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setBookingService(null)} className="pp-btn alt min-h-[42px]">
                Cerrar
              </button>
              <button type="submit" className="pp-btn min-h-[42px]">
                Guardar solicitud
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* REGISTER STORE MODAL */}
      {registerOpen ? (
        <div
          className="fixed inset-0 z-[1430] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Registrar tienda en Zoovio Market"
          onClick={() => setRegisterOpen(false)}
        >
          <form
            onSubmit={handleRegisterStore}
            className="pp-modal-panel w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">Registrar tienda</h3>
                <p className="text-xs text-[var(--text-muted)] m-0 mt-1">
                  Publica tiendas de comida, ropa, accesorios o servicios no veterinarios en este dispositivo.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRegisterOpen(false)}
                aria-label="Cerrar registro"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center shrink-0 cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {registerError ? (
              <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-200">
                {registerError}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block text-xs font-semibold text-[var(--text-primary)] sm:col-span-2">
                Nombre de la tienda *
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Ej. Mundo Peludo Boutique"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)] sm:col-span-2">
                Especialidad
                <input
                  type="text"
                  maxLength={120}
                  value={storeSpecialty}
                  onChange={(e) => setStoreSpecialty(e.target.value)}
                  placeholder="Ej. Ropa, snacks naturales y camas lavables"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Ciudad *
                <input
                  type="text"
                  required
                  maxLength={50}
                  value={storeCity}
                  onChange={(e) => setStoreCity(e.target.value)}
                  placeholder="Ej. Bogotá"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Barrio o sector
                <input
                  type="text"
                  maxLength={50}
                  value={storeNeighborhood}
                  onChange={(e) => setStoreNeighborhood(e.target.value)}
                  placeholder="Ej. Cedritos"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)] sm:col-span-2">
                Dirección *
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={storeAddress}
                  onChange={(e) => setStoreAddress(e.target.value)}
                  placeholder="Ej. Calle 140 # 12-30"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Horario
                <input
                  type="text"
                  maxLength={60}
                  value={storeHours}
                  onChange={(e) => setStoreHours(e.target.value)}
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Teléfono / WhatsApp
                <input
                  type="tel"
                  maxLength={24}
                  value={storePhone}
                  onChange={(e) => setStorePhone(e.target.value)}
                  placeholder="+573001234567"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Categoría principal
                <select
                  value={storeCategory}
                  onChange={(e) => setStoreCategory(e.target.value as TiendaProductCategory)}
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                >
                  {(Object.keys(TIENDA_PRODUCT_CATEGORY_LABELS) as TiendaProductCategory[]).map((cat) => (
                    <option key={cat} value={cat}>
                      {TIENDA_PRODUCT_CATEGORY_LABELS[cat]}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)] pt-5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={storeDelivery}
                  onChange={(e) => setStoreDelivery(e.target.checked)}
                  className="w-4 h-4 accent-[#006e65]"
                />
                Ofrece envío a domicilio
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Primer producto (opcional)
                <input
                  type="text"
                  maxLength={90}
                  value={firstProductName}
                  onChange={(e) => setFirstProductName(e.target.value)}
                  placeholder="Ej. Chaqueta térmica talla M"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>

              <label className="block text-xs font-semibold text-[var(--text-primary)]">
                Precio COP (opcional)
                <input
                  type="number"
                  min={0}
                  step={500}
                  value={firstProductPrice}
                  onChange={(e) => setFirstProductPrice(e.target.value)}
                  placeholder="45000"
                  className="mt-1 w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] tabular-nums"
                />
              </label>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button type="button" onClick={() => setRegisterOpen(false)} className="pp-btn alt min-h-[42px]">
                Cancelar
              </button>
              <button type="submit" className="pp-btn min-h-[42px]">
                Publicar tienda
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
