import React, { useEffect, useState } from 'react';
import { formatMarketCop } from '../../market/catalog.ts';
import {
  applyAsMarketProvider,
  createProviderProduct,
  fetchMarketCategories,
  fetchMyMarketProvider,
  fetchProviderMarketOrders,
  fetchProviderProducts,
  updateMyMarketProvider,
  updateProviderStock,
  updateProviderSuborder,
  uploadProviderProductPhoto,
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
  type MarketOrderRecord,
  type MarketProviderRecord,
  type MarketShipmentRecord,
} from '../../market/types.ts';
import './zoovio-market-live.css';

interface MarketLiveProviderPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
  onStatusMessage?: (msg: string) => void;
}

const emptyApplication = {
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

export const MarketLiveProviderPanel: React.FC<MarketLiveProviderPanelProps> = ({ getIdToken, onStatusMessage }) => {
  const [provider, setProvider] = useState<MarketProviderRecord | null>(null);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [suborders, setSuborders] = useState<MarketOrderRecord[]>([]);
  const [shipments, setShipments] = useState<MarketShipmentRecord[]>([]);
  const [salesStats, setSalesStats] = useState({ ordersCount: 0, paidCount: 0, merchandiseCop: 0, commissionCop: 0, payoutCop: 0, pendingCount: 0 });
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [form, setForm] = useState(emptyApplication);
  const [section, setSection] = useState<'perfil' | 'productos' | 'inventario' | 'pedidos' | 'ventas'>('perfil');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [productForm, setProductForm] = useState({
    name: '',
    description: '',
    categoryId: 'alimentacion',
    subcategory: '',
    brand: '',
    priceCop: '10000',
    stock: '1',
    species: ['perro'] as MarketLiveSpecies[],
  });

  const reload = async () => {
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
      setProducts(await fetchProviderProducts(getIdToken));
      const orders = await fetchProviderMarketOrders(getIdToken).catch(() => null);
      if (orders) {
        setSuborders(orders.suborders);
        setShipments(orders.shipments);
        setSalesStats(orders.stats);
      }
    } else {
      setProducts([]);
      setSuborders([]);
    }
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar el panel.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const submitApplication = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      if (provider && provider.status !== 'rechazado') {
        await updateMyMarketProvider(getIdToken, form);
        onStatusMessage?.('Perfil comercial actualizado.');
      } else {
        await applyAsMarketProvider(getIdToken, form);
        onStatusMessage?.('Solicitud enviada. Un administrador revisará el comercio.');
      }
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la solicitud.');
    } finally {
      setBusy(false);
    }
  };

  const submitProduct = async (event: React.FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await createProviderProduct(getIdToken, {
        ...productForm,
        priceCop: Number(productForm.priceCop),
        stock: Number(productForm.stock),
      });
      onStatusMessage?.('Producto enviado a moderación.');
      setProductForm({ ...productForm, name: '', description: '', brand: '' });
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo crear el producto.');
    } finally {
      setBusy(false);
    }
  };

  if (!getIdToken) {
    return (
      <section className="zml-panel">
        <h3>Panel de proveedores</h3>
        <p className="zml-muted">Inicia sesión con una cuenta verificada para solicitar el registro comercial.</p>
      </section>
    );
  }

  return (
    <div className="zml-shell">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Market · Panel de proveedor</p>
        <h2 className="zml-title">{provider?.commercialName || 'Solicitud de comercio aliado'}</h2>
        <p className="zml-muted">
          Estado: {provider ? MARKET_PROVIDER_STATUS_LABELS[provider.status] : 'Sin solicitud'}.
          Solo los proveedores aprobados pueden publicar productos.
        </p>
        {provider?.reviewNotes ? <p>Notas de revisión: {provider.reviewNotes}</p> : null}
      </section>

      {error ? <p className="zml-status">{error}</p> : null}

      <div className="zml-chip-row">
        {(['perfil', 'productos', 'inventario', 'pedidos', 'ventas'] as const).map((item) => (
          <button key={item} type="button" className={`zml-chip ${section === item ? 'is-active' : ''}`} onClick={() => setSection(item)}>
            {item === 'perfil' ? 'Perfil' : item === 'productos' ? 'Productos' : item === 'inventario' ? 'Inventario' : item === 'pedidos' ? 'Pedidos' : 'Ventas'}
          </button>
        ))}
      </div>

      {section === 'perfil' ? (
        <form className="zml-panel zml-form" onSubmit={submitApplication}>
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
                      const next = form.species.includes(species)
                        ? form.species.filter((item) => item !== species)
                        : [...form.species, species];
                      setForm({ ...form, species: next.length ? next : ['todos'] });
                    }}
                  />
                  {MARKET_SPECIES_LABELS[species]}
                </label>
              ))}
            </div>
          </fieldset>
          <button className="pp-btn" type="submit" disabled={busy}>
            {provider && provider.status !== 'rechazado' ? 'Guardar perfil' : 'Enviar solicitud'}
          </button>
        </form>
      ) : null}

      {section === 'productos' ? (
        <section className="zml-panel">
          {provider?.status !== 'aprobado' ? (
            <p>Tu comercio debe estar aprobado para gestionar productos.</p>
          ) : (
            <>
              <form className="zml-form" onSubmit={submitProduct}>
                <label>Nombre<input className="zml-input" value={productForm.name} onChange={(e) => setProductForm({ ...productForm, name: e.target.value })} required /></label>
                <label>Descripción<textarea className="zml-textarea" value={productForm.description} onChange={(e) => setProductForm({ ...productForm, description: e.target.value })} required /></label>
                <label>Categoría
                  <select className="zml-select" value={productForm.categoryId} onChange={(e) => setProductForm({ ...productForm, categoryId: e.target.value })}>
                    {categories.filter((category) => !category.parentId).map((category) => (
                      <option key={category.id} value={category.id}>{category.name}</option>
                    ))}
                  </select>
                </label>
                <label>Subcategoría<input className="zml-input" value={productForm.subcategory} onChange={(e) => setProductForm({ ...productForm, subcategory: e.target.value })} /></label>
                <label>Marca<input className="zml-input" value={productForm.brand} onChange={(e) => setProductForm({ ...productForm, brand: e.target.value })} required /></label>
                <label>Precio COP<input className="zml-input" value={productForm.priceCop} onChange={(e) => setProductForm({ ...productForm, priceCop: e.target.value })} required /></label>
                <label>Existencias<input className="zml-input" value={productForm.stock} onChange={(e) => setProductForm({ ...productForm, stock: e.target.value })} required /></label>
                <button className="pp-btn" type="submit" disabled={busy}>Crear producto</button>
              </form>
              <table className="zml-table">
                <thead><tr><th>Producto</th><th>Precio</th><th>Estado</th><th>Fotos</th></tr></thead>
                <tbody>
                  {products.map((product) => (
                    <tr key={product.id}>
                      <td>{product.name}<br /><span className="zml-muted">{product.brand}</span></td>
                      <td>{formatMarketCop(product.priceCop)}</td>
                      <td>{MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}</td>
                      <td>
                        <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={async (event) => {
                            const file = event.target.files?.[0];
                            if (!file) return;
                            try {
                              await uploadProviderProductPhoto(getIdToken, product.id, file);
                              await reload();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'No se pudo subir la foto.');
                            }
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </section>
      ) : null}

      {section === 'inventario' ? (
        <section className="zml-panel">
          {provider?.status !== 'aprobado' ? <p>El inventario se habilita después de la aprobación.</p> : (
            <table className="zml-table">
              <thead><tr><th>Producto</th><th>Stock</th><th>Actualizar</th></tr></thead>
              <tbody>
                {products.map((product) => (
                  <tr key={product.id}>
                    <td>{product.name}</td>
                    <td>{product.stock}</td>
                    <td>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={async () => {
                          const next = window.prompt('Nuevas existencias', String(product.stock));
                          if (next == null) return;
                          try {
                            await updateProviderStock(getIdToken, product.id, Number(next));
                            await reload();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'No se pudo actualizar el stock.');
                          }
                        }}
                      >
                        Ajustar
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {section === 'pedidos' ? (
        <section className="zml-panel">
          <h3>Pedidos</h3>
          {suborders.length === 0 ? <p className="zml-muted">No hay subpedidos para este comercio.</p> : (
            <table className="zml-table">
              <thead><tr><th>Subpedido</th><th>Estado</th><th>Total</th><th>Envío</th><th></th></tr></thead>
              <tbody>
                {suborders.map((suborder) => (
                  <tr key={suborder.id}>
                    <td>{suborder.id}</td>
                    <td>{suborder.status}</td>
                    <td>{formatMarketCop(suborder.totalCop)}</td>
                    <td>{shipments.find((item) => item.suborderId === suborder.id)?.status || 'pendiente'}</td>
                    <td>
                      <button type="button" className="pp-btn alt" onClick={() => void updateProviderSuborder(getIdToken, suborder.id, { status: 'preparando' }).then(reload)}>Preparar</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {section === 'ventas' ? (
        <section className="zml-panel">
          <h3>Estadísticas de ventas</h3>
          <p>Pagados: {salesStats.paidCount} · Comisión {formatMarketCop(salesStats.commissionCop)} · Liquidación {formatMarketCop(salesStats.payoutCop)}</p>
        </section>
      ) : null}

      {provider?.status === 'aprobado' && products.length > 0 ? (
        <p className="zml-muted">Los cambios de precio o ficha vuelven el producto a moderación administrativa.</p>
      ) : null}
    </div>
  );
};
