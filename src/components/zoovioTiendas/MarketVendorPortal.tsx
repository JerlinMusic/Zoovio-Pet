import React, { useMemo, useState } from 'react';
import { ArrowRight, Plus, Store, Trash2 } from 'lucide-react';
import {
  computeVendorMetrics,
  formatMarketCop,
  getNextOrderStatus,
  isProviderApproved,
  MARKET_APPROVAL_STATUS_LABELS,
  MARKET_CATEGORY_SHORT_LABELS,
  MARKET_ORDER_STATUS_LABELS,
  MARKET_VENDOR_TYPE_LABELS,
  type MarketCategory,
  type MarketOrder,
  type MarketProduct,
  type MarketVendor,
  type MarketVendorType,
  type MarketVisualKey,
} from '../../lib/zoovioMarket';

export interface MarketVendorPortalProps {
  vendors: ReadonlyArray<MarketVendor>;
  products: ReadonlyArray<MarketProduct>;
  orders: ReadonlyArray<MarketOrder>;
  onRegisterVendor: (vendor: Omit<MarketVendor, 'id' | 'verified' | 'active' | 'isCustom'> & { firstProductName?: string; firstProductPriceCop?: number }) => void;
  onAddProduct: (product: Omit<MarketProduct, 'id' | 'ratingAverage' | 'reviewCount' | 'isCustom'>) => void;
  onUpdateProduct: (productId: string, patch: Partial<Pick<MarketProduct, 'priceCop' | 'stock' | 'active'>>) => void;
  onDeleteCustomProduct: (productId: string) => void;
  onAdvanceOrderStatus: (orderId: string, vendorId: string) => void;
}

const CATEGORY_VISUAL: Record<MarketCategory, MarketVisualKey> = {
  alimentacion: 'food',
  accesorios: 'apparel',
  higiene: 'grooming',
  veterinario: 'vet_care',
  servicios_clinicos: 'clinic_service',
};

