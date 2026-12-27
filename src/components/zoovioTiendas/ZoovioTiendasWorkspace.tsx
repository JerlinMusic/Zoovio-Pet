import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  Check,
  Clock,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Plus,
  Scale,
  Search,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Truck,
  X,
} from 'lucide-react';
import {
  advanceVendorOrderStatus,
  buildOrderNumber,
  buildSafeTelUrl,
  buildSafeWhatsAppUrl,
  computeMarketCartSummary,
  computeProductRating,
  filterAndSortMarketProducts,
  formatMarketCop,
  getAvailableBrands,
  getAvailableSubcategories,
  isProductCompatibleWithPet,
  mapPetBirthToMarketAge,
  mapPetSpeciesToMarket,
  mapPetWeightToMarketSize,
  MARKET_AGE_LABELS,
  MARKET_CATEGORY_SHORT_LABELS,
  MARKET_SIZE_LABELS,
  MARKET_SPECIES_LABELS,
  MARKET_VENDOR_TYPE_LABELS,
  MAX_COMPARE_ITEMS,
  readMarketState,
  writeMarketState,
  type MarketCategory,
  type MarketDeliveryMode,
  type MarketOrder,
  type MarketPaymentMethod,
  type MarketPetAge,
  type MarketPetSize,
  type MarketProduct,
  type MarketReview,
  type MarketServiceBooking,
  type MarketSpecies,
  type MarketStateSnapshot,
  type MarketVendor,
  type MarketVisualKey,
} from '../../lib/zoovioMarket';
import {
  buildDefaultNextDueIso,
  buildShoppingAiContextPayload,
  evaluateHealthCompatibility,
  evaluateRepurchaseReminders,
  getPersonalizedMarketRecommendations,
  MARKET_PREFERENCE_LABELS,
  readMarketPreferences,
  readMarketReminders,
  writeMarketPreferences,
  writeMarketReminders,
  type MarketHealthProfileInput,
  type MarketPreferenceGoal,
  type MarketRepurchaseReminder,
  type PetBotShoppingContextPayload,
} from '../../lib/zoovioMarketAi';
import { fetchMarketProducts } from '../../market/marketApi.ts';
import { SafeMarketImage } from './marketMedia';
import { MarketProductDetailModal } from './MarketProductDetailModal';
import { MarketCompareModal } from './MarketCompareModal';
import { MarketCartOrdersDrawer } from './MarketCartOrdersDrawer';
import { MarketVendorPortal } from './MarketVendorPortal';
import { MarketRepurchasePanel } from './MarketRepurchasePanel';
import './zoovio-market.css';

type MarketTab = 'marketplace' | 'catalogo' | 'reposicion' | 'servicios' | 'aliados' | 'proveedores' | 'mi_comercio';

const MarketLivePublicStore = React.lazy(() =>
  import('../zoovioMarket/MarketLivePublicStore').then((m) => ({ default: m.MarketLivePublicStore }))
);
const MarketLiveProviderPanel = React.lazy(() =>
  import('../zoovioMarket/MarketLiveProviderPanel').then((m) => ({ default: m.MarketLiveProviderPanel }))
);

export interface ZoovioTiendasWorkspaceProps {
  defaultTab?: MarketTab;
  storePortalOnly?: boolean;
  activePetName?: string;
  activePetSpecies?: string;
  activePetBirth?: string;
  activePetWeightKg?: number;
  healthProfile?: MarketHealthProfileInput | null;
  userDisplayName?: string;
  userUid?: string;
  getIdToken?: () => Promise<string | undefined | null>;
  onOpenShoppingAi?: () => void;
  onShoppingContextChange?: (context: PetBotShoppingContextPayload) => void;
  canAccessStoreWorkspace?: boolean;
  onOpenStoreWorkspace?: (section?: 'resumen' | 'tienda' | 'catalogo' | 'inventario' | 'servicios' | 'pedidos' | 'logistica' | 'ventas' | 'market' | 'verificacion') => void;
  onStatusMessage?: (msg: string) => void;
}

const CATEGORY_KEYS: Array<'todo' | MarketCategory> = [
  'todo',
  'alimentacion',
  'accesorios',
  'higiene',
  'veterinario',
  'servicios_clinicos',
];

