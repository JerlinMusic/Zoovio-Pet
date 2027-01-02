import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  Boxes,
  CheckCircle2,
  Clock3,
  Package,
  Plus,
  Scissors,
  ShoppingBag,
  Store,
  Truck,
  X,
} from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import {
  applyAsMarketProvider,
  createProviderProduct,
  createProviderService,
  fetchMarketCategories,
  fetchMyMarketProvider,
  fetchProviderProducts,
  fetchProviderMarketOrders,
  fetchProviderAnalytics,
  fetchProviderServices,
  fetchProviderShippingConfig,
  saveProviderShippingConfig,
  setProviderProductPublication,
  setProviderServicePublication,
  updateMyMarketProvider,
  updateProviderProduct,
  updateProviderService,
} from '../../market/marketApi.ts';
import type { MarketOrderRecord, MarketShipmentRecord } from '../../market/types.ts';
import {
  MARKET_PROVIDER_STATUS_LABELS,
  MARKET_PUBLICATION_STATUS_LABELS,
  MARKET_SPECIES,
  MARKET_SPECIES_LABELS,
  MARKET_VENDOR_TYPES,
  type MarketCategoryRecord,
  type MarketLiveSpecies,
  type MarketLiveVendorType,
  type MarketProductRecord,
  type MarketProviderRecord,
  type MarketServiceRecord,
  MARKET_CARRIER_LABELS,
  MARKET_CARRIERS,
  type MarketCarrierId,
} from '../../market/types.ts';
import {
  ZOOVIO_STORE_MARKET_SECTION,
  ZOOVIO_STORE_NAV_GROUPS,
  type ZoovioStoreSectionId,
} from '../../lib/workspaceNavigation';
import { ZOOVIO_MODULES, type ZoovioModuleDefinition, type ZoovioModuleId } from '../../modules/registry';
import type { PortalMode } from '../../types/zoovioPet';
import { InstitutionalHeader } from '../shell/InstitutionalHeader';
import { InvoicesPanel } from '../invoices/InvoicesPanel';
import { LostPetNetworkSection } from '../zoovioPet/LostPetNetworkSection';
import { ModuleDrawer } from '../shell/ModuleDrawer';
import { useModuleDrawerOpen } from '../../hooks/useModuleDrawerOpen';
import { UniversalSearchModal, type ZoovioSearchResult } from '../shell/UniversalSearchModal';
import { MarketLivePublicStore } from './MarketLivePublicStore';
import { StoreInventoryPanel } from './StoreInventoryPanel';
import { StoreOrdersHistoryPanel } from './StoreOrdersHistoryPanel';
import { PetBotWidget } from '../PetBotWidget';
import type {
  PetBotContextPayload,
  PetBotStoreNavigationTarget,
  PetBotStoreProductDraft,
} from '../../lib/petbot';
import './zoovio-market-live.css';

export interface StoreWorkspaceProps {
  userUid: string;
  userLabel: string;
  userSecondaryLabel?: string;
  getIdToken: () => Promise<string | undefined | null>;
  onSignOut: () => void;
  demo?: boolean;
  theme?: 'light' | 'dark';
  onToggleTheme?: () => void;
  authorizedModules?: ZoovioModuleDefinition[];
  canSwitchPortals?: boolean;
  canAccessOwnerWorkspace?: boolean;
  canAccessVetWorkspace?: boolean;
  onSwitchPortal?: (mode: PortalMode) => void;
  onSelectModule?: (moduleId: ZoovioModuleId) => void;
  onOpenHelpCenter?: () => void;
  onOpenFeedbackModal?: () => void;
}

const emptyStore = {
  commercialName: '',
  vendorType: 'comercio_aliado' as MarketLiveVendorType,
  description: '',
  city: '',
  neighborhood: '',
  specialty: '',
  nit: '',
  contactName: '',
  contactEmail: '',
  contactPhone: '',
  address: '',
  categories: ['alimentacion'] as string[],
  species: ['perro'] as MarketLiveSpecies[],
};

const STORE_ONLY_MODULES: ZoovioModuleDefinition[] = ZOOVIO_MODULES.filter(
  (m) => m.id === 'zoovio_tiendas'
);

// Menú principal de la tienda (7 opciones). Market no es opción de menú:
// se abre con el botón «Ver mi tienda en Market» de Resumen.
const STORE_NAV_ITEMS = ZOOVIO_STORE_NAV_GROUPS.flatMap((group) => group.items);
const ALL_STORE_ITEMS = [...STORE_NAV_ITEMS, ZOOVIO_STORE_MARKET_SECTION];

function readInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  try {
    return window.localStorage.getItem('petpass-theme') === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export const StoreWorkspace: React.FC<StoreWorkspaceProps> = ({
  userUid,
  userLabel,
  userSecondaryLabel = '',
  getIdToken,
  onSignOut,
  demo = false,
  theme: controlledTheme,
  onToggleTheme: controlledToggleTheme,
  authorizedModules,
  canSwitchPortals = false,
  canAccessOwnerWorkspace = false,
  canAccessVetWorkspace = false,
  onSwitchPortal,
  onSelectModule,
  onOpenHelpCenter,
  onOpenFeedbackModal,
}) => {
  const [section, setSection] = useState<ZoovioStoreSectionId>('resumen');
  const { mobileOpen: drawerOpen, setMobileOpen: setDrawerOpen, docked: drawerDocked, expanded: drawerExpanded, compact: drawerCompact, toggleDrawer } = useModuleDrawerOpen();
  const [searchOpen, setSearchOpen] = useState(false);
  const [localTheme, setLocalTheme] = useState<'light' | 'dark'>(readInitialTheme);
  const activeTheme = controlledTheme ?? localTheme;

  const handleToggleTheme = () => {
    if (controlledToggleTheme) {
      controlledToggleTheme();
      return;
    }
    setLocalTheme((prev) => {
      const next = prev === 'dark' ? 'light' : 'dark';
      document.documentElement.classList.toggle('dark', next === 'dark');
      try {
        window.localStorage.setItem('petpass-theme', next);
      } catch {
        // Optional preference
      }
      return next;
    });
  };

  const [shippingForm, setShippingForm] = useState({
    carriers: ['servientrega', 'envia', 'coordinadora', 'interrapidisimo', 'entrega_local'] as MarketCarrierId[],
    defaultCarrier: 'servientrega' as MarketCarrierId,
    shippingCop: '8900',
    freeShippingMinCop: '150000',
    localDeliveryEnabled: true,
    localDeliveryCop: '5000',
  });
  const [analytics, setAnalytics] = useState<Record<string, unknown> | null>(null);
  const [suborders, setSuborders] = useState<MarketOrderRecord[]>([]);
  const [shipments, setShipments] = useState<MarketShipmentRecord[]>([]);
  const [lastSyncedIso, setLastSyncedIso] = useState('');
  const [salesStats, setSalesStats] = useState({
    ordersCount: 0,
    paidCount: 0,
    merchandiseCop: 0,
    commissionCop: 0,
    payoutCop: 0,
    pendingCount: 0,
  });
  const [provider, setProvider] = useState<MarketProviderRecord | null>(null);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [services, setServices] = useState<MarketServiceRecord[]>([]);
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [form, setForm] = useState(emptyStore);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    categoryId: 'alimentacion',
    subcategory: '',
    brand: '',
    priceCop: '10000',
    stock: '1',
    species: ['perro'] as MarketLiveSpecies[],
    publicationIntent: 'borrador' as 'borrador' | 'publicar',
  });
  const [serviceForm, setServiceForm] = useState({
    name: '',
    description: '',
    categoryId: 'servicios',
    priceCop: '25000',
    durationLabel: '45 min',
    species: ['perro'] as MarketLiveSpecies[],
    publicationIntent: 'borrador' as 'borrador' | 'publicar',
  });

  const reload = async () => {
    if (demo) {
      setProvider({
        id: 'demo-store',
        ownerUid: 'demo-store',
        commercialName: 'NutriPatas Demo',
        vendorType: 'comercio_aliado',
        description: 'Tienda de demostración para administrar catálogo y servicios.',
        city: 'Bogotá',
        neighborhood: 'Chapinero',
        specialty: 'Nutrición y bienestar',
        categories: ['alimentacion', 'servicios'],
        species: ['perro', 'gato'],
        status: 'aprobado',
        nit: '900123456',
        contactName: 'Ana Demo',
        contactEmail: 'tienda@demo.zoovio.test',
        contactPhone: '3001234567',
        address: 'Calle 10 # 20-30',
        reviewedByUid: 'admin-demo',
        reviewNotes: 'Aprobada para demostración',
        createdAtIso: '2026-01-01T00:00:00.000Z',
        updatedAtIso: '2026-01-01T00:00:00.000Z',
      });
      setForm({
        commercialName: 'NutriPatas Demo',
        vendorType: 'comercio_aliado',
        description: 'Tienda de demostración para administrar catálogo y servicios.',
        city: 'Bogotá',
        neighborhood: 'Chapinero',
        specialty: 'Nutrición y bienestar',
        nit: '900123456',
        contactName: 'Ana Demo',
        contactEmail: 'tienda@demo.zoovio.test',
        contactPhone: '3001234567',
        address: 'Calle 10 # 20-30',
        categories: ['alimentacion', 'servicios'],
        species: ['perro', 'gato'],
      });
      setCategories([
        { id: 'alimentacion', name: 'Alimentación', slug: 'alimentacion', parentId: '', sortOrder: 10, active: true, createdAtIso: '', updatedAtIso: '' },
        { id: 'servicios', name: 'Servicios', slug: 'servicios', parentId: '', sortOrder: 50, active: true, createdAtIso: '', updatedAtIso: '' },
      ]);
      setProducts([
        {
          id: 'demo-prd-1',
          providerId: 'demo-store',
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos.',
          photoUrls: [],
          categoryId: 'alimentacion',
          subcategory: 'Alimento seco',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 12,
          species: ['perro'],
          publicationStatus: 'publicado',
          featured: true,
          reviewedByUid: 'admin-demo',
          reviewNotes: '',
          createdAtIso: '',
          updatedAtIso: '',
        },
        {
          id: 'demo-prd-2',
          providerId: 'demo-store',
          name: 'Snack dental',
          description: 'Premio de limpieza dental para perros medianos.',
          photoUrls: [],
          categoryId: 'alimentacion',
          subcategory: '',
          brand: 'NutriPatas',
          priceCop: 22000,
          stock: 8,
          species: ['perro'],
          publicationStatus: 'borrador',
          featured: false,
          reviewedByUid: '',
          reviewNotes: '',
          createdAtIso: '',
          updatedAtIso: '',
        },
      ]);
      setSuborders([
        {
          id: 'demo-sub-1',
          kind: 'suborder',
          buyerUid: 'owner-demo',
          providerId: 'demo-store',
          parentOrderId: 'demo-ord-1',
          idempotencyKey: '',
          status: 'pagado',
          items: [{ productId: 'demo-prd-1', providerId: 'demo-store', name: 'Croquetas adultas', brand: 'NutriPatas', quantity: 1, unitPriceCop: 89000, lineTotalCop: 89000 }],
          suborderIds: [],
          couponCode: '',
          merchandiseSubtotalCop: 89000,
          discountCop: 0,
          shippingCop: 8900,
          totalCop: 97900,
          commissionBps: 1000,
          commissionCop: 8900,
          providerPayoutCop: 89000,
          paymentId: 'demo-pay-1',
          paymentStatus: 'aprobado',
          shippingAddress: 'Calle 10 # 20-30',
          shippingCity: 'Bogotá',
          shippingPhone: '3001234567',
          expiresAtIso: '',
          createdAtIso: '2026-12-20T00:00:00.000Z',
          updatedAtIso: '2026-12-20T00:00:00.000Z',
        },
      ]);
      setShipments([
        {
          id: 'demo-shp-1',
          orderId: 'demo-ord-1',
          suborderId: 'demo-sub-1',
          buyerUid: 'owner-demo',
          providerId: 'demo-store',
          status: 'pendiente',
          carrier: '',
          trackingCode: '',
          shippingAddress: 'Calle 10 # 20-30',
          shippingCity: 'Bogotá',
          createdAtIso: '2026-12-20T00:00:00.000Z',
          updatedAtIso: '2026-12-20T00:00:00.000Z',
        },
      ]);
      setSalesStats({ ordersCount: 1, paidCount: 1, merchandiseCop: 89000, commissionCop: 8900, payoutCop: 89000, pendingCount: 0 });
      setAnalytics({
        topProducts: [{ productId: 'demo-prd-1', name: 'Croquetas adultas', quantity: 1, revenueCop: 89000 }],
        lowStock: [],
        paidSuborders: 1,
        averageTicketCop: 97900,
        repurchaseBuyers: 0,
      });
      setServices([
        {
          id: 'demo-svc-1',
          providerId: 'demo-store',
          name: 'Baño hipoalergénico',
          description: 'Baño suave para perros y gatos.',
          categoryId: 'servicios',
          priceCop: 45000,
          durationLabel: '45 min',
          species: ['perro', 'gato'],
          publicationStatus: 'pendiente_revision',
          reviewedByUid: '',
          reviewNotes: '',
          createdAtIso: '',
          updatedAtIso: '',
        },
      ]);
      return;
    }
    const [nextProvider, nextCategories] = await Promise.all([
      fetchMyMarketProvider(getIdToken),
      fetchMarketCategories().catch(() => []),
    ]);
    setProvider(nextProvider);
    setCategories(nextCategories);
    if (nextProvider) {
      setForm({
        commercialName: nextProvider.commercialName,
        vendorType: nextProvider.vendorType,
        description: nextProvider.description,
        city: nextProvider.city,
        neighborhood: nextProvider.neighborhood,
        specialty: nextProvider.specialty,
        nit: nextProvider.nit,
        contactName: nextProvider.contactName,
        contactEmail: nextProvider.contactEmail,
        contactPhone: nextProvider.contactPhone,
        address: nextProvider.address,
        categories: nextProvider.categories,
        species: nextProvider.species,
      });
    }
    if (nextProvider?.status === 'aprobado') {
      const [nextProducts, nextServices, nextOrders] = await Promise.all([
        fetchProviderProducts(getIdToken),
        fetchProviderServices(getIdToken),
        fetchProviderMarketOrders(getIdToken).catch(() => ({
          suborders: [],
          shipments: [],
          stats: { ordersCount: 0, paidCount: 0, merchandiseCop: 0, commissionCop: 0, payoutCop: 0, pendingCount: 0 },
        })),
      ]);
      setProducts(nextProducts);
      setServices(nextServices);
      setSuborders(nextOrders.suborders);
      setShipments(nextOrders.shipments);
      setSalesStats(nextOrders.stats);
      const [shipping, nextAnalytics] = await Promise.all([
        fetchProviderShippingConfig(getIdToken).catch(() => null),
        fetchProviderAnalytics(getIdToken).catch(() => null),
      ]);
      if (shipping) {
        setShippingForm({
          carriers: (Array.isArray(shipping.carriers) ? shipping.carriers : shippingForm.carriers) as MarketCarrierId[],
          defaultCarrier: (shipping.defaultCarrier as MarketCarrierId) || 'servientrega',
          shippingCop: String(shipping.shippingCop ?? 8900),
          freeShippingMinCop: String(shipping.freeShippingMinCop ?? 150000),
          localDeliveryEnabled: shipping.localDeliveryEnabled !== false,
          localDeliveryCop: String(shipping.localDeliveryCop ?? 5000),
        });
      }
      if (nextAnalytics) setAnalytics(nextAnalytics);
      setLastSyncedIso(new Date().toISOString());
    } else {
      setProducts([]);
      setServices([]);
      setLastSyncedIso(new Date().toISOString());
    }
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar el módulo de tienda.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const saveStore = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      if (!demo) {
        if (provider && provider.status !== 'rechazado') await updateMyMarketProvider(getIdToken, form);
        else await applyAsMarketProvider(getIdToken, form);
      }
      setNotice('Datos de la tienda guardados.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la tienda.');
    } finally {
      setBusy(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProductForm({
      name: '',
      description: '',
      categoryId: 'alimentacion',
      subcategory: '',
      brand: '',
      priceCop: '10000',
      stock: '1',
      species: ['perro'],
      publicationIntent: 'borrador',
    });
  };

  const resetServiceForm = () => {
    setEditingServiceId(null);
    setServiceForm({
      name: '',
      description: '',
      categoryId: 'servicios',
      priceCop: '25000',
      durationLabel: '45 min',
      species: ['perro'],
      publicationIntent: 'borrador',
    });
  };

  const saveProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = {
        ...productForm,
        priceCop: Number(productForm.priceCop),
        stock: Number(productForm.stock),
      };
      if (!demo) {
        if (editingProductId) await updateProviderProduct(getIdToken, editingProductId, payload);
        else await createProviderProduct(getIdToken, payload);
      }
      resetProductForm();
      setNotice(productForm.publicationIntent === 'borrador' ? 'Producto guardado como borrador.' : 'Producto enviado a publicación.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el producto.');
    } finally {
      setBusy(false);
    }
  };

  const saveService = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setNotice('');
    try {
      const payload = { ...serviceForm, priceCop: Number(serviceForm.priceCop) };
      if (!demo) {
        if (editingServiceId) await updateProviderService(getIdToken, editingServiceId, payload);
        else await createProviderService(getIdToken, payload);
      }
      resetServiceForm();
      setNotice(serviceForm.publicationIntent === 'borrador' ? 'Servicio guardado como borrador.' : 'Servicio enviado a publicación.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio.');
    } finally {
      setBusy(false);
    }
  };

  const selectSection = (next: ZoovioStoreSectionId) => {
    setSection(next);
    setError('');
    setNotice('');
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const publishedProductsCount = useMemo(
    () => products.filter((p) => p.publicationStatus === 'publicado').length,
    [products]
  );
  const lowStockCount = useMemo(
    () => (Array.isArray(analytics?.lowStock) ? analytics.lowStock.length : products.filter((p) => p.stock <= 3).length),
    [analytics, products]
  );
  const pendingShipmentsCount = useMemo(
    () => suborders.filter((s) => s.status !== 'entregado' && s.status !== 'cancelado').length,
    [suborders]
  );
  const activeSectionMeta = ALL_STORE_ITEMS.find((item) => item.id === section) || ALL_STORE_ITEMS[0];
  const isApproved = provider?.status === 'aprobado';
  const drawerModules = authorizedModules && authorizedModules.length > 0 ? authorizedModules : STORE_ONLY_MODULES;

  const storePetBotContext = useMemo<PetBotContextPayload>(() => {
    const outOfStockCount = products.filter((p) => p.stock <= 0).length;
    const lowStockExactCount = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    const pendingApprovalCount = products.filter((p) => p.publicationStatus === 'pendiente_revision').length;
    const pendingOrdersCount = suborders.filter(
      (s) => s.status === 'pendiente_pago' || s.status === 'pagado' || s.status === 'en_preparacion'
    ).length;
    const unshippedOrdersCount = suborders.filter((s) => {
      const shipment = shipments.find((item) => item.suborderId === s.id);
      return (s.status === 'pagado' || s.status === 'en_preparacion') && (!shipment || !shipment.trackingCode);
    }).length;
    return {
      portalMode: 'store',
      historyAuthorized: true,
      userDisplayName: provider?.commercialName || userLabel,
      storeContext: {
        providerId: provider?.id,
        commercialName: provider?.commercialName || userLabel,
        city: provider?.city,
        vendorType: provider?.vendorType,
        status: provider?.status,
        categories: provider?.categories || [],
        productsCount: products.length,
        servicesCount: services.length,
        lowStockCount: lowStockExactCount,
        outOfStockCount,
        pendingApprovalCount,
        ordersCount: suborders.length,
        pendingOrdersCount,
        unshippedOrdersCount,
        salesStats: {
          paidCount: salesStats.paidCount,
          merchandiseCop: salesStats.merchandiseCop,
          commissionCop: salesStats.commissionCop,
          payoutCop: salesStats.payoutCop,
          averageTicketCop: Number(analytics?.averageTicketCop || 0),
          repurchaseBuyers: Number(analytics?.repurchaseBuyers || 0),
        },
        products: products.slice(0, 24).map((p) => ({
          id: p.id,
          name: p.name,
          categoryId: p.categoryId,
          priceCop: p.priceCop,
          stock: p.stock,
          publicationStatus: p.publicationStatus,
          description: p.description,
        })),
        services: services.slice(0, 12).map((s) => ({
          id: s.id,
          name: s.name,
          priceCop: s.priceCop,
          durationLabel: s.durationLabel,
          publicationStatus: s.publicationStatus,
        })),
        orders: suborders.slice(0, 20).map((o) => {
          const shipment = shipments.find((s) => s.suborderId === o.id);
          return {
            id: o.id,
            status: o.status,
            totalCop: o.totalCop,
            shippingCity: o.shippingCity,
            itemSummary: o.items.map((item) => `${item.quantity}x ${item.name}`).join(', '),
            carrier: shipment?.carrier,
            trackingCode: shipment?.trackingCode,
          };
        }),
      },
    };
  }, [provider, userLabel, products, services, suborders, shipments, salesStats, analytics]);

  const handlePetBotCreateDraft = async (draft: PetBotStoreProductDraft) => {
    if (demo) {
      const nowIso = new Date().toISOString();
      const newProduct: MarketProductRecord = {
        id: `demo-prd-${Date.now()}`,
        providerId: provider?.id || 'demo-store',
        name: draft.name,
        description: draft.description,
        photoUrls: [],
        categoryId: draft.categoryId,
        subcategory: '',
        brand: draft.brand || '',
        priceCop: draft.priceCop,
        stock: draft.stock,
        species: draft.species,
        publicationStatus: draft.publicationIntent === 'borrador' ? 'borrador' : 'pendiente_revision',
        featured: false,
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      setProducts((prev) => [newProduct, ...prev]);
      setNotice(`Borrador "${draft.name}" creado.`);
      return;
    }
    await createProviderProduct(getIdToken, {
      name: draft.name,
      description: draft.description,
      categoryId: draft.categoryId,
      subcategory: '',
      brand: draft.brand || '',
      priceCop: draft.priceCop,
      stock: draft.stock,
      species: draft.species,
      publicationIntent: draft.publicationIntent,
    });
    setNotice(
      draft.publicationIntent === 'borrador'
        ? `Borrador "${draft.name}" creado en tu catálogo.`
        : `Producto "${draft.name}" enviado a aprobación.`
    );
    await reload();
  };

  const handlePetBotUpdateProduct = async (
    productId: string,
    patch: { priceCop?: number; stock?: number; description?: string }
  ) => {
    if (demo) {
      setProducts((prev) =>
        prev.map((p) =>
          p.id === productId
            ? {
                ...p,
                ...(patch.priceCop !== undefined ? { priceCop: patch.priceCop } : {}),
                ...(patch.stock !== undefined ? { stock: patch.stock } : {}),
                ...(patch.description !== undefined ? { description: patch.description } : {}),
                updatedAtIso: new Date().toISOString(),
              }
            : p
        )
      );
      setNotice('Producto actualizado desde PetBot IA.');
      return;
    }
    await updateProviderProduct(getIdToken, productId, patch);
    setNotice('Producto actualizado desde PetBot IA.');
    await reload();
  };

  const handlePetBotSetProductStatus = async (
    productId: string,
    action: 'borrador' | 'publicar' | 'pausar'
  ) => {
    if (demo) {
      const nextStatus =
        action === 'borrador' ? 'borrador' : action === 'pausar' ? 'pausado' : 'pendiente_revision';
      setProducts((prev) =>
        prev.map((p) => (p.id === productId ? { ...p, publicationStatus: nextStatus } : p))
      );
      setNotice(`Estado del producto actualizado a "${action}".`);
      return;
    }
    await setProviderProductPublication(getIdToken, productId, action);
    setNotice(`Estado del producto actualizado a "${action}".`);
    await reload();
  };

  const handlePetBotCreateService = async (draft: {
    name: string;
    priceCop: number;
    durationLabel: string;
    description: string;
    publicationIntent: 'borrador' | 'publicar';
  }) => {
    if (demo) {
      const nowIso = new Date().toISOString();
      const newService: MarketServiceRecord = {
        id: `demo-srv-${Date.now()}`,
        providerId: provider?.id || 'demo-store',
        name: draft.name,
        description: draft.description,
        categoryId: categories[0]?.id || 'bienestar',
        priceCop: draft.priceCop,
        durationLabel: draft.durationLabel,
        species: ['perro'],
        publicationStatus: draft.publicationIntent === 'borrador' ? 'borrador' : 'pendiente_revision',
        reviewedByUid: '',
        reviewNotes: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      setServices((prev) => [newService, ...prev]);
      setNotice(`Servicio "${draft.name}" creado desde PetBot IA.`);
      return;
    }
    await createProviderService(getIdToken, {
      name: draft.name,
      description: draft.description,
      categoryId: categories[0]?.id || 'bienestar',
      priceCop: draft.priceCop,
      durationLabel: draft.durationLabel,
      species: ['perro'],
      coverageCity: provider?.city || 'Bogotá',
      publicationIntent: draft.publicationIntent,
    });
    setNotice(`Servicio "${draft.name}" creado desde PetBot IA.`);
    await reload();
  };

  const handlePetBotUpdateStoreProfile = async (patch: {
    commercialName?: string;
    city?: string;
    phone?: string;
    description?: string;
  }) => {
    if (demo) {
      setProvider((prev) =>
        prev
          ? {
              ...prev,
              ...(patch.commercialName ? { commercialName: patch.commercialName } : {}),
              ...(patch.city ? { city: patch.city } : {}),
              ...(patch.phone ? { phone: patch.phone } : {}),
              ...(patch.description ? { description: patch.description } : {}),
            }
          : prev
      );
      setNotice('Perfil de tienda actualizado desde PetBot IA.');
      return;
    }
    await updateMyMarketProvider(getIdToken, patch);
    setNotice('Perfil de tienda actualizado desde PetBot IA.');
    await reload();
  };

  const handleDemoStoreLocalReply = (query: string): string | null => {
    if (!demo) return null;
    const q = query.toLowerCase();
    const outOfStock = products.filter((p) => p.stock <= 0);
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5);
    const pendingApproval = products.filter((p) => p.publicationStatus === 'pendiente_revision');
    const pendingOrders = suborders.filter(
      (s) => s.status === 'pendiente_pago' || s.status === 'pagado' || s.status === 'en_preparacion'
    );
    const unshipped = suborders.filter((s) => {
      const sh = shipments.find((item) => item.suborderId === s.id);
      return (s.status === 'pagado' || s.status === 'en_preparacion') && (!sh || !sh.trackingCode);
    });

    if (/agotad|stock|inventario|disponib/.test(q)) {
      const lines = [
        '**Información registrada**',
        `- Productos totales: ${products.length}`,
        `- Agotados (0 und): ${outOfStock.length ? outOfStock.map((p) => p.name).join(', ') : 'Ninguno'}`,
        `- Stock bajo (1–5 und): ${lowStock.length ? lowStock.map((p) => `${p.name} (${p.stock} und)`).join(', ') : 'Ninguno'}`,
        `- Pendientes de aprobación: ${pendingApproval.length}`,
        '',
        '**Recomendaciones**',
        '- Reponer los productos con stock ≤ 5 y revisar descripciones en el catálogo.',
        '',
        '**Conclusiones / Próximos pasos**',
        '- Abre **Ir a catálogo** o pulsa **Crear borrador** para actualizar tu inventario.',
      ];
      return lines.join('\n');
    }
    if (/pedido|despach|env[ií]o|pendiente/.test(q)) {
      const lines = [
        '**Información registrada**',
        `- Subpedidos totales: ${suborders.length}`,
        `- Pendientes: ${pendingOrders.length}`,
        `- Sin despachar / sin guía: ${unshipped.length}`,
        ...(pendingOrders.slice(0, 5).map((o) => `- ${o.id}: ${o.status} · ${formatMarketCop(o.totalCop)} (${o.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')})`)),
        '',
        '**Recomendaciones**',
        '- Priorizar preparación y carga de guía en los pedidos pagados sin despacho.',
        '',
        '**Conclusiones / Próximos pasos**',
        '- Usa **Ir a pedidos** o **Ir a envíos** para gestionar el despacho.',
      ];
      return lines.join('\n');
    }
    if (/venta|resumen|reporte|indicador|ticket|comisi/.test(q)) {
      const lines = [
        '**Información registrada**',
        `- Subpedidos pagados: ${salesStats.paidCount} de ${suborders.length}`,
        `- Ventas netas: ${formatMarketCop(salesStats.merchandiseCop)}`,
        `- Comisión Zoovio: ${formatMarketCop(salesStats.commissionCop)}`,
        `- Liquidación estimada: ${formatMarketCop(salesStats.payoutCop)}`,
        `- Alertas de stock bajo: ${lowStock.length}`,
        '',
        '**Recomendaciones**',
        '- Mantener stock saludable en los productos de mayor rotación y completar fichas pendientes.',
        '',
        '**Conclusiones / Próximos pasos**',
        '- Consulta el detalle en **Ver ventas**.',
      ];
      return lines.join('\n');
    }
    if (/descripci|mejor|copy|borrador|crear/.test(q)) {
      const sample = products[0];
      return [
        '**Información registrada**',
        sample ? `- Producto de referencia: **${sample.name}** (${formatMarketCop(sample.priceCop)} · ${sample.stock} und).` : '- Aún no hay productos registrados.',
        '',
        '**Recomendaciones**',
        '- Estructura recomendada: beneficio principal + especie/etapa recomendada + presentación/tamaño + modo de uso.',
        sample ? `- Ejemplo sugerido para **${sample.name}**: "${sample.name}: fórmula seleccionada para el bienestar diario de tu mascota. Presentación lista para entrega rápida en ${provider?.city || 'tu ciudad'}."` : '- Crea tu primer borrador desde el botón **Crear borrador**.',
        '',
        '**Conclusiones / Próximos pasos**',
        '- Pulsa **Crear borrador** para añadir un nuevo producto ahora o abre **Ir a catálogo** para editar los existentes.',
      ].join('\n');
    }
    return [
      '**Información registrada**',
      `- Tienda: **${provider?.commercialName || 'Demo'}** (${products.length} productos, ${pendingOrders.length} pedidos pendientes, ${outOfStock.length} agotados).`,
      '',
      '**Recomendaciones**',
      '- Puedo ayudarte con pedidos pendientes, productos agotados, resúmenes de ventas, descripciones comerciales o respuestas a clientes.',
      '',
      '**Conclusiones / Próximos pasos**',
      '- Usa los botones rápidos debajo o **Crear borrador** para ejecutar tu gestión.',
    ].join('\n');
  };

  const storeSearchResults = useMemo<ZoovioSearchResult[]>(() => {
    if (!searchOpen) return [];
    const results: ZoovioSearchResult[] = ALL_STORE_ITEMS.map((item) => ({
      id: `store-section:${item.id}`,
      group: 'Secciones',
      title: item.label,
      detail: item.description,
      keywords: [item.shortLabel, item.description],
      action: () => selectSection(item.id),
    }));

    if (onOpenHelpCenter) {
      results.push({
        id: 'store-section:ayuda',
        group: 'Secciones',
        title: 'Centro de ayuda',
        detail: 'Guías rápidas, preguntas frecuentes y soporte comercial.',
        keywords: ['ayuda', 'soporte', 'guia', 'preguntas'],
        action: () => onOpenHelpCenter(),
      });
    }

    for (const product of products) {
      results.push({
        id: `store-product:${product.id}`,
        group: 'Productos',
        title: product.name,
        detail: `${product.brand} · ${formatMarketCop(product.priceCop)} · ${product.stock} und · ${MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}`,
        keywords: [product.brand, product.categoryId, product.subcategory, product.publicationStatus, product.stock <= 3 ? 'stock bajo agotarse' : 'disponible'].filter(Boolean),
        action: () => {
          setEditingProductId(product.id);
          setProductForm({
            name: product.name,
            description: product.description,
            categoryId: product.categoryId,
            subcategory: product.subcategory,
            brand: product.brand,
            priceCop: String(product.priceCop),
            stock: String(product.stock),
            species: product.species,
            publicationIntent: product.publicationStatus === 'borrador' ? 'borrador' : 'publicar',
          });
          selectSection('catalogo');
        },
      });
    }

    for (const service of services) {
      results.push({
        id: `store-service:${service.id}`,
        group: 'Servicios',
        title: service.name,
        detail: `${formatMarketCop(service.priceCop)} · ${service.durationLabel} · ${MARKET_PUBLICATION_STATUS_LABELS[service.publicationStatus]}`,
        keywords: [service.durationLabel, service.publicationStatus, 'servicio', 'baño', 'peluqueria'].filter(Boolean),
        action: () => {
          setEditingServiceId(service.id);
          setServiceForm({
            name: service.name,
            description: service.description,
            categoryId: service.categoryId,
            priceCop: String(service.priceCop),
            durationLabel: service.durationLabel,
            species: service.species,
            publicationIntent: service.publicationStatus === 'borrador' ? 'borrador' : 'publicar',
          });
          selectSection('servicios');
        },
      });
    }

    for (const suborder of suborders) {
      const shipment = shipments.find((item) => item.suborderId === suborder.id);
      const itemSummary = suborder.items.map((item) => `${item.quantity} × ${item.name}`).join(', ');
      results.push({
        id: `store-order:${suborder.id}`,
        group: 'Pedidos y envíos',
        title: `Subpedido ${suborder.id}`,
        detail: [suborder.status, formatMarketCop(suborder.totalCop), shipment?.trackingCode || '', itemSummary].filter(Boolean).join(' · '),
        keywords: [suborder.status, suborder.shippingCity, shipment?.carrier || '', shipment?.trackingCode || '', itemSummary].filter(Boolean),
        action: () => selectSection('pedidos'),
      });
    }

    return results;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchOpen, products, services, suborders, shipments, onOpenHelpCenter]);

  const handleModuleSelect = (moduleId: ZoovioModuleId) => {
    if (moduleId === 'zoovio_tiendas') {
      selectSection('resumen');
      return;
    }
    onSelectModule?.(moduleId);
  };

  const storeStatusBadge = () => {
    if (!provider) {
      return (
        <span className="zml-store-state is-warn">
          <Clock3 size={14} aria-hidden="true" />
          Sin solicitud enviada
        </span>
      );
    }
    if (provider.status === 'aprobado') {
      return (
        <span className="zml-store-state is-ok">
          <CheckCircle2 size={14} aria-hidden="true" />
          {MARKET_PROVIDER_STATUS_LABELS[provider.status]}
        </span>
      );
    }
    if (provider.status === 'rechazado') {
      return (
        <span className="zml-store-state is-danger">
          <AlertTriangle size={14} aria-hidden="true" />
          {MARKET_PROVIDER_STATUS_LABELS[provider.status]}
        </span>
      );
    }
    return (
      <span className="zml-store-state is-warn">
        <Clock3 size={14} aria-hidden="true" />
        {MARKET_PROVIDER_STATUS_LABELS[provider.status]}
      </span>
    );
  };

  return (
    <>
      <a href="#main-content" className="skip-link">
        Saltar al contenido principal
      </a>

      <InstitutionalHeader
        authorizedModules={drawerModules}
        activeModuleId="zoovio_tiendas"
        onSelectModule={handleModuleSelect}
        onToggleDrawer={toggleDrawer}
        drawerOpen={drawerDocked ? !drawerCompact : drawerExpanded}
        onOpenContextualSearch={() => setSearchOpen(true)}
        contextualSearchLabel="Buscar en tu tienda"
        isOnline={true}
        syncOutboxCount={0}
        showAlerts={false}
        unreadAlertsCount={0}
        activeConditionAlertsCount={0}
        onOpenAlerts={() => undefined}
        canSwitchPortals={canSwitchPortals}
        canAccessOwnerWorkspace={canAccessOwnerWorkspace}
        canAccessVetWorkspace={canAccessVetWorkspace}
        canAccessStoreWorkspace={true}
        portalMode="store"
        onSwitchPortal={(nextMode) => {
          if (nextMode === 'store') return;
          onSwitchPortal?.(nextMode);
        }}
        theme={activeTheme}
        onToggleTheme={handleToggleTheme}
        userDisplayName={provider?.commercialName || userLabel}
        userSecondaryLabel={userSecondaryLabel || provider?.contactEmail || ''}
        userRoleLabel={demo ? 'Tienda Demo · Zoovio Market' : 'Tienda · Zoovio Market'}
        isAdminUser={false}
        onOpenHelpCenter={onOpenHelpCenter}
        onOpenFeedbackModal={onOpenFeedbackModal}
        onSignOut={onSignOut}
      />

      <UniversalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        results={storeSearchResults}
        scopeKey="store"
        ariaLabel="Buscar en Zoovio Market · Tienda"
        placeholder="Busca productos, servicios, pedidos, guías o secciones"
      />

      <ModuleDrawer
        open={drawerOpen}
        compactPreference={drawerCompact}
        onClose={() => setDrawerOpen(false)}
        authorizedModules={drawerModules}
        activeModuleId="zoovio_tiendas"
        portalMode="store"
        ownerTab="inicio"
        expedienteViewMode="records"
        activeZoovioStoreSection={section}
        onSelectZoovioStoreSection={selectSection}
        unreadChatCount={0}
        onNavigateOwnerView={() => undefined}
        onSelectModule={handleModuleSelect}
        onOpenHelpCenter={onOpenHelpCenter}
        onOpenFeedbackModal={onOpenFeedbackModal}
        userDisplayName={provider?.commercialName || userLabel}
        userRoleLabel={demo ? 'Tienda Demo · Zoovio Market' : 'Tienda · Zoovio Market'}
      />

      <main className="zoovio-main zoovio-workspace-main zml-shell" id="main-content" tabIndex={-1}>
        {/* Mobile/tablet horizontal quick switcher (hidden on desktop where docked ModuleDrawer is shown) */}
        <nav className="zml-mobile-nav" aria-label="Secciones de tu tienda">
          {STORE_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
              className={`zml-mobile-nav-btn${section === item.id ? ' is-active' : ''}`}
              onClick={() => selectSection(item.id)}
            >
              {item.shortLabel}
            </button>
          ))}
        </nav>

        {/* Focused section header with clear hierarchy */}
        <header className="zml-store-header">
          <div className="zml-store-header-copy">
            <div className="zml-store-header-meta">
              <span className="zml-kicker">Zoovio Market · {activeSectionMeta.shortLabel}</span>
              {storeStatusBadge()}
            </div>
            <h1 className="zml-title">{section === 'resumen' ? (provider?.commercialName || 'Tu espacio comercial') : activeSectionMeta.label}</h1>
            <p className="zml-muted">{activeSectionMeta.description}</p>
          </div>
          {section === 'resumen' && isApproved ? (
            <div className="zml-actions">
              <button type="button" className="pp-btn" onClick={() => selectSection('catalogo')}>
                <Plus size={16} aria-hidden="true" />
                Nuevo producto
              </button>
              <button type="button" className="pp-btn alt" onClick={() => selectSection('market')}>
                <ShoppingBag size={16} aria-hidden="true" />
                Ver mi tienda en Market
              </button>
            </div>
          ) : null}
        </header>

        {error ? (
          <div className="zml-feedback is-error" role="alert">
            <AlertTriangle size={16} aria-hidden="true" />
            <span>{error}</span>
          </div>
        ) : null}
        {notice ? (
          <div className="zml-feedback is-ok" role="status">
            <CheckCircle2 size={16} aria-hidden="true" />
            <span>{notice}</span>
          </div>
        ) : null}

        {section === 'resumen' ? (
          <div className="zml-section-stack">
            {!isApproved ? (
              <section className="zml-panel zml-call-card">
                <div className="zml-section-head">
                  <div>
                    <h2>Completa el registro de tu tienda</h2>
                    <p className="zml-muted">
                      {provider
                        ? 'Tu solicitud está en revisión. Mientras tanto puedes actualizar tus datos comerciales.'
                        : 'Envía los datos de tu comercio para habilitar catálogo, servicios, pedidos y envíos en Zoovio Market.'}
                    </p>
                  </div>
                  <button type="button" className="pp-btn" onClick={() => selectSection('tienda')}>
                    Ir a mi tienda
                    <ArrowRight size={16} aria-hidden="true" />
                  </button>
                </div>
                {provider?.reviewNotes ? (
                  <p className="zml-muted">Notas de revisión: {provider.reviewNotes}</p>
                ) : null}
              </section>
            ) : null}

            <section className="zml-store-kpi-grid" aria-label="Indicadores principales de la tienda">
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Productos publicados</span>
                <strong className="zml-kpi-value">{publishedProductsCount}</strong>
                <span className="zml-kpi-sub">{products.length} en catálogo total</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Servicios activos</span>
                <strong className="zml-kpi-value">{services.filter((s) => s.publicationStatus === 'publicado').length}</strong>
                <span className="zml-kpi-sub">{services.length} registrados</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Pedidos por gestionar</span>
                <strong className="zml-kpi-value">{pendingShipmentsCount}</strong>
                <span className="zml-kpi-sub">{salesStats.ordersCount} subpedidos históricos</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Liquidación estimada</span>
                <strong className="zml-kpi-value">{formatMarketCop(salesStats.payoutCop)}</strong>
                <span className="zml-kpi-sub">Ventas netas: {formatMarketCop(salesStats.merchandiseCop)}</span>
              </article>
            </section>

            {lowStockCount > 0 ? (
              <div className="zml-feedback is-warn" role="status">
                <AlertTriangle size={16} aria-hidden="true" />
                <span>
                  Tienes <strong>{lowStockCount}</strong> {lowStockCount === 1 ? 'producto' : 'productos'} con existencias bajas.
                </span>
                <button type="button" className="zml-inline-link" onClick={() => selectSection('inventario')}>
                  Controlar inventario
                </button>
              </div>
            ) : null}

            <section className="zml-panel">
              <div className="zml-section-head">
                <div>
                  <h2>Accesos rápidos</h2>
                  <p className="zml-muted">Gestiona tu operación diaria en un solo clic.</p>
                </div>
              </div>
              <div className="zml-store-quick-grid">
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('tienda')}>
                  <span className="zml-quick-icon" aria-hidden="true"><Store size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Perfil y datos</strong>
                    <small>{provider?.city || 'Configura ciudad y contacto'}</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('catalogo')}>
                  <span className="zml-quick-icon" aria-hidden="true"><Package size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Productos</strong>
                    <small>Publica o edita fichas del catálogo</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('inventario')}>
                  <span className="zml-quick-icon" aria-hidden="true"><Boxes size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Inventario y stock</strong>
                    <small>{lowStockCount > 0 ? `${lowStockCount} alertas de reposición` : 'Existencias en tiempo real'}</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('servicios')}>
                  <span className="zml-quick-icon" aria-hidden="true"><Scissors size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Servicios</strong>
                    <small>Baño, peluquería y bienestar</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('pedidos')}>
                  <span className="zml-quick-icon" aria-hidden="true"><ShoppingBag size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Pedidos e historial</strong>
                    <small>{pendingShipmentsCount} pendientes de entrega</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('logistica')}>
                  <span className="zml-quick-icon" aria-hidden="true"><Truck size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Logística y tarifas</strong>
                    <small>Envíos, transportadoras y entrega local</small>
                  </span>
                </button>
                <button type="button" className="zml-quick-tile" onClick={() => selectSection('ventas')}>
                  <span className="zml-quick-icon" aria-hidden="true"><BarChart3 size={18} /></span>
                  <span className="zml-quick-copy">
                    <strong>Ventas y analítica</strong>
                    <small>Ticket promedio y recompra</small>
                  </span>
                </button>
              </div>
            </section>
          </div>
        ) : null}

        {section === 'tienda' ? (
          <form className="zml-panel zml-form" onSubmit={saveStore}>
            <div className="zml-section-head">
              <div>
                <h2>Identidad comercial y contacto</h2>
                <p className="zml-muted">
                  Estado actual: <strong>{provider ? MARKET_PROVIDER_STATUS_LABELS[provider.status] : 'Sin solicitud'}</strong>. Solo las tiendas aprobadas aparecen en el catálogo público.
                </p>
              </div>
            </div>
            {provider?.reviewNotes ? (
              <div className="zml-feedback is-info">
                <span>Notas de revisión: {provider.reviewNotes}</span>
              </div>
            ) : null}
            <div className="zml-form-grid">
              <label>Nombre comercial<input className="zml-input" value={form.commercialName} onChange={(e) => setForm({ ...form, commercialName: e.target.value })} required /></label>
              <label>Tipo de comercio
                <select className="zml-select" value={form.vendorType} onChange={(e) => setForm({ ...form, vendorType: e.target.value as MarketLiveVendorType })}>
                  {MARKET_VENDOR_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
                </select>
              </label>
              <label className="zml-field-full">Descripción<textarea className="zml-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></label>
              <label>Ciudad<input className="zml-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required /></label>
              <label>Barrio<input className="zml-input" value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} /></label>
              <label>Especialidad<input className="zml-input" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} /></label>
              <label>NIT<input className="zml-input" value={form.nit} onChange={(e) => setForm({ ...form, nit: e.target.value })} required /></label>
              <label>Persona de contacto<input className="zml-input" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} required /></label>
              <label>Correo electrónico<input className="zml-input" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} required /></label>
              <label>Teléfono<input className="zml-input" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} required /></label>
              <label>Dirección<input className="zml-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required /></label>
            </div>
            <fieldset className="zml-fieldset">
              <legend>Especies atendidas</legend>
              <div className="zml-check-grid">
                {MARKET_SPECIES.map((species) => (
                  <label key={species} className="zml-check-item">
                    <input
                      type="checkbox"
                      checked={form.species.includes(species)}
                      onChange={() => {
                        const next = form.species.includes(species) ? form.species.filter((item) => item !== species) : [...form.species, species];
                        setForm({ ...form, species: next.length ? next : ['todos'] });
                      }}
                    />
                    <span>{MARKET_SPECIES_LABELS[species]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="zml-actions">
              <button className="pp-btn" type="submit" disabled={busy}>
                {provider && provider.status !== 'rechazado' ? 'Guardar tienda' : 'Enviar solicitud'}
              </button>
            </div>
          </form>
        ) : null}

        {section === 'catalogo' ? (
          <div className="zml-section-stack">
            {!isApproved ? (
              <section className="zml-panel zml-empty">
                <p>Tu tienda debe estar aprobada para administrar productos.</p>
                <button type="button" className="pp-btn alt" onClick={() => selectSection('tienda')}>Revisar perfil de tienda</button>
              </section>
            ) : (
              <>
                <form className="zml-panel zml-form" onSubmit={saveProduct}>
                  <div className="zml-section-head">
                    <div>
                      <h2>{editingProductId ? 'Editar producto' : 'Nuevo producto'}</h2>
                      <p className="zml-muted">Define precio, categoría, existencias y visibilidad.</p>
                    </div>
                    {editingProductId ? (
                      <button type="button" className="pp-btn alt" onClick={resetProductForm}>
                        <X size={15} aria-hidden="true" />
                        Cancelar edición
                      </button>
                    ) : null}
                  </div>
                  <div className="zml-form-grid">
                    <label>Nombre<input className="zml-input" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /></label>
                    <label>Marca<input className="zml-input" value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} required /></label>
                    <label className="zml-field-full">Descripción<textarea className="zml-textarea" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} required /></label>
                    <label>Categoría
                      <select className="zml-select" value={productForm.categoryId} onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}>
                        {categories.filter((category) => !category.parentId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                      </select>
                    </label>
                    <label>Precio COP<input className="zml-input" inputMode="numeric" value={productForm.priceCop} onChange={(e) => setProductForm({ ...productForm, priceCop: e.target.value })} required /></label>
                    <label>Existencias<input className="zml-input" inputMode="numeric" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} required /></label>
                    <label>Publicación
                      <select className="zml-select" value={productForm.publicationIntent} onChange={(e) => setProductForm({ ...productForm, publicationIntent: e.target.value as 'borrador' | 'publicar' })}>
                        <option value="borrador">Dejar en borrador</option>
                        <option value="publicar">Solicitar publicación</option>
                      </select>
                    </label>
                  </div>
                  <div className="zml-actions">
                    <button className="pp-btn" type="submit" disabled={busy}>
                      {editingProductId ? 'Guardar cambios' : 'Crear producto'}
                    </button>
                  </div>
                </form>

                <section className="zml-panel">
                  <div className="zml-section-head">
                    <div>
                      <h2>Inventario actual ({products.length})</h2>
                      <p className="zml-muted">Controla disponibilidad y publicación de cada referencia.</p>
                    </div>
                  </div>
                  {products.length === 0 ? (
                    <p className="zml-muted zml-empty">Aún no has creado productos. Usa el formulario superior para añadir el primero.</p>
                  ) : (
                    <div className="zml-table-wrap">
                      <table className="zml-table">
                        <thead><tr><th>Producto</th><th>Precio</th><th>Stock</th><th>Estado</th><th>Acciones</th></tr></thead>
                        <tbody>
                          {products.map((product) => (
                            <tr key={product.id}>
                              <td><strong>{product.name}</strong><br /><span className="zml-muted">{product.brand}</span></td>
                              <td className="zml-num">{formatMarketCop(product.priceCop)}</td>
                              <td className={`zml-num ${product.stock <= 3 ? 'zml-stock is-out' : 'zml-stock is-ok'}`}>{product.stock} und</td>
                              <td><span className={`zml-status-pill is-${product.publicationStatus}`}>{MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}</span></td>
                              <td>
                                <div className="zml-actions">
                                  <button type="button" className="pp-btn alt" onClick={() => {
                                    setEditingProductId(product.id);
                                    setProductForm({
                                      name: product.name,
                                      description: product.description,
                                      categoryId: product.categoryId,
                                      subcategory: product.subcategory,
                                      brand: product.brand,
                                      priceCop: String(product.priceCop),
                                      stock: String(product.stock),
                                      species: product.species,
                                      publicationIntent: product.publicationStatus === 'borrador' ? 'borrador' : 'publicar',
                                    });
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}>Editar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'publicar').then(reload)}>Publicar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'pausar').then(reload)}>Pausar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'borrador').then(reload)}>Borrador</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        ) : null}

        {section === 'inventario' ? (
          !isApproved ? (
            <section className="zml-panel zml-empty">
              <p>Tu tienda debe estar aprobada para controlar el inventario en tiempo real.</p>
              <button type="button" className="pp-btn alt" onClick={() => selectSection('tienda')}>
                Revisar perfil de tienda
              </button>
            </section>
          ) : (
            <StoreInventoryPanel
              providerId={provider?.id || userUid}
              products={products}
              categories={categories}
              getIdToken={getIdToken}
              onProductUpdated={(updated) => {
                setProducts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
                setLastSyncedIso(new Date().toISOString());
              }}
              onRefresh={reload}
              onGoToCatalog={() => selectSection('catalogo')}
              onEditProduct={(product) => {
                setEditingProductId(product.id);
                setProductForm({
                  name: product.name,
                  description: product.description,
                  categoryId: product.categoryId,
                  subcategory: product.subcategory,
                  brand: product.brand,
                  priceCop: String(product.priceCop),
                  stock: String(product.stock),
                  species: product.species,
                  publicationIntent: product.publicationStatus === 'borrador' ? 'borrador' : 'publicar',
                });
                selectSection('catalogo');
              }}
              lastSyncedIso={lastSyncedIso}
            />
          )
        ) : null}

        {section === 'servicios' ? (
          <div className="zml-section-stack">
            {!isApproved ? (
              <section className="zml-panel zml-empty">
                <p>Tu tienda debe estar aprobada para administrar servicios.</p>
                <button type="button" className="pp-btn alt" onClick={() => selectSection('tienda')}>Revisar perfil de tienda</button>
              </section>
            ) : (
              <>
                <form className="zml-panel zml-form" onSubmit={saveService}>
                  <div className="zml-section-head">
                    <div>
                      <h2>{editingServiceId ? 'Editar servicio' : 'Nuevo servicio'}</h2>
                      <p className="zml-muted">Ofrece baño, peluquería, guardería u otros servicios no veterinarios.</p>
                    </div>
                    {editingServiceId ? (
                      <button type="button" className="pp-btn alt" onClick={resetServiceForm}>
                        <X size={15} aria-hidden="true" />
                        Cancelar edición
                      </button>
                    ) : null}
                  </div>
                  <div className="zml-form-grid">
                    <label>Nombre<input className="zml-input" value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} required /></label>
                    <label>Duración<input className="zml-input" value={serviceForm.durationLabel} onChange={(e) => setServiceForm({ ...serviceForm, durationLabel: e.target.value })} /></label>
                    <label className="zml-field-full">Descripción<textarea className="zml-textarea" value={serviceForm.description} onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })} required /></label>
                    <label>Precio COP<input className="zml-input" inputMode="numeric" value={serviceForm.priceCop} onChange={(e) => setServiceForm({ ...serviceForm, priceCop: e.target.value })} required /></label>
                    <label>Publicación
                      <select className="zml-select" value={serviceForm.publicationIntent} onChange={(e) => setServiceForm({ ...serviceForm, publicationIntent: e.target.value as 'borrador' | 'publicar' })}>
                        <option value="borrador">Dejar en borrador</option>
                        <option value="publicar">Mostrar / solicitar publicación</option>
                      </select>
                    </label>
                  </div>
                  <div className="zml-actions">
                    <button className="pp-btn" type="submit" disabled={busy}>
                      {editingServiceId ? 'Guardar servicio' : 'Crear servicio'}
                    </button>
                  </div>
                </form>

                <section className="zml-panel">
                  <div className="zml-section-head">
                    <div>
                      <h2>Servicios registrados ({services.length})</h2>
                      <p className="zml-muted">Administra visibilidad y tarifas.</p>
                    </div>
                  </div>
                  {services.length === 0 ? (
                    <p className="zml-muted zml-empty">Aún no has creado servicios.</p>
                  ) : (
                    <div className="zml-table-wrap">
                      <table className="zml-table">
                        <thead><tr><th>Servicio</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead>
                        <tbody>
                          {services.map((service) => (
                            <tr key={service.id}>
                              <td><strong>{service.name}</strong><br /><span className="zml-muted">{service.durationLabel}</span></td>
                              <td className="zml-num">{formatMarketCop(service.priceCop)}</td>
                              <td><span className={`zml-status-pill is-${service.publicationStatus}`}>{MARKET_PUBLICATION_STATUS_LABELS[service.publicationStatus]}</span></td>
                              <td>
                                <div className="zml-actions">
                                  <button type="button" className="pp-btn alt" onClick={() => {
                                    setEditingServiceId(service.id);
                                    setServiceForm({
                                      name: service.name,
                                      description: service.description,
                                      categoryId: service.categoryId,
                                      priceCop: String(service.priceCop),
                                      durationLabel: service.durationLabel,
                                      species: service.species,
                                      publicationIntent: service.publicationStatus === 'borrador' ? 'borrador' : 'publicar',
                                    });
                                    window.scrollTo({ top: 0, behavior: 'smooth' });
                                  }}>Editar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'publicar').then(reload)}>Publicar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'pausar').then(reload)}>Pausar</button>
                                  <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'borrador').then(reload)}>Ocultar</button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </>
            )}
          </div>
        ) : null}

        {section === 'pedidos' ? (
          <StoreOrdersHistoryPanel
            suborders={suborders}
            shipments={shipments}
            salesStats={salesStats}
            defaultCarrier={shippingForm.defaultCarrier}
            getIdToken={getIdToken}
            onRefresh={reload}
            onOpenInvoices={() => selectSection('facturas')}
            lastSyncedIso={lastSyncedIso}
          />
        ) : null}

        {section === 'logistica' ? (
          <section className="zml-panel zml-form">
            <div className="zml-section-head">
              <div>
                <h2>Logística y tarifas de envío</h2>
                <p className="zml-muted">Configura transportadoras y costos. El checkout recalcula estos valores en el servidor.</p>
              </div>
            </div>
            <fieldset className="zml-fieldset">
              <legend>Transportadoras habilitadas</legend>
              <div className="zml-check-grid">
                {MARKET_CARRIERS.map((carrier) => (
                  <label key={carrier} className="zml-check-item">
                    <input
                      type="checkbox"
                      checked={shippingForm.carriers.includes(carrier)}
                      onChange={() => {
                        const next = shippingForm.carriers.includes(carrier)
                          ? shippingForm.carriers.filter((item) => item !== carrier)
                          : [...shippingForm.carriers, carrier];
                        setShippingForm({ ...shippingForm, carriers: next.length ? next : ['servientrega'] });
                      }}
                    />
                    <span>{MARKET_CARRIER_LABELS[carrier]}</span>
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="zml-form-grid">
              <label>Transportadora predeterminada
                <select className="zml-select" value={shippingForm.defaultCarrier} onChange={(event) => setShippingForm({ ...shippingForm, defaultCarrier: event.target.value as MarketCarrierId })}>
                  {shippingForm.carriers.map((carrier) => (
                    <option key={carrier} value={carrier}>{MARKET_CARRIER_LABELS[carrier]}</option>
                  ))}
                </select>
              </label>
              <label>Costo de envío COP<input className="zml-input" inputMode="numeric" value={shippingForm.shippingCop} onChange={(event) => setShippingForm({ ...shippingForm, shippingCop: event.target.value })} /></label>
              <label>Mínimo para envío gratis COP<input className="zml-input" inputMode="numeric" value={shippingForm.freeShippingMinCop} onChange={(event) => setShippingForm({ ...shippingForm, freeShippingMinCop: event.target.value })} /></label>
              <label>Costo entrega local COP<input className="zml-input" inputMode="numeric" value={shippingForm.localDeliveryCop} onChange={(event) => setShippingForm({ ...shippingForm, localDeliveryCop: event.target.value })} /></label>
            </div>
            <label className="zml-check-item">
              <input type="checkbox" checked={shippingForm.localDeliveryEnabled} onChange={(event) => setShippingForm({ ...shippingForm, localDeliveryEnabled: event.target.checked })} />
              <span>Habilitar entrega local</span>
            </label>
            <div className="zml-actions">
              <button
                type="button"
                className="pp-btn"
                onClick={async () => {
                  setError('');
                  setNotice('');
                  if (demo) {
                    setNotice('Logística demo guardada. En producción el servidor recalcula el envío.');
                    return;
                  }
                  try {
                    await saveProviderShippingConfig(getIdToken, {
                      ...shippingForm,
                      shippingCop: Number(shippingForm.shippingCop),
                      freeShippingMinCop: Number(shippingForm.freeShippingMinCop),
                      localDeliveryCop: Number(shippingForm.localDeliveryCop),
                    });
                    setNotice('Configuración de envíos actualizada.');
                    await reload();
                  } catch (err) {
                    setError(err instanceof Error ? err.message : 'No se pudo guardar la logística.');
                  }
                }}
              >
                Guardar logística
              </button>
            </div>
          </section>
        ) : null}

        {section === 'ventas' ? (
          <div className="zml-section-stack">
            <section className="zml-store-kpi-grid" aria-label="Resumen financiero de ventas">
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Subpedidos totales</span>
                <strong className="zml-kpi-value">{salesStats.ordersCount}</strong>
                <span className="zml-kpi-sub">Pagados: {salesStats.paidCount} · Pendientes: {salesStats.pendingCount}</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Ventas netas</span>
                <strong className="zml-kpi-value">{formatMarketCop(salesStats.merchandiseCop)}</strong>
                <span className="zml-kpi-sub">Comisión Zoovio: {formatMarketCop(salesStats.commissionCop)}</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Liquidación estimada</span>
                <strong className="zml-kpi-value">{formatMarketCop(salesStats.payoutCop)}</strong>
                <span className="zml-kpi-sub">Neto + envío − comisión</span>
              </article>
              <article className="zml-store-kpi-card">
                <span className="zml-kpi-label">Ticket promedio</span>
                <strong className="zml-kpi-value">{formatMarketCop(Number(analytics?.averageTicketCop || 0))}</strong>
                <span className="zml-kpi-sub">Recompra: {String(analytics?.repurchaseBuyers || 0)} compradores</span>
              </article>
            </section>

            <section className="zml-panel">
              <div className="zml-section-head">
                <div>
                  <h2>Productos destacados</h2>
                  <p className="zml-muted">Métricas aisladas: no incluyen ventas ni compradores de otros proveedores.</p>
                </div>
              </div>
              {Array.isArray(analytics?.topProducts) && analytics.topProducts.length > 0 ? (
                <div className="zml-table-wrap">
                  <table className="zml-table">
                    <thead><tr><th>Producto</th><th>Unidades</th><th>Ingresos</th></tr></thead>
                    <tbody>
                      {(analytics.topProducts as Array<Record<string, unknown>>).map((item) => (
                        <tr key={String(item.productId)}>
                          <td><strong>{String(item.name)}</strong></td>
                          <td className="zml-num">{String(item.quantity)} und</td>
                          <td className="zml-num">{formatMarketCop(Number(item.revenueCop || 0))}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="zml-muted zml-empty">Aún no hay ventas registradas para mostrar el ranking de productos.</p>
              )}
              <p className="zml-muted">
                Alertas de bajo stock: <strong className="zml-num">{lowStockCount}</strong>
              </p>
            </section>
          </div>
        ) : null}

        {section === 'facturas' ? (
          isApproved ? (
            <InvoicesPanel variant="store" getIdToken={demo ? undefined : getIdToken} suborders={suborders} />
          ) : (
            <section className="zml-card"><p className="zml-muted">Tu tienda debe estar aprobada para emitir facturas.</p></section>
          )
        ) : null}

        {section === 'market' ? (
          <MarketLivePublicStore userUid={userUid} getIdToken={demo ? undefined : getIdToken} demoCommerce={demo} />
        ) : null}

        {section === 'red_extraviadas' ? (
          <LostPetNetworkSection
            role="store"
            userUid={userUid}
            userName={provider?.commercialName || userLabel}
            demo={demo}
          />
        ) : null}
      </main>

      <PetBotWidget
        key={`store-${userUid}-${provider?.id || 'pending'}`}
        portalMode="store"
        petPassContext={storePetBotContext}
        ownerPets={[]}
        activePetId=""
        userDisplayName={provider?.commercialName || userLabel}
        getAuthToken={async () => (demo ? null : (await getIdToken()) || null)}
        onSaveOcrRecord={async () => undefined}
        onSaveReminder={async () => undefined}
        onNavigateOwnerTab={() => undefined}
        onNavigateStoreSection={(target: PetBotStoreNavigationTarget) =>
          selectSection(target === 'verificacion' ? 'tienda' : target)
        }
        onCreateStoreProductDraft={handlePetBotCreateDraft}
        onUpdateStoreProduct={handlePetBotUpdateProduct}
        onSetStoreProductStatus={handlePetBotSetProductStatus}
        onCreateStoreService={handlePetBotCreateService}
        onUpdateStoreProfile={handlePetBotUpdateStoreProfile}
        storeCategories={categories.length > 0 ? categories.map((c) => ({ id: c.id, name: c.name })) : undefined}
        demoStoreLocalReply={handleDemoStoreLocalReply}
        canSaveClinicalOcr={false}
      />
    </>
  );
};
