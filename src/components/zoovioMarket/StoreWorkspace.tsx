import React, { useEffect, useState } from 'react';
import { ChartNoAxesColumn, ChevronRight, ClipboardList, Package, ShoppingBag, Store, Truck, Wrench } from 'lucide-react';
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
  updateProviderSuborder,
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
import { MarketLivePublicStore } from './MarketLivePublicStore';
import './zoovio-market-live.css';

interface StoreWorkspaceProps {
  userUid: string;
  userLabel: string;
  getIdToken: () => Promise<string | undefined | null>;
  onSignOut: () => void;
  demo?: boolean;
}

type StoreWorkspaceTab = 'tienda' | 'catalogo' | 'servicios' | 'pedidos' | 'logistica' | 'ventas' | 'market';

const STORE_NAV_GROUPS = [
  { id: 'general', label: 'General', items: [{ id: 'tienda', label: 'Perfil de la tienda', icon: Store }] },
  { id: 'comercial', label: 'Gestión comercial', items: [{ id: 'catalogo', label: 'Catálogo de productos', icon: Package }, { id: 'servicios', label: 'Servicios', icon: Wrench }] },
  { id: 'operaciones', label: 'Operaciones', items: [{ id: 'pedidos', label: 'Pedidos', icon: ClipboardList }, { id: 'logistica', label: 'Logística y envíos', icon: Truck }] },
  { id: 'rendimiento', label: 'Rendimiento', items: [{ id: 'ventas', label: 'Ventas y métricas', icon: ChartNoAxesColumn }] },
  { id: 'market', label: 'Zoovio Market', items: [{ id: 'market', label: 'Vista pública de la tienda', icon: ShoppingBag }] },
] as const;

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