export const ZoovioTiendasWorkspace: React.FC<ZoovioTiendasWorkspaceProps> = ({
  defaultTab,
  storePortalOnly = false,
  activePetName,
  activePetSpecies,
  activePetBirth,
  activePetWeightKg,
  healthProfile,
  userDisplayName,
  userUid,
  getIdToken,
  onOpenShoppingAi,
  onShoppingContextChange,
  canAccessStoreWorkspace = false,
  onOpenStoreWorkspace,
  onStatusMessage,
}) => {
  const [market, setMarket] = useState<MarketStateSnapshot>(() => readMarketState());
  const [preferences, setPreferences] = useState<MarketPreferenceGoal[]>(() => readMarketPreferences());
  const [reminders, setReminders] = useState<MarketRepurchaseReminder[]>(() => readMarketReminders());
  const [activeTab, setActiveTab] = useState<MarketTab>(defaultTab || 'catalogo');

  // Catalog filters
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'todo' | MarketCategory>('todo');
  const [subcategory, setSubcategory] = useState('todas');
  const [species, setSpecies] = useState<MarketSpecies>('todos');
  const [size, setSize] = useState<MarketPetSize>('todos');
  const [age, setAge] = useState<MarketPetAge>('todas');
  const [brand, setBrand] = useState('todas');
  const [highlight, setHighlight] = useState<'todos' | 'destacados' | 'novedades' | 'veterinario_regulado'>('todos');
  const [sort, setSort] = useState<'relevancia' | 'precio_asc' | 'precio_desc' | 'rating_desc'>('relevancia');
  const [onlyFavorites, setOnlyFavorites] = useState(false);

  // Interactive panels
  const [cartOpen, setCartOpen] = useState(false);
  const [cartInitialView, setCartInitialView] = useState<'carrito' | 'pedidos'>('carrito');
  const [detailProductId, setDetailProductId] = useState<string | null>(null);
  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [selectedVendorId, setSelectedVendorId] = useState<string | null>(null);

  // Service booking modal
  const [bookingItem, setBookingItem] = useState<MarketProduct | null>(null);
  const [bookingPetName, setBookingPetName] = useState(activePetName || '');
  const [bookingDate, setBookingDate] = useState('');
  const [bookingSlot, setBookingSlot] = useState('10:00');
  const [bookingNotes, setBookingNotes] = useState('');
  const [bookingNotice, setBookingNotice] = useState('');

  useEffect(() => {
    writeMarketState(market);
  }, [market]);

  useEffect(() => {
    writeMarketPreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    writeMarketReminders(reminders);
  }, [reminders]);

  const effectiveHealthProfile = useMemo<MarketHealthProfileInput | null>(() => {
    if (healthProfile) return healthProfile;
    if (!activePetName && !activePetSpecies && !activePetBirth && !activePetWeightKg) return null;
    return {
      petName: activePetName,
      species: activePetSpecies,
      birth: activePetBirth,
      weightKg: activePetWeightKg,
    };
  }, [healthProfile, activePetName, activePetSpecies, activePetBirth, activePetWeightKg]);

  const shoppingAiContext = useMemo(
    () =>
      buildShoppingAiContextPayload({
        vendors: market.vendors,
        products: market.products,
        preferences,
        reminders,
        favorites: market.favorites,
      }),
    [market.vendors, market.products, preferences, reminders, market.favorites]
  );
  const [officialShoppingContext, setOfficialShoppingContext] = useState<PetBotShoppingContextPayload | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetchMarketProducts()
      .then((catalog) => {
        if (cancelled || catalog.products.length === 0) return;
        const products = catalog.products.slice(0, 12).map((product) => ({
          id: product.id,
          sku: product.id,
          name: product.name,
          brand: product.brand,
          vendorName: catalog.providers.find((provider) => provider.id === product.providerId)?.commercialName || 'Proveedor aliado',
          category: product.categoryId,
          subcategory: product.subcategory,
          species: product.species,
          sizes: ['todos'],
          ages: ['todas'],
          priceCop: product.priceCop,
          unitLabel: 'unidad',
          stock: product.stock,
          availability: product.stock <= 0 ? 'agotado' as const : product.stock <= 5 ? 'stock_bajo' as const : 'disponible' as const,
          compositionSummary: product.description.slice(0, 80),
        }));
        setOfficialShoppingContext({
          moduleName: 'Zoovio Market',
          totalStores: catalog.providers.length,
          totalCatalogItems: products.length,
          availableItemsCount: products.filter((item) => item.availability !== 'agotado').length,
          outOfStockItemsCount: products.filter((item) => item.availability === 'agotado').length,
          stores: catalog.providers.map((provider) => ({
            id: provider.id,
            name: provider.commercialName,
            type: provider.vendorType,
            city: provider.city,
            neighborhood: provider.neighborhood,
            specialty: provider.specialty,
            deliveryEstimate: 'Según cobertura',
            productCount: catalog.products.filter((product) => product.providerId === provider.id).length,
          })),
          products,
          preferences,
          dueRemindersCount: 0,
          reminderHighlights: [],
          favoriteProductNames: [],
          healthDisclaimer:
            'Las recomendaciones de compra son orientativas y no sustituyen el criterio de un médico veterinario. No se usan datos clínicos de Zoovio Health.',
        });
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [preferences]);

  useEffect(() => {
    onShoppingContextChange?.(officialShoppingContext || shoppingAiContext);
  }, [officialShoppingContext, shoppingAiContext, onShoppingContextChange]);

  const personalizedRecommendations = useMemo(
    () =>
      getPersonalizedMarketRecommendations({
        products: market.products,
        health: effectiveHealthProfile,
        preferences,
        favoriteIds: market.favorites,
        limit: 3,
      }),
    [market.products, effectiveHealthProfile, preferences, market.favorites]
  );

  const dueRemindersCount = useMemo(
    () =>
      evaluateRepurchaseReminders(reminders).filter(
        (r) => r.urgency === 'vencida' || r.urgency === 'proxima'
      ).length,
    [reminders]
  );

  useEffect(() => {
    if (activePetName && !bookingPetName) {
      setBookingPetName(activePetName);
    }
  }, [activePetName, bookingPetName]);

  const petSpecies = useMemo(() => mapPetSpeciesToMarket(activePetSpecies), [activePetSpecies]);
  const petSize = useMemo(() => mapPetWeightToMarketSize(activePetWeightKg), [activePetWeightKg]);
  const petAge = useMemo(() => mapPetBirthToMarketAge(activePetBirth), [activePetBirth]);

  const vendorsById = useMemo(() => {
    const map = new Map<string, MarketVendor>();
    for (const v of market.vendors) map.set(v.id, v);
    return map;
  }, [market.vendors]);

  const productsById = useMemo(() => {
    const map = new Map<string, MarketProduct>();
    for (const p of market.products) map.set(p.id, p);
    return map;
  }, [market.products]);

  const subcategories = useMemo(
    () => getAvailableSubcategories(market.products, category),
    [market.products, category]
  );

  const brands = useMemo(() => getAvailableBrands(market.products), [market.products]);

  const catalogProducts = useMemo(
    () =>
      filterAndSortMarketProducts(
        market.products.filter((p) => !p.isServiceItem || category === 'servicios_clinicos'),
        vendorsById,
        {
          query,
          category,
          subcategory,
          species,
          size,
          age,
          brand,
          highlight,
          sort,
          onlyFavorites,
          favoriteIds: market.favorites,
          activePetSpecies: petSpecies,
          activePetSize: petSize,
          activePetAge: petAge,
        }
      ),
    [
      market.products,
      market.favorites,
      vendorsById,
      query,
      category,
      subcategory,
      species,
      size,
      age,
      brand,
      highlight,
      sort,
      onlyFavorites,
      petSpecies,
      petSize,
      petAge,
    ]
  );

  const serviceItems = useMemo(
    () =>
      filterAndSortMarketProducts(
        market.products.filter((p) => p.isServiceItem),
        vendorsById,
        {
          query,
          category: 'todo',
          subcategory: 'todas',
          species,
          size,
          age,
          brand: 'todas',
          highlight: 'todos',
          sort: 'relevancia',
          onlyFavorites: false,
          favoriteIds: [],
          activePetSpecies: petSpecies,
          activePetSize: petSize,
          activePetAge: petAge,
        }
      ),
    [market.products, vendorsById, query, species, size, age, petSpecies, petSize, petAge]
  );

  const filteredVendors = useMemo(() => {
    const q = query.trim().toLowerCase();
    return market.vendors.filter((v) => {
      if (species !== 'todos' && !v.species.includes('todos') && !v.species.includes(species)) return false;
      if (!q) return true;
      return [v.name, v.specialty, v.city, v.neighborhood, v.address, MARKET_VENDOR_TYPE_LABELS[v.vendorType]]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [market.vendors, species, query]);

  const cartCount = useMemo(
    () => market.cart.reduce((sum, item) => sum + item.quantity, 0),
    [market.cart]
  );

  const comparedProducts = useMemo(
    () =>
      compareIds
        .map((id) => productsById.get(id))
        .filter((p): p is MarketProduct => Boolean(p)),
    [compareIds, productsById]
  );

  const detailProduct = detailProductId ? productsById.get(detailProductId) || null : null;
  const selectedVendor = selectedVendorId ? vendorsById.get(selectedVendorId) || null : null;

  const notify = (msg: string) => onStatusMessage?.(msg);

  const handleToggleFavorite = (productId: string) => {
    setMarket((prev) => ({
      ...prev,
      favorites: prev.favorites.includes(productId)
        ? prev.favorites.filter((id) => id !== productId)
        : [...prev.favorites, productId],
    }));
  };

  const handleToggleCompare = (productId: string) => {
    setCompareIds((prev) => {
      if (prev.includes(productId)) return prev.filter((id) => id !== productId);
      if (prev.length >= MAX_COMPARE_ITEMS) {
        notify(`Puedes comparar hasta ${MAX_COMPARE_ITEMS} productos al mismo tiempo.`);
        return prev;
      }
      return [...prev, productId];
    });
  };

  const handleAddToCart = (product: MarketProduct) => {
    if (product.isServiceItem) {
      setBookingNotice('');
      setBookingPetName(activePetName || '');
      setBookingItem(product);
      return;
    }
    setMarket((prev) => {
      const existing = prev.cart.find((i) => i.productId === product.id);
      const nextQty = (existing?.quantity || 0) + 1;
      if (nextQty > product.stock) return prev;
      const nextCart = existing
        ? prev.cart.map((i) => (i.productId === product.id ? { ...i, quantity: nextQty } : i))
        : [...prev.cart, { productId: product.id, quantity: 1 }];
      return { ...prev, cart: nextCart };
    });
    notify(`«${product.name}» se agregó al carrito.`);
  };

  const handleUpdateCartQty = (productId: string, delta: number) => {
    setMarket((prev) => {
      const product = prev.products.find((p) => p.id === productId);
      const maxStock = product ? product.stock : 20;
      const nextCart = prev.cart
        .map((i) =>
          i.productId === productId
            ? { ...i, quantity: Math.min(maxStock, i.quantity + delta) }
            : i
        )
        .filter((i) => i.quantity > 0);
      return { ...prev, cart: nextCart };
    });
  };

  const handleRemoveCartItem = (productId: string) => {
    setMarket((prev) => ({
      ...prev,
      cart: prev.cart.filter((i) => i.productId !== productId),
    }));
  };

  const handlePlaceOrder = (payload: {
    deliveryMode: MarketDeliveryMode;
    paymentMethod: MarketPaymentMethod;
    couponCode: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    deliveryNotes: string;
  }): MarketOrder | null => {
    if (market.cart.length === 0) return null;
    const nowIso = new Date().toISOString();
    const summary = computeMarketCartSummary(
      market.cart,
      productsById,
      vendorsById,
      payload.deliveryMode,
      payload.couponCode,
      nowIso
    );

    const items = market.cart
      .map((c) => {
        const prod = productsById.get(c.productId);
        if (!prod) return null;
        const vendor = vendorsById.get(prod.vendorId);
        const rate = vendor?.commissionRatePercent ?? 8;
        const lineTotal = prod.priceCop * c.quantity;
        const commission = Math.round((lineTotal * rate) / 100);
        return {
          productId: prod.id,
          vendorId: prod.vendorId,
          vendorName: vendor?.name || 'Comercio aliado',
          sku: prod.sku,
          name: prod.name,
          brand: prod.brand,
          unitPriceCop: prod.priceCop,
          quantity: c.quantity,
          lineTotalCop: lineTotal,
          commissionRatePercent: rate,
          commissionCop: commission,
          vendorNetCop: lineTotal - commission,
          regulatedVetProduct: prod.regulatedVetProduct,
          requiresPrescription: prod.requiresPrescription,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    const order: MarketOrder = {
      id: `ord-${Date.now()}`,
      orderNumber: buildOrderNumber(market.orders.length),
      createdAtIso: nowIso,
      customerName: payload.customerName,
      customerPhone: payload.customerPhone,
      petName: activePetName,
      deliveryMode: payload.deliveryMode,
      deliveryAddress: payload.deliveryAddress,
      deliveryNotes: payload.deliveryNotes,
      paymentMethod: payload.paymentMethod,
      couponCode: summary.appliedCoupon?.code,
      items,
      vendorSplits: summary.vendorSplits,
      subtotalCop: summary.subtotalCop,
      discountCop: summary.discountCop,
      shippingFeeCop: summary.shippingFeeCop,
      totalCop: summary.totalCop,
      commissionTotalCop: summary.commissionTotalCop,
      vendorNetTotalCop: summary.vendorNetTotalCop,
      status: 'pendiente',
      statusHistory: [
        {
          status: 'pendiente',
          atIso: nowIso,
          note: 'Pedido registrado localmente en Zoovio Market.',
        },
      ],
      simulatedCheckout: true,
    };

    setMarket((prev) => ({
      ...prev,
      cart: [],
      orders: [order, ...prev.orders],
      products: prev.products.map((p) => {
        const bought = prev.cart.find((c) => c.productId === p.id);
        if (!bought || p.isServiceItem) return p;
        return { ...p, stock: Math.max(0, p.stock - bought.quantity) };
      }),
    }));

    notify(`Pedido ${order.orderNumber} confirmado en tu historial.`);
    return order;
  };

  const handleSubmitReview = (
    productId: string,
    authorName: string,
    rating: number,
    title: string,
    comment: string
  ) => {
    const review: MarketReview = {
      id: `rev-${Date.now()}`,
      productId,
      authorName: authorName.slice(0, 50),
      rating: Math.max(1, Math.min(5, rating)),
      title: title.slice(0, 80),
      comment: comment.slice(0, 320),
      createdAtIso: new Date().toISOString(),
    };
    setMarket((prev) => {
      const nextReviews = [review, ...prev.reviews];
      return {
        ...prev,
        reviews: nextReviews,
        products: prev.products.map((p) => {
          if (p.id !== productId) return p;
          const computed = computeProductRating(productId, nextReviews, p.ratingAverage, p.reviewCount);
          return { ...p, ratingAverage: computed.average, reviewCount: computed.count };
        }),
      };
    });
    notify('Tu valoración se guardó en este dispositivo.');
  };

  const handleSubmitBooking = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bookingItem) return;
    if (!bookingPetName.trim() || !bookingDate) {
      setBookingNotice('Indica el nombre de la mascota y la fecha preferida.');
      return;
    }
    const vendor = vendorsById.get(bookingItem.vendorId);
    const created: MarketServiceBooking = {
      id: `srvbk-${Date.now()}`,
      productId: bookingItem.id,
      vendorId: bookingItem.vendorId,
      vendorName: vendor?.name || 'Aliado Zoovio',
      serviceName: bookingItem.name,
      petName: bookingPetName.trim().slice(0, 60),
      preferredDate: bookingDate,
      preferredSlot: bookingSlot,
      notes: bookingNotes.trim().slice(0, 240),
      status: 'solicitada',
      createdAtIso: new Date().toISOString(),
    };
    setMarket((prev) => ({
      ...prev,
      serviceBookings: [created, ...prev.serviceBookings].slice(0, 30),
    }));
    setBookingNotes('');
    setBookingNotice(`Solicitud guardada para ${created.petName} el ${created.preferredDate} a las ${created.preferredSlot}.`);
    notify(`Solicitud de «${created.serviceName}» registrada.`);
  };

  const handleRegisterVendor = (
    payload: Omit<MarketVendor, 'id' | 'verified' | 'active' | 'isCustom'> & {
      firstProductName?: string;
      firstProductPriceCop?: number;
    }
  ) => {
    const newId = `vendor-custom-${Date.now()}`;
    const newVendor: MarketVendor = {
      id: newId,
      name: payload.name,
      vendorType: payload.vendorType,
      specialty: payload.specialty,
      description: payload.description,
      city: payload.city,
      neighborhood: payload.neighborhood,
      address: payload.address,
      hours: payload.hours,
      phone: payload.phone,
      deliveryAvailable: payload.deliveryAvailable,
      deliveryEstimate: payload.deliveryEstimate,
      pickupAvailable: payload.pickupAvailable,
      categories: payload.categories,
      species: payload.species,
      visualKey: payload.visualKey,
      commissionRatePercent: payload.commissionRatePercent,
      verified: false,
      active: true,
      settlementAccountHint: payload.settlementAccountHint,
      isCustom: true,
    };

    const nextProducts = [...market.products];
    if (payload.firstProductName && payload.firstProductPriceCop && payload.firstProductPriceCop > 0) {
      const cat = payload.categories[0] || 'alimentacion';
      const vis: MarketVisualKey =
        cat === 'veterinario'
          ? 'vet_care'
          : cat === 'servicios_clinicos'
          ? 'clinic_service'
          : cat === 'higiene'
          ? 'grooming'
          : cat === 'accesorios'
          ? 'apparel'
          : 'food';
      nextProducts.unshift({
        id: `mkt-custom-${Date.now()}`,
        vendorId: newId,
        sku: `ZM-${String(Date.now()).slice(-5)}`,
        name: payload.firstProductName.slice(0, 90),
        brand: payload.name.slice(0, 50),
        category: cat,
        subcategory: 'General',
        species: ['perro', 'gato'],
        sizes: ['todos'],
        ages: ['todas'],
        priceCop: Math.min(20000000, payload.firstProductPriceCop),
        unitLabel: 'Unidad',
        stock: 15,
        active: true,
        isNew: true,
        description: `Artículo publicado por ${payload.name}.`,
        features: ['Publicado desde el panel de comercios aliados'],
        composition: ['Información suministrada por el proveedor'],
        visualKey: vis,
        ratingAverage: 5,
        reviewCount: 0,
        isCustom: true,
      });
    }

    setMarket((prev) => ({
      ...prev,
      vendors: [newVendor, ...prev.vendors],
      products: nextProducts,
    }));
    notify(`Comercio «${newVendor.name}» registrado en Zoovio Market.`);
  };

  const handleAddProduct = (
    product: Omit<MarketProduct, 'id' | 'ratingAverage' | 'reviewCount' | 'isCustom'>
  ) => {
    const created: MarketProduct = {
      ...product,
      id: `mkt-custom-${Date.now()}`,
      ratingAverage: 5,
      reviewCount: 0,
      isCustom: true,
    };
    setMarket((prev) => ({
      ...prev,
      products: [created, ...prev.products],
    }));
    notify(`«${created.name}» agregado al inventario.`);
  };

  const handleUpdateProduct = (
    productId: string,
    patch: Partial<Pick<MarketProduct, 'priceCop' | 'stock' | 'active'>>
  ) => {
    setMarket((prev) => ({
      ...prev,
      products: prev.products.map((p) => (p.id === productId ? { ...p, ...patch } : p)),
    }));
  };

  const handleDeleteCustomProduct = (productId: string) => {
    setMarket((prev) => ({
      ...prev,
      products: prev.products.filter((p) => p.id !== productId),
    }));
  };

  const handleAdvanceOrderStatus = (orderId: string, vendorId: string) => {
    setMarket((prev) => ({
      ...prev,
      orders: prev.orders.map((order) =>
        order.id === orderId ? advanceVendorOrderStatus(order, vendorId) : order
      ),
    }));
    notify('Estado del pedido actualizado.');
  };

  const resetCatalogFilters = () => {
    setQuery('');
    setCategory('todo');
    setSubcategory('todas');
    setSpecies('todos');
    setSize('todos');
    setAge('todas');
    setBrand('todas');
    setHighlight('todos');
    setOnlyFavorites(false);
  };

  const applyActivePetFilter = () => {
    if (petSpecies) setSpecies(petSpecies);
    if (petSize) setSize(petSize);
    if (petAge) setAge(petAge);
    setActiveTab('catalogo');
  };

  const handleTogglePreference = (goal: MarketPreferenceGoal) => {
    setPreferences((prev) =>
      prev.includes(goal) ? prev.filter((item) => item !== goal) : [...prev, goal]
    );
  };

  const handleAddReminder = (productId: string, intervalDays: number) => {
    const product = productsById.get(productId);
    if (!product) return;
    const vendor = vendorsById.get(product.vendorId);
    const nowIso = new Date().toISOString();
    setReminders((prev) => {
      const existing = prev.find((r) => r.productId === productId);
      if (existing) {
        return prev.map((r) =>
          r.productId === productId
            ? {
                ...r,
                intervalDays,
                nextDueIso: buildDefaultNextDueIso(r.lastPurchasedIso, intervalDays),
                active: true,
              }
            : r
        );
      }
      const created: MarketRepurchaseReminder = {
        id: `rem-${Date.now()}-${productId}`,
        productId,
        productName: product.name,
        category: product.category,
        vendorName: vendor?.name || 'Comercio aliado',
        intervalDays,
        lastPurchasedIso: nowIso,
        nextDueIso: buildDefaultNextDueIso(nowIso, intervalDays),
        petName: activePetName,
        active: true,
      };
      return [created, ...prev];
    });
    notify(`Recordatorio de reposición guardado para «${product.name}» cada ${intervalDays} días.`);
  };

  const handleMarkRestocked = (reminderId: string) => {
    const nowIso = new Date().toISOString();
    setReminders((prev) =>
      prev.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              lastPurchasedIso: nowIso,
              nextDueIso: buildDefaultNextDueIso(nowIso, r.intervalDays),
            }
          : r
      )
    );
    notify('Reposición registrada. Se actualizó la próxima fecha.');
  };

  const handleUpdateReminderInterval = (reminderId: string, intervalDays: number) => {
    setReminders((prev) =>
      prev.map((r) =>
        r.id === reminderId
          ? {
              ...r,
              intervalDays,
              nextDueIso: buildDefaultNextDueIso(r.lastPurchasedIso, intervalDays),
            }
          : r
      )
    );
  };

  const handleRemoveReminder = (reminderId: string) => {
    setReminders((prev) => prev.filter((r) => r.id !== reminderId));
  };

  return (
    <div className="zm-shell" data-workspace-content>
      {/* Editorial Marketplace Hero */}
      <section className="zm-hero">
        <div className="zm-hero-copy">
          <p className="zm-kicker">Zoovio Market · Marketplace de bienestar animal</p>
          <h2 className="zm-hero-title">
            El espacio donde el bienestar animal encuentra todo lo que necesita
          </h2>
          <p className="zm-hero-subtitle">
            Nutrición, accesorios, higiene, productos veterinarios regulados y servicios de clínicas y comercios aliados — con inventario, carrito y pedidos independientes.
          </p>
          <div className="zm-hero-actions">
            {onOpenShoppingAi ? (
              <button
                type="button"
                onClick={onOpenShoppingAi}
                className="pp-btn alt min-h-[42px] whitespace-nowrap"
              >
                <Sparkles size={15} aria-hidden="true" />
                PetBot IA
              </button>
            ) : activePetName && petSpecies ? (
              <button
                type="button"
                onClick={applyActivePetFilter}
                className="pp-btn alt min-h-[42px] whitespace-nowrap"
              >
                Recomendados para {activePetName}
              </button>
            ) : null}
            {canAccessStoreWorkspace && onOpenStoreWorkspace ? (
              <button
                type="button"
                onClick={() => onOpenStoreWorkspace('resumen')}
                className="pp-btn alt min-h-[42px] whitespace-nowrap"
              >
                <Store size={15} aria-hidden="true" />
                Gestionar mi tienda
              </button>
            ) : null}
            <button
              type="button"
              onClick={() => {
                setCartInitialView('pedidos');
                setCartOpen(true);
              }}
              className="pp-btn alt min-h-[42px] whitespace-nowrap"
            >
              Mis pedidos ({market.orders.length})
            </button>
            <button
              type="button"
              onClick={() => {
                setCartInitialView('carrito');
                setCartOpen(true);
              }}
              className="pp-btn min-h-[42px] whitespace-nowrap"
              aria-label={`Abrir carrito (${cartCount} productos)`}
            >
              <ShoppingBag size={16} aria-hidden="true" />
              Carrito ({cartCount})
            </button>
          </div>
        </div>
        <div className="zm-hero-media">
          <SafeMarketImage
            visualKey="hero"
            alt="Selección de bienestar animal en Zoovio Market"
            loading="eager"
          />
        </div>
      </section>

      {/* Primary Navigation, Search & Smart Filter Rail */}
      <section className="zm-nav-bar">
        <div className="zm-nav-row">
          <div className="zm-tabs" role="tablist" aria-label="Secciones de Zoovio Market">
            {(
              [
                { id: 'marketplace', label: 'Tienda oficial' },
                { id: 'catalogo', label: 'Catálogo' },
                {
                  id: 'reposicion',
                  label: dueRemindersCount > 0 ? `Reposición (${dueRemindersCount})` : 'Reposición',
                },
                { id: 'servicios', label: `Servicios (${serviceItems.length})` },
                { id: 'aliados', label: `Comercios (${market.vendors.length})` },
                { id: 'proveedores', label: 'Proveedores' },
                { id: 'mi_comercio', label: 'Mi comercio' },
              ] as const
            ).filter((tab) => !storePortalOnly || tab.id === 'proveedores' || tab.id === 'mi_comercio').map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => setActiveTab(tab.id)}
                className="zm-tab"
              >
                {tab.label}
              </button>
            ))}
          </div>

          {activeTab !== 'marketplace' && activeTab !== 'mi_comercio' ? (
            <div className="zm-search-wrap">
              <Search size={16} className="zm-search-icon" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar producto, ingrediente, marca o ciudad…"
                aria-label="Buscar en Zoovio Market"
                className="zm-search-input"
              />
            </div>
          ) : null}
        </div>

        {activeTab === 'catalogo' ? (
          <div className="zm-filter-rail">
            <div className="zm-category-tabs" role="group" aria-label="Categorías principales">
              {CATEGORY_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  aria-pressed={category === key}
                  onClick={() => {
                    setCategory(key);
                    setSubcategory('todas');
                  }}
                  className="zm-cat-link"
                >
                  {key === 'todo' ? 'Todo' : MARKET_CATEGORY_SHORT_LABELS[key]}
                </button>
              ))}
            </div>

            <div className="zm-filter-selects">
              {subcategories.length > 1 ? (
                <select
                  aria-label="Subcategoría"
                  value={subcategory}
                  onChange={(e) => setSubcategory(e.target.value)}
                  className="zm-select"
                >
                  <option value="todas">Subcategoría: Todas</option>
                  {subcategories.map((sub) => (
                    <option key={sub} value={sub}>
                      {sub}
                    </option>
                  ))}
                </select>
              ) : null}

              <select
                aria-label="Especie"
                value={species}
                onChange={(e) => setSpecies(e.target.value as MarketSpecies)}
                className="zm-select"
              >
                {(Object.keys(MARKET_SPECIES_LABELS) as MarketSpecies[]).map((sp) => (
                  <option key={sp} value={sp}>
                    {sp === 'todos' ? 'Especie: Todas' : MARKET_SPECIES_LABELS[sp]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Tamaño"
                value={size}
                onChange={(e) => setSize(e.target.value as MarketPetSize)}
                className="zm-select"
              >
                {(Object.keys(MARKET_SIZE_LABELS) as MarketPetSize[]).map((sz) => (
                  <option key={sz} value={sz}>
                    {MARKET_SIZE_LABELS[sz]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Edad"
                value={age}
                onChange={(e) => setAge(e.target.value as MarketPetAge)}
                className="zm-select"
              >
                {(Object.keys(MARKET_AGE_LABELS) as MarketPetAge[]).map((ag) => (
                  <option key={ag} value={ag}>
                    {MARKET_AGE_LABELS[ag]}
                  </option>
                ))}
              </select>

              <select
                aria-label="Marca"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                className="zm-select"
              >
                <option value="todas">Marca: Todas</option>
                {brands.map((br) => (
                  <option key={br} value={br}>
                    {br}
                  </option>
                ))}
              </select>

              <select
                aria-label="Destacados"
                value={highlight}
                onChange={(e) =>
                  setHighlight(
                    e.target.value as 'todos' | 'destacados' | 'novedades' | 'veterinario_regulado'
                  )
                }
                className="zm-select"
              >
                <option value="todos">Colección: Todo</option>
                <option value="destacados">Destacados</option>
                <option value="novedades">Novedades</option>
                <option value="veterinario_regulado">Veterinarios regulados</option>
              </select>

              <select
                aria-label="Ordenar por"
                value={sort}
                onChange={(e) =>
                  setSort(
                    e.target.value as 'relevancia' | 'precio_asc' | 'precio_desc' | 'rating_desc'
                  )
                }
                className="zm-select"
              >
                <option value="relevancia">Orden: Relevancia</option>
                <option value="precio_asc">Precio: Menor a mayor</option>
                <option value="precio_desc">Precio: Mayor a menor</option>
                <option value="rating_desc">Mejor valorados</option>
              </select>

              <button
                type="button"
                aria-pressed={onlyFavorites}
                onClick={() => setOnlyFavorites((prev) => !prev)}
                className="zm-text-toggle"
              >
                <Heart size={13} fill={onlyFavorites ? 'currentColor' : 'none'} aria-hidden="true" />
                Guardados ({market.favorites.length})
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {activeTab === 'marketplace' ? (
        <React.Suspense fallback={<p className="muted">Cargando tienda oficial…</p>}>
          <MarketLivePublicStore
            userUid={userUid}
            getIdToken={getIdToken}
            demoCommerce={!getIdToken}
            pets={[
              {
                petName: activePetName,
                species: activePetSpecies,
                lifeStage: activePetBirth,
                weightKg: activePetWeightKg,
              },
            ]}
            onStatusMessage={onStatusMessage}
          />
        </React.Suspense>
      ) : null}

      {activeTab === 'mi_comercio' ? (
        <div className="space-y-4">
          {canAccessStoreWorkspace && onOpenStoreWorkspace ? (
            <section className="zml-panel zml-call-card">
              <div className="zml-section-head">
                <div>
                  <h2>Panel completo de gestión por tienda</h2>
                  <p className="zml-muted">
                    Abre tu espacio dedicado con navegación organizada por grupos: General, Catálogo, Operación, Crecimiento y Gestión comercial.
                  </p>
                </div>
                <button
                  type="button"
                  className="pp-btn"
                  onClick={() => onOpenStoreWorkspace('resumen')}
                >
                  <Store size={16} aria-hidden="true" />
                  Abrir panel de tienda
                </button>
              </div>
            </section>
          ) : null}
          <React.Suspense fallback={<p className="muted">Cargando panel de proveedor…</p>}>
            <MarketLiveProviderPanel getIdToken={getIdToken} onStatusMessage={onStatusMessage} />
          </React.Suspense>
        </div>
      ) : null}

      {/* TAB 1: SMART CATALOG */}
      {activeTab === 'catalogo' ? (
        <div className="space-y-5">
          {/* Personalized Zoovio Health + Preferences Strip */}
          {personalizedRecommendations.length > 0 ? (
            <section
              className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-4 md:p-5 space-y-3.5"
              aria-label="Recomendaciones personalizadas y compatibles con Zoovio Health"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2.5">
                <div className="space-y-0.5">
                  <p className="zm-meta-line">
                    PetBot IA · Zoovio Market
                  </p>
                  <h3 className="text-base font-bold text-[var(--text-primary)] m-0">
                    {activePetName
                      ? `Selección compatible para ${activePetName}`
                      : 'Selección personalizada de bienestar'}
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] m-0">
                    Basada en especie, tamaño, edad, preferencias
                    . No usa datos clínicos de Zoovio Health ni sustituye el criterio veterinario.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {activePetName && petSpecies ? (
                    <button
                      type="button"
                      onClick={applyActivePetFilter}
                      className="pp-btn alt min-h-[36px] text-xs whitespace-nowrap"
                    >
                      Filtrar catálogo
                    </button>
                  ) : null}
                  {onOpenShoppingAi ? (
                    <button
                      type="button"
                      onClick={onOpenShoppingAi}
                      className="pp-btn min-h-[36px] text-xs whitespace-nowrap"
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      Preguntar a PetBot IA
                    </button>
                  ) : null}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Preferencias de bienestar">
                {(Object.keys(MARKET_PREFERENCE_LABELS) as MarketPreferenceGoal[]).map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    aria-pressed={preferences.includes(goal)}
                    onClick={() => handleTogglePreference(goal)}
                    className="zm-text-toggle"
                  >
                    {MARKET_PREFERENCE_LABELS[goal]}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {personalizedRecommendations.map(({ product, matchReasons }) => (
                  <article
                    key={`rec-${product.id}`}
                    className="rounded-xl border border-[var(--border-row)] bg-[var(--bg-subtle)] p-3 flex items-center gap-3"
                  >
                    <button
                      type="button"
                      onClick={() => setDetailProductId(product.id)}
                      className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border-0 p-0 bg-[var(--bg-card)] cursor-pointer"
                      aria-label={`Ver ${product.name}`}
                    >
                      <SafeMarketImage visualKey={product.visualKey} alt={product.name} />
                    </button>
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => setDetailProductId(product.id)}
                        className="text-left text-xs font-bold text-[var(--text-primary)] hover:text-[var(--accent-text)] bg-transparent border-0 p-0 cursor-pointer line-clamp-2"
                      >
                        {product.name}
                      </button>
                      <p className="text-[0.72rem] text-[var(--text-muted)] m-0 line-clamp-1">
                        {matchReasons.join(' · ') || product.subcategory}
                      </p>
                      <div className="flex items-center justify-between gap-2 pt-0.5">
                        <strong className="text-xs font-bold text-[var(--text-primary)] zm-tabular">
                          {formatMarketCop(product.priceCop)}
                        </strong>
                        <button
                          type="button"
                          onClick={() => handleAddToCart(product)}
                          className="text-xs font-semibold text-[var(--accent-text)] hover:underline bg-transparent border-0 p-0 cursor-pointer"
                        >
                          {product.isServiceItem ? 'Agendar' : 'Agregar'}
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </section>
          ) : null}

          {catalogProducts.length === 0 ? (
            <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-10 text-center space-y-3">
              <p className="text-base font-semibold text-[var(--text-primary)] m-0">
                No hay productos que coincidan con estos filtros.
              </p>
              <p className="text-sm text-[var(--text-muted)] m-0">
                Ajusta especie, tamaño, edad o limpia tu búsqueda para explorar todo el catálogo.
              </p>
              <button type="button" onClick={resetCatalogFilters} className="pp-btn alt mt-2">
                Mostrar todo el catálogo
              </button>
            </section>
          ) : (
            <section className="zm-grid" aria-label="Catálogo inteligente de Zoovio Market">
            {catalogProducts.map((product) => {
              const vendor = vendorsById.get(product.vendorId);
              const isFav = market.favorites.includes(product.id);
              const isCompared = compareIds.includes(product.id);
              const inCartQty = market.cart.find((i) => i.productId === product.id)?.quantity || 0;
              const remainingStock = Math.max(0, product.stock - inCartQty);
              const petMatch =
                Boolean(activePetName) &&
                isProductCompatibleWithPet(product, petSpecies, petSize, petAge);
              const healthCompat = evaluateHealthCompatibility(product, effectiveHealthProfile);
              const singleTag = product.requiresPrescription
                ? 'Requiere validación'
                : product.featured
                ? 'Destacado'
                : product.isNew
                ? 'Novedad'
                : null;

              return (
                <article key={product.id} className="zm-card">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setDetailProductId(product.id)}
                      className="zm-card-media"
                      aria-label={`Ver ficha completa de ${product.name}`}
                    >
                      <SafeMarketImage visualKey={product.visualKey} alt={product.name} />
                      {singleTag ? <span className="zm-card-media-tag">{singleTag}</span> : null}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(product.id)}
                      aria-label={isFav ? `Quitar ${product.name} de guardados` : `Guardar ${product.name}`}
                      aria-pressed={isFav}
                      className="zm-card-fav"
                    >
                      <Heart
                        size={16}
                        fill={isFav ? '#c0266c' : 'none'}
                        color={isFav ? '#c0266c' : 'currentColor'}
                        aria-hidden="true"
                      />
                    </button>
                  </div>

                  <div className="zm-card-body">
                    <p className="zm-meta-line">
                      {product.brand} · {MARKET_CATEGORY_SHORT_LABELS[product.category]}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDetailProductId(product.id)}
                      className="zm-card-title"
                    >
                      {product.name}
                    </button>
                    <p className="zm-card-desc">{product.description}</p>

                    <div className="zm-rating-line">
                      <Star size={13} fill="currentColor" className="text-amber-500" aria-hidden="true" />
                      <span>{product.ratingAverage}</span>
                      <span aria-hidden="true">·</span>
                      <span>{product.unitLabel}</span>
                      {petMatch ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-[var(--accent-text)]">
                            Apto para {activePetName}
                          </span>
                        </>
                      ) : null}
                    </div>

                    {healthCompat.level === 'precaucion_alergia' ? (
                      <p className="zm-reg-note is-rx">
                        Precaución · Revisar alergia registrada
                      </p>
                    ) : product.regulatedVetProduct ? (
                      <p className={`zm-reg-note${product.requiresPrescription ? ' is-rx' : ''}`}>
                        {product.requiresPrescription
                          ? 'Uso regulado · Requiere validación veterinaria'
                          : 'Veterinario OTC · Venta libre orientativa'}
                      </p>
                    ) : vendor ? (
                      <button
                        type="button"
                        onClick={() => setSelectedVendorId(vendor.id)}
                        className="text-left text-xs font-medium text-[var(--accent-text)] hover:underline bg-transparent border-0 p-0 w-fit cursor-pointer"
                      >
                        {vendor.name} · {vendor.city}
                      </button>
                    ) : null}

                    <div className="zm-card-footer">
                      <div>
                        <span className="zm-price">
                          {formatMarketCop(product.priceCop)}
                          {product.compareAtPriceCop && product.compareAtPriceCop > product.priceCop ? (
                            <span className="zm-price-compare">
                              {formatMarketCop(product.compareAtPriceCop)}
                            </span>
                          ) : null}
                        </span>
                        <span className="zm-stock-hint">
                          {product.isServiceItem
                            ? `Agenda · ${product.durationLabel || 'según cita'}`
                            : remainingStock > 0
                            ? `${remainingStock} disponibles`
                            : 'Sin stock adicional'}
                        </span>
                      </div>
                      <div className="zm-card-actions">
                        <button
                          type="button"
                          onClick={() => handleToggleCompare(product.id)}
                          aria-pressed={isCompared}
                          aria-label={isCompared ? `Quitar ${product.name} del comparador` : `Comparar ${product.name}`}
                          className="zm-compare-btn"
                          title="Comparar"
                        >
                          <Scale size={15} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={!product.isServiceItem && remainingStock <= 0}
                          onClick={() => handleAddToCart(product)}
                          className="pp-btn min-h-[38px] px-3 py-1.5 text-xs whitespace-nowrap disabled:opacity-45"
                        >
                          {product.isServiceItem ? (
                            <>
                              <CalendarClock size={14} aria-hidden="true" />
                              Agendar
                            </>
                          ) : inCartQty > 0 ? (
                            <>
                              <Check size={14} aria-hidden="true" />
                              {inCartQty}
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
                  </div>
                </article>
              );
            })}
            </section>
          )}
        </div>
      ) : null}

      {/* TAB: REPURCHASE REMINDERS */}
      {activeTab === 'reposicion' ? (
        <MarketRepurchasePanel
          products={market.products}
          vendorsById={vendorsById}
          orders={market.orders}
          reminders={reminders}
          activePetName={activePetName}
          onAddReminder={handleAddReminder}
          onMarkRestocked={handleMarkRestocked}
          onUpdateInterval={handleUpdateReminderInterval}
          onRemoveReminder={handleRemoveReminder}
          onAddProductToCart={handleAddToCart}
        />
      ) : null}

      {/* TAB 2: SERVICES (Clinical & Wellness) */}
      {activeTab === 'servicios' ? (
        <div className="space-y-6">
          <section className="zm-grid" aria-label="Servicios de clínicas y bienestar animal">
            {serviceItems.map((srv) => {
              const vendor = vendorsById.get(srv.vendorId);
              return (
                <article key={srv.id} className="zm-card">
                  <div className="zm-card-media" onClick={() => setDetailProductId(srv.id)}>
                    <SafeMarketImage visualKey={srv.visualKey} alt={srv.name} />
                  </div>
                  <div className="zm-card-body">
                    <p className="zm-meta-line">
                      {srv.subcategory} · {srv.durationLabel || 'Según agenda'}
                    </p>
                    <button
                      type="button"
                      onClick={() => setDetailProductId(srv.id)}
                      className="zm-card-title"
                    >
                      {srv.name}
                    </button>
                    <p className="zm-card-desc">{srv.description}</p>
                    {vendor ? (
                      <p className="text-xs font-medium text-[var(--accent-text)] m-0">
                        {vendor.name} · {vendor.city}
                      </p>
                    ) : null}
                    <div className="zm-card-footer">
                      <span className="zm-price">{formatMarketCop(srv.priceCop)}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingNotice('');
                          setBookingPetName(activePetName || '');
                          setBookingItem(srv);
                        }}
                        className="pp-btn min-h-[38px] px-3.5 py-1.5 text-xs whitespace-nowrap"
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

          {market.serviceBookings.length > 0 ? (
            <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3">
              <h3 className="text-base font-bold text-[var(--text-primary)] m-0">
                Solicitudes recientes de servicios
              </h3>
              <div className="divide-y divide-[var(--border-row)]">
                {market.serviceBookings.slice(0, 6).map((bk) => (
                  <div key={bk.id} className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                    <div>
                      <strong className="text-[var(--text-primary)]">{bk.serviceName}</strong>
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        {bk.vendorName} · {bk.petName} · {bk.preferredDate} · {bk.preferredSlot}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        setMarket((prev) => ({
                          ...prev,
                          serviceBookings: prev.serviceBookings.filter((i) => i.id !== bk.id),
                        }))
                      }
                      className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] bg-transparent border-0 cursor-pointer"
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

      {/* TAB 3: ALLIED STORES & CLINICS DIRECTORY */}
      {activeTab === 'aliados' ? (
        <section className="grid grid-cols-1 md:grid-cols-2 gap-5" aria-label="Directorio de comercios aliados">
          {filteredVendors.map((vendor) => {
            const prodCount = market.products.filter((p) => p.vendorId === vendor.id && p.active).length;
            const waUrl = buildSafeWhatsAppUrl(
              vendor.phone,
              `Hola ${vendor.name}, te escribo desde Zoovio Market${activePetName ? ` por productos para ${activePetName}` : ''}.`
            );
            return (
              <article key={vendor.id} className="zm-card">
                <div className="aspect-[16/9] bg-[var(--bg-subtle)] overflow-hidden">
                  <SafeMarketImage visualKey={vendor.visualKey} alt={vendor.name} />
                </div>
                <div className="p-5 flex-1 flex flex-col gap-2.5">
                  <p className="zm-meta-line">
                    {MARKET_VENDOR_TYPE_LABELS[vendor.vendorType]} · {vendor.city} · {vendor.neighborhood}
                  </p>
                  <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">{vendor.name}</h3>
                  <p className="text-xs font-semibold text-[var(--accent-text)] m-0">{vendor.specialty}</p>
                  <p className="text-sm text-[var(--text-muted)] leading-relaxed m-0">
                    {vendor.description}
                  </p>
                  <div className="space-y-1 text-xs text-[var(--text-muted)] pt-1">
                    <div className="flex items-center gap-2">
                      <MapPin size={14} className="shrink-0" aria-hidden="true" />
                      <span>{vendor.address}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Clock size={14} className="shrink-0" aria-hidden="true" />
                      <span>{vendor.hours}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Truck size={14} className="shrink-0" aria-hidden="true" />
                      <span>{vendor.deliveryEstimate}</span>
                    </div>
                  </div>
                  <div className="mt-auto pt-3 border-t border-[var(--border-row)] flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs text-[var(--text-muted)] zm-tabular">
                      {prodCount} {prodCount === 1 ? 'publicación' : 'publicaciones'}
                    </span>
                    <div className="flex items-center gap-2">
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="pp-btn alt min-h-[38px] px-3 py-1.5 text-xs no-underline whitespace-nowrap"
                        >
                          <MessageCircle size={14} aria-hidden="true" />
                          WhatsApp
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setSelectedVendorId(vendor.id)}
                        className="pp-btn min-h-[38px] px-3.5 py-1.5 text-xs whitespace-nowrap"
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

      {/* TAB 4: VENDOR MARKETPLACE PORTAL */}
      {activeTab === 'proveedores' ? (
        <MarketVendorPortal
          vendors={market.vendors}
          products={market.products}
          orders={market.orders}
          onRegisterVendor={handleRegisterVendor}
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteCustomProduct={handleDeleteCustomProduct}
          onAdvanceOrderStatus={handleAdvanceOrderStatus}
        />
      ) : null}

      {/* Sticky Compare Dock */}
      {comparedProducts.length > 0 && activeTab === 'catalogo' ? (
        <div className="zm-compare-dock" role="region" aria-label="Productos seleccionados para comparar">
          <div className="text-xs text-[var(--text-primary)]">
            <strong>{comparedProducts.length} / {MAX_COMPARE_ITEMS} en comparador:</strong>{' '}
            <span className="text-[var(--text-muted)]">
              {comparedProducts.map((p) => p.name).join(' · ')}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="pp-btn alt min-h-[36px] text-xs"
            >
              Limpiar
            </button>
            <button
              type="button"
              onClick={() => setCompareOpen(true)}
              className="pp-btn min-h-[36px] text-xs"
            >
              <Scale size={14} aria-hidden="true" />
              Comparar ahora
            </button>
          </div>
        </div>
      ) : null}

      {/* Product Detail Modal */}
      {detailProduct ? (
        <MarketProductDetailModal
          product={detailProduct}
          vendor={vendorsById.get(detailProduct.vendorId)}
          allProducts={market.products}
          reviews={market.reviews}
          inCartQty={market.cart.find((c) => c.productId === detailProduct.id)?.quantity || 0}
          isFavorite={market.favorites.includes(detailProduct.id)}
          isCompared={compareIds.includes(detailProduct.id)}
          canCompareMore={compareIds.length < MAX_COMPARE_ITEMS}
          userDisplayName={userDisplayName}
          healthProfile={effectiveHealthProfile}
          hasReminder={reminders.some((r) => r.productId === detailProduct.id)}
          onScheduleRepurchase={handleAddReminder}
          onClose={() => setDetailProductId(null)}
          onSelectProduct={(id) => setDetailProductId(id)}
          onAddToCart={handleAddToCart}
          onBookService={(srv) => {
            setBookingNotice('');
            setBookingPetName(activePetName || '');
            setBookingItem(srv);
          }}
          onToggleFavorite={handleToggleFavorite}
          onToggleCompare={handleToggleCompare}
          onOpenVendor={(vid) => setSelectedVendorId(vid)}
          onSubmitReview={handleSubmitReview}
        />
      ) : null}

      {/* Compare Modal */}
      {compareOpen && comparedProducts.length > 0 ? (
        <MarketCompareModal
          products={comparedProducts}
          vendorsById={vendorsById}
          onClose={() => setCompareOpen(false)}
          onRemove={(id) => setCompareIds((prev) => prev.filter((item) => item !== id))}
          onAddToCart={handleAddToCart}
          onOpenDetail={(id) => setDetailProductId(id)}
        />
      ) : null}

      {/* Persistent Cart & Orders Drawer */}
      {cartOpen ? (
        <MarketCartOrdersDrawer
          initialView={cartInitialView}
          cart={market.cart}
          productsById={productsById}
          vendorsById={vendorsById}
          orders={market.orders}
          userDisplayName={userDisplayName}
          activePetName={activePetName}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateCartQty}
          onRemoveItem={handleRemoveCartItem}
          onClearCart={() => setMarket((prev) => ({ ...prev, cart: [] }))}
          onPlaceOrder={handlePlaceOrder}
        />
      ) : null}

      {/* Vendor Catalog Drawer/Modal */}
      {selectedVendor ? (
        <div
          className="fixed inset-0 z-[1410] bg-slate-950/50 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Catálogo de ${selectedVendor.name}`}
          onClick={() => setSelectedVendorId(null)}
        >
          <div
            className="pp-modal-panel w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 md:p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="zm-meta-line">
                  {MARKET_VENDOR_TYPE_LABELS[selectedVendor.vendorType]} · {selectedVendor.city} · {selectedVendor.neighborhood}
                </p>
                <h3 className="text-xl font-bold text-[var(--text-primary)] m-0 mt-0.5">
                  {selectedVendor.name}
                </h3>
                <p className="text-xs text-[var(--text-muted)] m-0 mt-1">{selectedVendor.specialty}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedVendorId(null)}
                aria-label="Cerrar detalle del comercio"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
              <span>{selectedVendor.address}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedVendor.hours}</span>
              {buildSafeTelUrl(selectedVendor.phone) ? (
                <>
                  <span aria-hidden="true">·</span>
                  <a
                    href={buildSafeTelUrl(selectedVendor.phone) || undefined}
                    className="inline-flex items-center gap-1 font-semibold text-[var(--accent-text)] no-underline"
                  >
                    <Phone size={13} aria-hidden="true" />
                    {selectedVendor.phone}
                  </a>
                </>
              ) : null}
            </div>
            <div className="divide-y divide-[var(--border-row)]">
              {market.products
                .filter((p) => p.vendorId === selectedVendor.id && p.active)
                .map((item) => (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedVendorId(null);
                          setDetailProductId(item.id);
                        }}
                        className="text-left text-sm font-bold text-[var(--text-primary)] hover:text-[var(--accent-text)] bg-transparent border-0 p-0 cursor-pointer block"
                      >
                        {item.name}
                      </button>
                      <span className="text-xs text-[var(--text-muted)] zm-tabular">
                        {item.unitLabel} · {formatMarketCop(item.priceCop)}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddToCart(item)}
                      className="pp-btn alt min-h-[38px] px-3 py-1.5 text-xs shrink-0 whitespace-nowrap"
                    >
                      {item.isServiceItem ? 'Solicitar' : 'Agregar'}
                    </button>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : null}

      {/* Service Booking Modal */}
      {bookingItem ? (
        <div
          className="fixed inset-0 z-[1430] bg-slate-950/55 backdrop-blur-sm flex items-center justify-center p-4 pp-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label={`Solicitar ${bookingItem.name}`}
          onClick={() => setBookingItem(null)}
        >
          <form
            onSubmit={handleSubmitBooking}
            className="pp-modal-panel w-full max-w-md rounded-[22px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">{bookingItem.name}</h3>
                <p className="text-xs text-[var(--text-muted)] m-0 mt-1 zm-tabular">
                  {vendorsById.get(bookingItem.vendorId)?.name} · {bookingItem.durationLabel || 'Cita'} · {formatMarketCop(bookingItem.priceCop)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBookingItem(null)}
                aria-label="Cerrar solicitud de servicio"
                className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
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
                Mascota *
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={bookingPetName}
                  onChange={(e) => setBookingPetName(e.target.value)}
                  placeholder="Nombre de tu mascota"
                  className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Fecha preferida *
                  <input
                    type="date"
                    required
                    value={bookingDate}
                    onChange={(e) => setBookingDate(e.target.value)}
                    className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
                  />
                </label>
                <label className="block text-xs font-semibold text-[var(--text-primary)]">
                  Franja horaria
                  <select
                    value={bookingSlot}
                    onChange={(e) => setBookingSlot(e.target.value)}
                    className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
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
                Notas o indicaciones (opcional)
                <textarea
                  rows={2}
                  maxLength={240}
                  value={bookingNotes}
                  onChange={(e) => setBookingNotes(e.target.value)}
                  placeholder="Ej. Alergias conocidas o preferencias de manejo."
                  className="mt-1 w-full px-3 py-2 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={() => setBookingItem(null)} className="pp-btn alt min-h-[40px]">
                Cerrar
              </button>
              <button type="submit" className="pp-btn min-h-[40px]">
                <Store size={14} aria-hidden="true" />
                Guardar solicitud
              </button>
            </div>
          </form>
        </div>
      ) : null}
    </div>
  );
};
