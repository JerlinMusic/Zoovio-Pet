import React, { useEffect, useState } from 'react';
import { formatMarketCop } from '../../market/catalog.ts';
import {
  applyAsMarketProvider,
  createProviderProduct,
  createProviderService,
  fetchMarketCategories,
  fetchMyMarketProvider,
  fetchProviderProducts,
  fetchProviderServices,
  setProviderProductPublication,
  setProviderServicePublication,
  updateMyMarketProvider,
  updateProviderProduct,
  updateProviderService,
} from '../../market/marketApi.ts';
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
  const [tab, setTab] = useState<'tienda' | 'catalogo' | 'servicios' | 'market'>('tienda');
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
      const [nextProducts, nextServices] = await Promise.all([
        fetchProviderProducts(getIdToken),
        fetchProviderServices(getIdToken),
      ]);
      setProducts(nextProducts);
      setServices(nextServices);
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
    <main className="zoovio-main" id="main-content">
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

      <div className="zml-chip-row" role="tablist" aria-label="Secciones del módulo de tienda">
        {([
          ['tienda', 'Mi tienda'],
          ['catalogo', 'Catálogo'],
          ['servicios', 'Servicios'],
          ['market', 'Market'],
        ] as const).map(([id, label]) => (
          <button key={id} type="button" role="tab" aria-selected={tab === id} className={`zml-chip ${tab === id ? 'is-active' : ''}`} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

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

      {tab === 'market' ? <MarketLivePublicStore userUid={userUid} /> : null}
    </main>
  );
};