export const StoreWorkspace: React.FC<StoreWorkspaceProps> = ({ userUid, userLabel, getIdToken, onSignOut, demo = false }) => {
  const [tab, setTab] = useState<StoreWorkspaceTab>('tienda');
  const [expandedNavGroups, setExpandedNavGroups] = useState<Record<string, boolean>>({ general: true, comercial: true, operaciones: true, rendimiento: true, market: true });
  const [shippingForm, setShippingForm] = useState({
    carriers: ['servientrega', 'envia', 'coordinadora', 'interrapidisimo', 'entrega_local'] as MarketCarrierId[],
    defaultCarrier: 'servientrega' as MarketCarrierId,
    shippingCop: '8900',
    freeShippingMinCop: '150000',
    localDeliveryEnabled: true,
    localDeliveryCop: '5000',
  });
  const [trackingDraft, setTrackingDraft] = useState<Record<string, { carrier: string; trackingCode: string }>>({});
  const [analytics, setAnalytics] = useState<Record<string, unknown> | null>(null);
  const [suborders, setSuborders] = useState<MarketOrderRecord[]>([]);
  const [shipments, setShipments] = useState<MarketShipmentRecord[]>([]);
  const [salesStats, setSalesStats] = useState({ ordersCount: 0, paidCount: 0, merchandiseCop: 0, commissionCop: 0, payoutCop: 0, pendingCount: 0 });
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
        fetchProviderMarketOrders(getIdToken).catch(() => ({ suborders: [], shipments: [], stats: { ordersCount: 0, paidCount: 0, merchandiseCop: 0, commissionCop: 0, payoutCop: 0, pendingCount: 0 } })),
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
    } else {
      setProducts([]);
      setServices([]);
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

  const saveProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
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
      setEditingProductId(null);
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
    try {
      const payload = { ...serviceForm, priceCop: Number(serviceForm.priceCop) };
      if (!demo) {
        if (editingServiceId) await updateProviderService(getIdToken, editingServiceId, payload);
        else await createProviderService(getIdToken, payload);
      }
      setEditingServiceId(null);
      setNotice(serviceForm.publicationIntent === 'borrador' ? 'Servicio guardado como borrador.' : 'Servicio enviado a publicación.');
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar el servicio.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="zoovio-main zml-shell" id="main-content">
      <section className="zml-hero">
        <p className="zml-kicker">Módulo de Tienda · Socio Market</p>
        <h1 className="zml-title">{provider?.commercialName || 'Tu espacio comercial'}</h1>
        <p className="zml-muted">
          Sesión: <strong>{userLabel}</strong>. Solo ves y editas tu tienda. El catálogo público muestra únicamente lo aprobado y publicado.
        </p>
        <div className="zml-actions">
          <button type="button" className="pp-btn alt" onClick={onSignOut}>Cerrar sesión</button>
        </div>
      </section>

      <div className="zml-workspace-layout">
        <nav className="zml-workspace-nav" aria-label="Menú de gestión de la tienda">
          <p className="zml-workspace-nav-heading">Administración del negocio</p>
          {STORE_NAV_GROUPS.map((group) => {
            const expanded = expandedNavGroups[group.id] !== false;
            const panelId = `zml-nav-${group.id}`;
            return (
              <section className="zml-workspace-nav-group" key={group.id}>
                <button
                  type="button"
                  className="zml-workspace-nav-group-toggle"
                  aria-expanded={expanded}
                  aria-controls={panelId}
                  onClick={() => setExpandedNavGroups((current) => ({ ...current, [group.id]: !expanded }))}
                >
                  <span>{group.label}</span>
                  <ChevronRight size={16} aria-hidden="true" className={expanded ? 'is-expanded' : ''} />
                </button>
                {expanded ? (
                  <div className="zml-workspace-nav-items" id={panelId} role="tablist" aria-label={group.label}>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="tab"
                          aria-selected={tab === item.id}
                          className={`zml-workspace-nav-item ${tab === item.id ? 'is-active' : ''}`}
                          onClick={() => setTab(item.id as StoreWorkspaceTab)}
                        >
                          <Icon size={17} aria-hidden="true" />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : null}
              </section>
            );
          })}
        </nav>
        <div className="zml-workspace-content">
          {error ? <p className="zml-status" role="alert">{error}</p> : null}
      {notice ? <p className="zml-muted" role="status">{notice}</p> : null}

      {tab === 'tienda' ? (
        <form className="zml-panel zml-form" onSubmit={saveStore}>
          <h2>Registro y perfil de la tienda</h2>
          <p className="zml-muted">
            Estado: {provider ? MARKET_PROVIDER_STATUS_LABELS[provider.status] : 'Sin solicitud'}.
            Solo las tiendas aprobadas pueden publicar en el catálogo.
          </p>
          {provider?.reviewNotes ? <p>Notas de revisión: {provider.reviewNotes}</p> : null}
          <label>Nombre comercial<input className="zml-input" value={form.commercialName} onChange={(e) => setForm({ ...form, commercialName: e.target.value })} required /></label>
          <label>Tipo
            <select className="zml-select" value={form.vendorType} onChange={(e) => setForm({ ...form, vendorType: e.target.value as MarketLiveVendorType })}>
              {MARKET_VENDOR_TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
            </select>
          </label>
          <label>Descripción<textarea className="zml-textarea" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} required /></label>
          <label>Ciudad<input className="zml-input" value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} required /></label>
          <label>Barrio<input className="zml-input" value={form.neighborhood} onChange={(e) => setForm({ ...form, neighborhood: e.target.value })} /></label>
          <label>Especialidad<input className="zml-input" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} /></label>
          <label>NIT<input className="zml-input" value={form.nit} onChange={(e) => setForm({ ...form, nit: e.target.value })} required /></label>
          <label>Contacto<input className="zml-input" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} required /></label>
          <label>Correo<input className="zml-input" type="email" value={form.contactEmail} onChange={(e) => setForm({ ...form, contactEmail: e.target.value })} required /></label>
          <label>Teléfono<input className="zml-input" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} required /></label>
          <label>Dirección<input className="zml-input" value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} required /></label>
          <fieldset>
            <legend>Especies</legend>
            <div className="zml-chip-row">
              {MARKET_SPECIES.map((species) => (
                <label key={species}>
                  <input
                    type="checkbox"
                    checked={form.species.includes(species)}
                    onChange={() => {
                      const next = form.species.includes(species) ? form.species.filter((item) => item !== species) : [...form.species, species];
                      setForm({ ...form, species: next.length ? next : ['todos'] });
                    }}
                  />
                  {MARKET_SPECIES_LABELS[species]}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="pp-btn" type="submit" disabled={busy}>{provider && provider.status !== 'rechazado' ? 'Guardar tienda' : 'Enviar solicitud'}</button>
        </form>
      ) : null}

      {tab === 'catalogo' ? (
        <section className="zml-panel">
          <h2>Control de catálogo</h2>
          {provider?.status !== 'aprobado' ? <p>Tu tienda debe estar aprobada para administrar productos.</p> : (
            <>
              <form className="zml-form" onSubmit={saveProduct}>
                <label>Nombre<input className="zml-input" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /></label>
                <label>Descripción<textarea className="zml-textarea" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} required /></label>
                <label>Categoría
                  <select className="zml-select" value={productForm.categoryId} onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}>
                    {categories.filter((category) => !category.parentId).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
                  </select>
                </label>
                <label>Marca<input className="zml-input" value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} required /></label>
                <label>Precio COP<input className="zml-input" value={productForm.priceCop} onChange={(e) => setProductForm({ ...productForm, priceCop: e.target.value })} required /></label>
                <label>Existencias<input className="zml-input" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} required /></label>
                <label>Publicación
                  <select className="zml-select" value={productForm.publicationIntent} onChange={(e) => setProductForm({ ...productForm, publicationIntent: e.target.value as 'borrador' | 'publicar' })}>
                    <option value="borrador">Dejar en borrador</option>
                    <option value="publicar">Solicitar publicación</option>
                  </select>
                </label>
                <button className="pp-btn" type="submit" disabled={busy}>{editingProductId ? 'Guardar cambios' : 'Crear producto'}</button>
              </form>
              <table className="zml-table">
                <thead><tr><th>Producto</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>{product.name}<br /><span className="zml-muted">{product.brand}</span></td>
                      <td>{formatMarketCop(product.priceCop)}</td>
                      <td>{MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}</td>
                      <td className="zml-actions">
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
                        }}>Editar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'publicar').then(reload)}>Publicar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'pausar').then(reload)}>Pausar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderProductPublication(getIdToken, product.id, 'borrador').then(reload)}>Borrador</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      ) : null}

      {tab === 'servicios' ? (
        <section className="zml-panel">
          <h2>Servicios de la tienda</h2>
          {provider?.status !== 'aprobado' ? <p>Tu tienda debe estar aprobada para administrar servicios.</p> : (
            <>
              <form className="zml-form" onSubmit={saveService}>
                <label>Nombre<input className="zml-input" value={serviceForm.name} onChange={(e) => setServiceForm({ ...serviceForm, name: e.target.value })} required /></label>
                <label>Descripción<textarea className="zml-textarea" value={serviceForm.description} onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })} required /></label>
                <label>Precio COP<input className="zml-input" value={serviceForm.priceCop} onChange={(e) => setServiceForm({ ...serviceForm, priceCop: e.target.value })} required /></label>
                <label>Duración<input className="zml-input" value={serviceForm.durationLabel} onChange={(e) => setServiceForm({ ...serviceForm, durationLabel: e.target.value })} /></label>
                <label>Publicación
                  <select className="zml-select" value={serviceForm.publicationIntent} onChange={(e) => setServiceForm({ ...serviceForm, publicationIntent: e.target.value as 'borrador' | 'publicar' })}>
                    <option value="borrador">Dejar en borrador</option>
                    <option value="publicar">Mostrar / solicitar publicación</option>
                  </select>
                </label>
                <button className="pp-btn" type="submit" disabled={busy}>{editingServiceId ? 'Guardar servicio' : 'Crear servicio'}</button>
              </form>
              <table className="zml-table">
                <thead><tr><th>Servicio</th><th>Precio</th><th>Estado</th><th>Acciones</th></tr></thead>
                <tbody>
                  {services.map((service) => (
                    <tr key={service.id}>
                      <td>{service.name}<br /><span className="zml-muted">{service.durationLabel}</span></td>
                      <td>{formatMarketCop(service.priceCop)}</td>
                      <td>{MARKET_PUBLICATION_STATUS_LABELS[service.publicationStatus]}</td>
                      <td className="zml-actions">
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
                        }}>Editar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'publicar').then(reload)}>Publicar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'pausar').then(reload)}>Pausar</button>
                        <button type="button" className="pp-btn alt" onClick={() => void setProviderServicePublication(getIdToken, service.id, 'borrador').then(reload)}>Ocultar</button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      ) : null}

      {tab === 'pedidos' ? (
        <section className="zml-panel">
          <h2>Pedidos y envíos de tu tienda</h2>
          <p className="zml-muted">Solo ves subpedidos y envíos de tu comercio. Los pedidos de otros proveedores permanecen aislados.</p>
          {suborders.length === 0 ? <p>Aún no hay subpedidos para esta tienda.</p> : (
            <table className="zml-table">
              <thead><tr><th>Subpedido</th><th>Estado</th><th>Total</th><th>Envío</th><th>Acciones</th></tr></thead>
              <tbody>
                {suborders.map((suborder) => {
                  const shipment = shipments.find((item) => item.suborderId === suborder.id);
                  return (
                    <tr key={suborder.id}>
                      <td>{suborder.id}<br /><span className="zml-muted">{suborder.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}</span></td>
                      <td>{suborder.status}</td>
                      <td>{formatMarketCop(suborder.totalCop)}</td>
                      <td>{shipment?.status || 'pendiente'} {shipment?.carrier ? `· ${shipment.carrier}` : ''} {shipment?.trackingCode ? `· ${shipment.trackingCode}` : ''}</td>
                      <td className="zml-actions">
                        <select
                          className="zml-select"
                          aria-label={`Transportadora ${suborder.id}`}
                          value={trackingDraft[suborder.id]?.carrier || shippingForm.defaultCarrier}
                          onChange={(event) => setTrackingDraft((current) => ({ ...current, [suborder.id]: { carrier: event.target.value, trackingCode: current[suborder.id]?.trackingCode || '' } }))}
                        >
                          {MARKET_CARRIERS.map((carrier) => (
                            <option key={carrier} value={carrier}>{MARKET_CARRIER_LABELS[carrier]}</option>
                          ))}
                        </select>
                        <input
                          className="zml-input"
                          aria-label={`Guía ${suborder.id}`}
                          placeholder="Número de guía"
                          value={trackingDraft[suborder.id]?.trackingCode || ''}
                          onChange={(event) => setTrackingDraft((current) => ({ ...current, [suborder.id]: { carrier: current[suborder.id]?.carrier || shippingForm.defaultCarrier, trackingCode: event.target.value } }))}
                        />
                        {(['preparando', 'enviado', 'entregado'] as const).map((status) => (
                          <button
                            key={status}
                            type="button"
                            className="pp-btn alt"
                            onClick={async () => {
                              const draft = trackingDraft[suborder.id] || { carrier: shippingForm.defaultCarrier, trackingCode: `ZV${Date.now().toString().slice(-6)}` };
                              if (demo) {
                                setSuborders((current) => current.map((item) => (item.id === suborder.id ? { ...item, status } : item)));
                                setShipments((current) => current.map((item) => (item.suborderId === suborder.id ? { ...item, status: status === 'preparando' ? 'preparando' : status, carrier: draft.carrier, trackingCode: draft.trackingCode } : item)));
                                return;
                              }
                              try {
                                await updateProviderSuborder(getIdToken, suborder.id, { status, carrier: draft.carrier, trackingCode: draft.trackingCode });
                                await reload();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'No se pudo actualizar el subpedido.');
                              }
                            }}
                          >
                            {status}
                          </button>
                        ))}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {tab === 'logistica' ? (
        <section className="zml-panel zml-form">
          <h2>Logística de tu tienda</h2>
          <p className="zml-muted">Configura transportadoras y costos. El checkout usa estos valores en el servidor. Solo ves envíos de tu comercio.</p>
          <fieldset>
            <legend>Transportadoras</legend>
            <div className="zml-chip-row">
              {MARKET_CARRIERS.map((carrier) => (
                <label key={carrier}>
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
                  {MARKET_CARRIER_LABELS[carrier]}
                </label>
              ))}
            </div>
          </fieldset>
          <label>Transportadora predeterminada
            <select className="zml-select" value={shippingForm.defaultCarrier} onChange={(event) => setShippingForm({ ...shippingForm, defaultCarrier: event.target.value as MarketCarrierId })}>
              {shippingForm.carriers.map((carrier) => (
                <option key={carrier} value={carrier}>{MARKET_CARRIER_LABELS[carrier]}</option>
              ))}
            </select>
          </label>
          <label>Costo de envío COP<input className="zml-input" value={shippingForm.shippingCop} onChange={(event) => setShippingForm({ ...shippingForm, shippingCop: event.target.value })} /></label>
          <label>Mínimo para envío gratis COP<input className="zml-input" value={shippingForm.freeShippingMinCop} onChange={(event) => setShippingForm({ ...shippingForm, freeShippingMinCop: event.target.value })} /></label>
          <label>Costo entrega local COP<input className="zml-input" value={shippingForm.localDeliveryCop} onChange={(event) => setShippingForm({ ...shippingForm, localDeliveryCop: event.target.value })} /></label>
          <label>
            <input type="checkbox" checked={shippingForm.localDeliveryEnabled} onChange={(event) => setShippingForm({ ...shippingForm, localDeliveryEnabled: event.target.checked })} />
            Habilitar entrega local
          </label>
          <button
            type="button"
            className="pp-btn"
            onClick={async () => {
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
        </section>
      ) : null}

      {tab === 'ventas' ? (
        <section className="zml-panel">
          <h2>Estadísticas básicas de ventas</h2>
          <p>Subpedidos: {salesStats.ordersCount}</p>
          <p>Pagados: {salesStats.paidCount}</p>
          <p>Pendientes de pago: {salesStats.pendingCount}</p>
          <p>Ventas netas: {formatMarketCop(salesStats.merchandiseCop)}</p>
          <p>Comisión Zoovio: {formatMarketCop(salesStats.commissionCop)}</p>
          <p>Liquidación estimada (neto + envío − comisión): {formatMarketCop(salesStats.payoutCop)}</p>
          <h3>Inteligencia comercial de tu tienda</h3>
          <p className="zml-muted">Métricas aisladas: no incluyen ventas ni compradores de otros proveedores.</p>
          <p>Ticket promedio: {formatMarketCop(Number(analytics?.averageTicketCop || 0))}</p>
          <p>Compradores con recompra: {String(analytics?.repurchaseBuyers || 0)}</p>
          <ul>
            {(Array.isArray(analytics?.topProducts) ? analytics?.topProducts as Array<Record<string, unknown>> : []).map((item) => (
              <li key={String(item.productId)}>{String(item.name)} · {String(item.quantity)} und · {formatMarketCop(Number(item.revenueCop || 0))}</li>
            ))}
          </ul>
          <p>Alertas de bajo stock: {(Array.isArray(analytics?.lowStock) ? analytics.lowStock.length : 0)}</p>
        </section>
      ) : null}

      {tab === 'market' ? <MarketLivePublicStore userUid={userUid} getIdToken={demo ? undefined : getIdToken} demoCommerce={demo} /> : null}
        </div>
      </div>
    </main>
  );
};