export const MarketVendorPortal: React.FC<MarketVendorPortalProps> = ({
  vendors,
  products,
  orders,
  onRegisterVendor,
  onAddProduct,
  onUpdateProduct,
  onDeleteCustomProduct,
  onAdvanceOrderStatus,
}) => {
  const [selectedVendorId, setSelectedVendorId] = useState<string>(vendors[0]?.id || '');
  const [section, setSection] = useState<'resumen' | 'inventario' | 'pedidos' | 'liquidaciones'>('resumen');
  const [showRegister, setShowRegister] = useState(false);

  // Register vendor form
  const [vName, setVName] = useState('');
  const [vType, setVType] = useState<MarketVendorType>('comercio_aliado');
  const [vCity, setVCity] = useState('');
  const [vNeighborhood, setVNeighborhood] = useState('');
  const [vAddress, setVAddress] = useState('');
  const [vPhone, setVPhone] = useState('');
  const [vSpecialty, setVSpecialty] = useState('');
  const [vCategory, setVCategory] = useState<MarketCategory>('alimentacion');
  const [vCommission, setVCommission] = useState('8');
  const [firstProdName, setFirstProdName] = useState('');
  const [firstProdPrice, setFirstProdPrice] = useState('');
  const [vError, setVError] = useState('');

  // New inventory product form
  const [pName, setPName] = useState('');
  const [pBrand, setPBrand] = useState('');
  const [pCategory, setPCategory] = useState<MarketCategory>('alimentacion');
  const [pSubcat, setPSubcat] = useState('General');
  const [pPrice, setPPrice] = useState('');
  const [pStock, setPStock] = useState('12');
  const [pUnit, setPUnit] = useState('Unidad');
  const [pRequiresRx, setPRequiresRx] = useState(false);

  const activeVendor = vendors.find((v) => v.id === selectedVendorId) || vendors[0];
  const vendorProducts = useMemo(
    () => (activeVendor ? products.filter((p) => p.vendorId === activeVendor.id) : []),
    [products, activeVendor]
  );
  const vendorOrders = useMemo(
    () =>
      activeVendor
        ? orders.filter((o) => o.vendorSplits.some((s) => s.vendorId === activeVendor.id))
        : [],
    [orders, activeVendor]
  );
  const metrics = useMemo(
    () => (activeVendor ? computeVendorMetrics(activeVendor.id, products, orders) : null),
    [activeVendor, products, orders]
  );

  const allVendorSettlements = useMemo(
    () =>
      vendors.map((v) => ({
        vendor: v,
        metrics: computeVendorMetrics(v.id, products, orders),
      })),
    [vendors, products, orders]
  );

  const handleCreateVendor = (e: React.FormEvent) => {
    e.preventDefault();
    setVError('');
    if (!vName.trim() || !vCity.trim() || !vAddress.trim()) {
      setVError('Completa nombre comercial, ciudad y dirección.');
      return;
    }
    const parsedCommission = Math.min(25, Math.max(0, Number(vCommission) || 8));
    const parsedPrice = Number(firstProdPrice.replace(/[^\d]/g, ''));

    onRegisterVendor({
      name: vName.trim().slice(0, 80),
      vendorType: vType,
      specialty: vSpecialty.trim().slice(0, 120) || MARKET_CATEGORY_SHORT_LABELS[vCategory],
      description: `Comercio aliado registrado en este dispositivo para ${vCity.trim()}.`,
      city: vCity.trim().slice(0, 50),
      neighborhood: vNeighborhood.trim().slice(0, 50) || vCity.trim().slice(0, 50),
      address: vAddress.trim().slice(0, 100),
      hours: 'Lun–Sáb 9:00–19:00',
      phone: vPhone.trim().slice(0, 24),
      deliveryAvailable: true,
      deliveryEstimate: 'Coordinación directa con el aliado',
      pickupAvailable: true,
      categories: [vCategory],
      species: ['perro', 'gato'],
      visualKey: CATEGORY_VISUAL[vCategory],
      commissionRatePercent: parsedCommission,
      settlementAccountHint: 'Por configurar con Zoovio Market',
      firstProductName: firstProdName.trim() || undefined,
      firstProductPriceCop: parsedPrice > 0 ? parsedPrice : undefined,
    });

    setVName('');
    setVCity('');
    setVNeighborhood('');
    setVAddress('');
    setVPhone('');
    setVSpecialty('');
    setFirstProdName('');
    setFirstProdPrice('');
    setShowRegister(false);
  };

  const handleCreateProduct = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeVendor) return;
    const cleanName = pName.trim();
    const parsedPrice = Number(pPrice.replace(/[^\d]/g, ''));
    const parsedStock = Math.max(0, Math.min(999, Number(pStock) || 0));
    if (!cleanName || parsedPrice <= 0) return;

    onAddProduct({
      vendorId: activeVendor.id,
      sku: `ZM-${String(Date.now()).slice(-5)}`,
      name: cleanName.slice(0, 90),
      brand: pBrand.trim().slice(0, 50) || activeVendor.name,
      category: pCategory,
      subcategory: pSubcat.trim().slice(0, 40) || 'General',
      species: ['perro', 'gato'],
      sizes: ['todos'],
      ages: ['todas'],
      priceCop: Math.min(20000000, parsedPrice),
      unitLabel: pUnit.trim().slice(0, 40) || 'Unidad',
      stock: parsedStock,
      active: true,
      isNew: true,
      description: `Artículo publicado por ${activeVendor.name} en el panel de proveedores.`,
      features: ['Gestión directa de inventario del comercio aliado'],
      composition: ['Información técnica suministrada por el proveedor'],
      regulatedVetProduct: pCategory === 'veterinario',
      requiresPrescription: pCategory === 'veterinario' ? pRequiresRx : false,
      regulatoryNote:
        pCategory === 'veterinario'
          ? pRequiresRx
            ? 'Requiere receta o validación veterinaria previa al despacho.'
            : 'Producto veterinario de venta libre (OTC). Uso orientativo.'
          : undefined,
      isServiceItem: pCategory === 'servicios_clinicos',
      durationLabel: pCategory === 'servicios_clinicos' ? '60 min' : undefined,
      visualKey: CATEGORY_VISUAL[pCategory],
    });

    setPName('');
    setPBrand('');
    setPPrice('');
    setPStock('12');
    setPRequiresRx(false);
  };

  return (
    <div className="space-y-5">
      {/* Header + Vendor Selector */}
      <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-[var(--text-primary)] m-0">
              Panel de proveedores y comercios aliados
            </h3>
            <p className="text-xs text-[var(--text-muted)] m-0">
              Gestiona inventario, pedidos, comisiones y liquidaciones por comercio sin afectar los módulos clínicos.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="sr-only" htmlFor="zmVendorSelector">
              Seleccionar comercio aliado
            </label>
            <select
              id="zmVendorSelector"
              value={activeVendor?.id || ''}
              onChange={(e) => setSelectedVendorId(e.target.value)}
              className="zm-select min-h-[42px]"
            >
              {vendors.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name} ({v.commissionRatePercent}%)
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setShowRegister((prev) => !prev)}
              className="pp-btn min-h-[42px] whitespace-nowrap"
            >
              <Store size={15} aria-hidden="true" />
              {showRegister ? 'Ocultar registro' : 'Registrar comercio'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-[var(--border-row)]" role="tablist">
          {(
            [
              { id: 'resumen', label: 'Resumen' },
              { id: 'inventario', label: `Inventario (${vendorProducts.length})` },
              { id: 'pedidos', label: `Pedidos (${vendorOrders.length})` },
              { id: 'liquidaciones', label: 'Comisiones y liquidaciones' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={section === item.id}
              onClick={() => setSection(item.id)}
              className={`zm-tab ${section === item.id ? 'bg-[var(--bg-hero)] text-[var(--accent-text)]' : ''}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </section>

      {activeVendor && !isProviderApproved(activeVendor) ? (
        <div
          role="status"
          className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-700/60 px-4 py-3 text-xs text-amber-900 dark:text-amber-200"
        >
          <strong>
            Estado del proveedor:{' '}
            {MARKET_APPROVAL_STATUS_LABELS[activeVendor.approvalStatus || 'pendiente_revision']}.
          </strong>{' '}
          Los productos creados quedarán en revisión hasta que Zoovio Admin apruebe este comercio.
        </div>
      ) : null}

      {/* Inline ally registration */}
      {showRegister ? (
        <form
          onSubmit={handleCreateVendor}
          className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-4"
        >
          <h4 className="text-base font-bold text-[var(--text-primary)] m-0">
            Alta de comercio aliado
          </h4>
          {vError ? (
            <div role="alert" className="text-xs text-red-700 dark:text-red-200 bg-red-50 dark:bg-red-950/40 p-3 rounded-xl">
              {vError}
            </div>
          ) : null}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Nombre comercial *
              <input
                type="text"
                required
                value={vName}
                onChange={(e) => setVName(e.target.value)}
                placeholder="Ej. Mundo Peludo Boutique"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Tipo de aliado
              <select
                value={vType}
                onChange={(e) => setVType(e.target.value as MarketVendorType)}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              >
                {(Object.keys(MARKET_VENDOR_TYPE_LABELS) as MarketVendorType[]).map((t) => (
                  <option key={t} value={t}>
                    {MARKET_VENDOR_TYPE_LABELS[t]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Categoría principal
              <select
                value={vCategory}
                onChange={(e) => setVCategory(e.target.value as MarketCategory)}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              >
                {(Object.keys(MARKET_CATEGORY_SHORT_LABELS) as MarketCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {MARKET_CATEGORY_SHORT_LABELS[cat]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Ciudad *
              <input
                type="text"
                required
                value={vCity}
                onChange={(e) => setVCity(e.target.value)}
                placeholder="Ej. Medellín"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Barrio / sector
              <input
                type="text"
                value={vNeighborhood}
                onChange={(e) => setVNeighborhood(e.target.value)}
                placeholder="Ej. Laureles"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Dirección *
              <input
                type="text"
                required
                value={vAddress}
                onChange={(e) => setVAddress(e.target.value)}
                placeholder="Ej. Cra. 70 # 42-15"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Teléfono / WhatsApp
              <input
                type="tel"
                value={vPhone}
                onChange={(e) => setVPhone(e.target.value)}
                placeholder="+573001234567"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Especialidad
              <input
                type="text"
                value={vSpecialty}
                onChange={(e) => setVSpecialty(e.target.value)}
                placeholder="Ej. Snacks naturales y juguetes"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Comisión acordada (%)
              <input
                type="number"
                min={0}
                max={25}
                step={0.5}
                value={vCommission}
                onChange={(e) => setVCommission(e.target.value)}
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Primer producto (opcional)
              <input
                type="text"
                value={firstProdName}
                onChange={(e) => setFirstProdName(e.target.value)}
                placeholder="Ej. Galletas de avena y banano"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
            </label>
            <label className="text-xs font-semibold text-[var(--text-primary)]">
              Precio COP (opcional)
              <input
                type="number"
                min={0}
                step={500}
                value={firstProdPrice}
                onChange={(e) => setFirstProdPrice(e.target.value)}
                placeholder="28000"
                className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowRegister(false)} className="pp-btn alt min-h-[40px]">
              Cancelar
            </button>
            <button type="submit" className="pp-btn min-h-[40px]">
              Publicar comercio
            </button>
          </div>
        </form>
      ) : null}

      {/* KPIs */}
      {activeVendor && metrics && section === 'resumen' ? (
        <div className="space-y-4">
          <div className="zm-kpi-grid">
            <div className="zm-kpi-card">
              <p className="zm-kpi-label">Ventas brutas</p>
              <p className="zm-kpi-value">{formatMarketCop(metrics.grossSalesCop)}</p>
              <p className="zm-kpi-sub zm-tabular">{metrics.orderCount} pedidos recibidos</p>
            </div>
            <div className="zm-kpi-card">
              <p className="zm-kpi-label">Comisión plataforma ({activeVendor.commissionRatePercent}%)</p>
              <p className="zm-kpi-value">{formatMarketCop(metrics.platformCommissionCop)}</p>
              <p className="zm-kpi-sub">Acuerdo comercial vigente</p>
            </div>
            <div className="zm-kpi-card">
              <p className="zm-kpi-label">Neto a liquidar</p>
              <p className="zm-kpi-value">{formatMarketCop(metrics.netPayoutCop)}</p>
              <p className="zm-kpi-sub">{activeVendor.settlementAccountHint}</p>
            </div>
            <div className="zm-kpi-card">
              <p className="zm-kpi-label">Inventario activo</p>
              <p className="zm-kpi-value">{metrics.activeProductCount}</p>
              <p className="zm-kpi-sub zm-tabular">
                {metrics.totalUnitsInStock} unidades · {metrics.lowStockCount} en stock bajo
              </p>
            </div>
          </div>

          <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-2">
            <p className="zm-meta-line">
              {MARKET_VENDOR_TYPE_LABELS[activeVendor.vendorType]} · {activeVendor.city} · {activeVendor.neighborhood}
            </p>
            <h4 className="text-base font-bold text-[var(--text-primary)] m-0">{activeVendor.name}</h4>
            <p className="text-sm text-[var(--text-muted)] m-0">{activeVendor.description}</p>
            <p className="text-xs text-[var(--text-muted)] m-0 pt-1">
              {activeVendor.address} · {activeVendor.hours} · {activeVendor.deliveryEstimate}
            </p>
          </section>
        </div>
      ) : null}

      {/* Inventory management */}
      {activeVendor && section === 'inventario' ? (
        <div className="space-y-4">
          <form
            onSubmit={handleCreateProduct}
            className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3"
          >
            <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
              Agregar producto o servicio para {activeVendor.name}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Nombre del artículo *"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] sm:col-span-2"
              />
              <input
                type="text"
                value={pBrand}
                onChange={(e) => setPBrand(e.target.value)}
                placeholder="Marca"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
              <select
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value as MarketCategory)}
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              >
                {(Object.keys(MARKET_CATEGORY_SHORT_LABELS) as MarketCategory[]).map((cat) => (
                  <option key={cat} value={cat}>
                    {MARKET_CATEGORY_SHORT_LABELS[cat]}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={pSubcat}
                onChange={(e) => setPSubcat(e.target.value)}
                placeholder="Subcategoría"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
              <input
                type="text"
                value={pUnit}
                onChange={(e) => setPUnit(e.target.value)}
                placeholder="Presentación (ej. 1 kg)"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
              />
              <input
                type="number"
                required
                min={100}
                step={500}
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Precio COP *"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
              />
              <input
                type="number"
                min={0}
                max={999}
                value={pStock}
                onChange={(e) => setPStock(e.target.value)}
                placeholder="Stock"
                className="min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] zm-tabular"
              />
            </div>

            {pCategory === 'veterinario' ? (
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={pRequiresRx}
                  onChange={(e) => setPRequiresRx(e.target.checked)}
                  className="accent-[#225643]"
                />
                Requiere receta o validación veterinaria antes del despacho
              </label>
            ) : null}

            <div className="flex justify-end">
              <button type="submit" className="pp-btn min-h-[40px] text-xs">
                <Plus size={14} aria-hidden="true" />
                Agregar al inventario
              </button>
            </div>
          </form>

          <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-4">
            <div className="zm-table-wrap">
              <table className="zm-table">
                <thead>
                  <tr>
                    <th>SKU / Producto</th>
                    <th>Categoría</th>
                    <th>Precio COP</th>
                    <th>Stock</th>
                    <th>Estado</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {vendorProducts.map((prod) => (
                    <tr key={prod.id}>
                      <td>
                        <strong className="block text-sm">{prod.name}</strong>
                        <span className="text-xs text-[var(--text-muted)] zm-tabular">{prod.sku} · {prod.unitLabel}</span>
                      </td>
                      <td>{MARKET_CATEGORY_SHORT_LABELS[prod.category]}</td>
                      <td className="zm-num">
                        <input
                          type="number"
                          min={0}
                          step={500}
                          aria-label={`Precio de ${prod.name}`}
                          value={prod.priceCop}
                          onChange={(e) =>
                            onUpdateProduct(prod.id, {
                              priceCop: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-28 min-h-[34px] px-2 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-xs zm-tabular text-[var(--text-primary)]"
                        />
                      </td>
                      <td className="zm-num">
                        <input
                          type="number"
                          min={0}
                          max={999}
                          aria-label={`Stock de ${prod.name}`}
                          value={prod.stock}
                          onChange={(e) =>
                            onUpdateProduct(prod.id, {
                              stock: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="w-18 min-h-[34px] px-2 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-xs zm-tabular text-[var(--text-primary)]"
                        />
                      </td>
                      <td>
                        <button
                          type="button"
                          onClick={() => onUpdateProduct(prod.id, { active: !prod.active })}
                          className="text-xs font-semibold text-[var(--accent-text)] bg-transparent border-0 p-0 cursor-pointer"
                        >
                          {prod.active ? 'Activo' : 'Pausado'}
                        </button>
                      </td>
                      <td className="text-right">
                        {prod.isCustom ? (
                          <button
                            type="button"
                            onClick={() => onDeleteCustomProduct(prod.id)}
                            aria-label={`Eliminar ${prod.name}`}
                            className="text-[var(--text-muted)] hover:text-red-600 bg-transparent border-0 p-1 cursor-pointer"
                          >
                            <Trash2 size={14} aria-hidden="true" />
                          </button>
                        ) : null}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      ) : null}

      {/* Vendor orders */}
      {activeVendor && section === 'pedidos' ? (
        <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3">
          <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
            Pedidos asignados a {activeVendor.name}
          </h4>
          {vendorOrders.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] m-0">
              Aún no hay pedidos para este comercio. Confirma una compra en el carrito para gestionar su despacho aquí.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border-row)]">
              {vendorOrders.map((order) => {
                const split = order.vendorSplits.find((s) => s.vendorId === activeVendor.id);
                if (!split) return null;
                const nextStatus = getNextOrderStatus(split.status);
                return (
                  <div
                    key={order.id}
                    className="py-3.5 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="space-y-0.5">
                      <strong className="text-sm text-[var(--text-primary)] zm-tabular">
                        {order.orderNumber} · {order.customerName}
                      </strong>
                      <p className="text-xs text-[var(--text-muted)] m-0 zm-tabular">
                        Venta: {formatMarketCop(split.subtotalCop)} · Neto aliado: {formatMarketCop(split.netPayoutCop)} · Estado: {MARKET_ORDER_STATUS_LABELS[split.status]}
                      </p>
                    </div>
                    {nextStatus ? (
                      <button
                        type="button"
                        onClick={() => onAdvanceOrderStatus(order.id, activeVendor.id)}
                        className="pp-btn alt min-h-[38px] text-xs whitespace-nowrap"
                      >
                        Pasar a {MARKET_ORDER_STATUS_LABELS[nextStatus]}
                        <ArrowRight size={13} aria-hidden="true" />
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[var(--accent-text)]">
                        Entregado
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      ) : null}

      {/* Commissions & Settlements */}
      {section === 'liquidaciones' ? (
        <section className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border-card)] p-5 space-y-3">
          <div className="space-y-0.5">
            <h4 className="text-sm font-bold text-[var(--text-primary)] m-0">
              Resumen de comisiones y liquidaciones por aliado
            </h4>
            <p className="text-xs text-[var(--text-muted)] m-0">
              Cálculo transparente sobre las ventas brutas registradas en Zoovio Market.
            </p>
          </div>
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Comercio aliado</th>
                  <th>Comisión %</th>
                  <th>Pedidos</th>
                  <th>Ventas brutas</th>
                  <th>Comisión</th>
                  <th>Neto a liquidar</th>
                </tr>
              </thead>
              <tbody>
                {allVendorSettlements.map(({ vendor, metrics: m }) => (
                  <tr key={vendor.id}>
                    <td>
                      <strong className="block text-sm">{vendor.name}</strong>
                      <span className="text-xs text-[var(--text-muted)]">{vendor.settlementAccountHint}</span>
                    </td>
                    <td className="zm-num">{vendor.commissionRatePercent}%</td>
                    <td className="zm-num">{m.orderCount}</td>
                    <td className="zm-num">{formatMarketCop(m.grossSalesCop)}</td>
                    <td className="zm-num">{formatMarketCop(m.platformCommissionCop)}</td>
                    <td className="zm-num font-bold">{formatMarketCop(m.netPayoutCop)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}
    </div>
  );
};
