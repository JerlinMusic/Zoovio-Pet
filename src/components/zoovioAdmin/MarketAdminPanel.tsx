import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Boxes,
  CheckCircle2,
  ClipboardList,
  FolderTree,
  Package,
  PauseCircle,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Store,
  Tag,
  XCircle,
} from 'lucide-react';
import {
  computeVendorMetrics,
  createMarketAuditEntry,
  formatMarketCop,
  isProviderApproved,
  MARKET_APPROVAL_STATUS_LABELS,
  MARKET_CATEGORY_SHORT_LABELS,
  MARKET_ORDER_STATUS_LABELS,
  MARKET_RETURN_STATUS_LABELS,
  readMarketState,
  writeMarketState,
  type MarketCategory,
  type MarketCoupon,
  type MarketProviderApprovalStatus,
  type MarketReturnStatus,
  type MarketStateSnapshot,
} from '../../lib/zoovioMarket';
import '../zoovioTiendas/zoovio-market.css';

export interface MarketAdminPanelProps {
  adminEmail: string;
}

type MarketAdminSection =
  | 'resumen'
  | 'proveedores'
  | 'productos'
  | 'inventario'
  | 'categorias'
  | 'marcas'
  | 'pedidos'
  | 'promociones'
  | 'vendedores'
  | 'auditoria';

const ADMIN_SECTIONS: ReadonlyArray<{
  key: MarketAdminSection;
  label: string;
  Icon: React.FC<{ size?: number; 'aria-hidden'?: boolean }>;
}> = [
  { key: 'resumen', label: 'Estadísticas', Icon: BarChart3 },
  { key: 'proveedores', label: 'Proveedores', Icon: Store },
  { key: 'productos', label: 'Productos', Icon: Package },
  { key: 'inventario', label: 'Inventario', Icon: Boxes },
  { key: 'categorias', label: 'Categorías', Icon: FolderTree },
  { key: 'marcas', label: 'Marcas', Icon: Tag },
  { key: 'pedidos', label: 'Pedidos y devoluciones', Icon: ShoppingBag },
  { key: 'promociones', label: 'Promociones', Icon: ShieldCheck },
  { key: 'vendedores', label: 'Control vendedores', Icon: Activity },
  { key: 'auditoria', label: 'Auditoría', Icon: ClipboardList },
];

export const MarketAdminPanel: React.FC<MarketAdminPanelProps> = ({ adminEmail }) => {
  const [state, setState] = useState<MarketStateSnapshot>(() => readMarketState());
  const [section, setSection] = useState<MarketAdminSection>('resumen');
  const [feedback, setFeedback] = useState('');

  // Form states
  const [newBrandName, setNewBrandName] = useState('');
  const [newBrandSpec, setNewBrandSpec] = useState('');
  const [newSubcatSlug, setNewSubcatSlug] = useState<MarketCategory>('alimentacion');
  const [newSubcatName, setNewSubcatName] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoLabel, setPromoLabel] = useState('');
  const [promoType, setPromoType] = useState<'percent' | 'fixed' | 'free_shipping'>('percent');
  const [promoValue, setPromoValue] = useState('10');
  const [promoMin, setPromoMin] = useState('60000');

  const commit = (
    updater: (prev: MarketStateSnapshot) => MarketStateSnapshot,
    audit?: {
      action: string;
      entityType: 'product' | 'category' | 'brand' | 'provider' | 'inventory' | 'order' | 'return' | 'promotion';
      entityId: string;
      summary: string;
    },
    notice?: string
  ) => {
    setState((prev) => {
      const next = updater(prev);
      const withAudit = audit
        ? {
            ...next,
            auditLogs: [
              createMarketAuditEntry({
                actorName: adminEmail || 'Admin Zoovio',
                actorRole: 'admin',
                ...audit,
              }),
              ...(next.auditLogs || []),
            ].slice(0, 250),
          }
        : next;
      writeMarketState(withAudit, undefined, 'admin');
      return withAudit;
    });
    if (notice) setFeedback(notice);
  };

  useEffect(() => {
    const syncFromStorage = (event?: Event) => {
      if (event instanceof CustomEvent && event.detail?.source === 'admin') return;
      setState(readMarketState());
    };
    window.addEventListener('storage', syncFromStorage);
    window.addEventListener('zoovio:market-updated', syncFromStorage);
    return () => {
      window.removeEventListener('storage', syncFromStorage);
      window.removeEventListener('zoovio:market-updated', syncFromStorage);
    };
  }, []);

  const vendorsById = useMemo(
    () => new Map(state.vendors.map((v) => [v.id, v])),
    [state.vendors]
  );

  const stats = useMemo(() => {
    const approvedProviders = state.vendors.filter((v) => isProviderApproved(v)).length;
    const pendingProviders = state.vendors.filter(
      (v) => (v.approvalStatus || (v.verified ? 'aprobado' : 'pendiente_revision')) === 'pendiente_revision'
    ).length;
    const activeProducts = state.products.filter((p) => p.active).length;
    const lowStock = state.products.filter((p) => p.active && !p.isServiceItem && p.stock <= 5).length;
    const grossSalesCop = state.orders.reduce((acc, o) => acc + o.totalCop, 0);
    const commissionCop = state.orders.reduce((acc, o) => acc + o.commissionTotalCop, 0);
    const returnsCount = state.orders.filter((o) => o.returnStatus && o.returnStatus !== 'ninguna').length;
    return {
      approvedProviders,
      pendingProviders,
      activeProducts,
      lowStock,
      grossSalesCop,
      commissionCop,
      ordersCount: state.orders.length,
      returnsCount,
    };
  }, [state]);

  const handleProviderDecision = (
    vendorId: string,
    decision: MarketProviderApprovalStatus
  ) => {
    const vendor = vendorsById.get(vendorId);
    if (!vendor) return;
    const isApproved = decision === 'aprobado';
    commit(
      (prev) => ({
        ...prev,
        vendors: prev.vendors.map((v) =>
          v.id === vendorId
            ? {
                ...v,
                approvalStatus: decision,
                verified: isApproved,
                active: isApproved,
                reviewedAtIso: new Date().toISOString(),
              }
            : v
        ),
        products: isApproved
          ? prev.products
          : prev.products.map((p) =>
              p.vendorId === vendorId
                ? { ...p, active: false, publicationStatus: 'pausado' }
                : p
            ),
      }),
      {
        action: `proveedor_${decision}`,
        entityType: 'provider',
        entityId: vendorId,
        summary: `Proveedor «${vendor.name}» marcado como ${MARKET_APPROVAL_STATUS_LABELS[decision]}.`,
      },
      `Estado de «${vendor.name}» actualizado a ${MARKET_APPROVAL_STATUS_LABELS[decision]}.`
    );
  };

  const handleToggleProductActive = (productId: string) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const vendor = vendorsById.get(prod.vendorId);
    if (!prod.active && !isProviderApproved(vendor)) {
      setFeedback('Aprueba primero al proveedor antes de publicar este producto.');
      return;
    }
    const nextActive = !prod.active;
    commit(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === productId
            ? {
                ...p,
                active: nextActive,
                publicationStatus: nextActive ? 'publicado' : 'pausado',
              }
            : p
        ),
      }),
      {
        action: nextActive ? 'producto_publicado' : 'producto_pausado',
        entityType: 'product',
        entityId: productId,
        summary: `«${prod.name}» ${nextActive ? 'publicado' : 'pausado'} en catálogo.`,
      },
      `«${prod.name}» ${nextActive ? 'publicado' : 'pausado'}.`
    );
  };

  const handleAdjustStock = (productId: string, delta: number) => {
    const prod = state.products.find((p) => p.id === productId);
    if (!prod) return;
    const nextStock = Math.max(0, Math.min(9999, prod.stock + delta));
    commit(
      (prev) => ({
        ...prev,
        products: prev.products.map((p) => (p.id === productId ? { ...p, stock: nextStock } : p)),
      }),
      {
        action: 'inventario_ajustado',
        entityType: 'inventory',
        entityId: productId,
        summary: `Stock de «${prod.name}» ajustado a ${nextStock} unidades.`,
      }
    );
  };

  const handleUpdateReturnStatus = (orderId: string, returnStatus: MarketReturnStatus) => {
    const order = state.orders.find((o) => o.id === orderId);
    if (!order) return;
    commit(
      (prev) => ({
        ...prev,
        orders: prev.orders.map((o) =>
          o.id === orderId ? { ...o, returnStatus } : o
        ),
      }),
      {
        action: 'devolucion_actualizada',
        entityType: 'return',
        entityId: orderId,
        summary: `Pedido ${order.orderNumber}: devolución marcada como ${MARKET_RETURN_STATUS_LABELS[returnStatus]}.`,
      },
      `Devolución del pedido ${order.orderNumber} actualizada.`
    );
  };

  const handleUpdateCommission = (vendorId: string, value: number) => {
    const vendor = vendorsById.get(vendorId);
    if (!vendor) return;
    const safe = Math.min(40, Math.max(0, value));
    commit(
      (prev) => ({
        ...prev,
        vendors: prev.vendors.map((v) =>
          v.id === vendorId ? { ...v, commissionRatePercent: safe } : v
        ),
      }),
      {
        action: 'comision_actualizada',
        entityType: 'provider',
        entityId: vendorId,
        summary: `Comisión de «${vendor.name}» ajustada a ${safe}%.`,
      },
      `Comisión de «${vendor.name}» actualizada a ${safe}%.`
    );
  };

  const handleAddSubcategory = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newSubcatName.trim();
    if (clean.length < 2) return;
    commit(
      (prev) => ({
        ...prev,
        categories: (prev.categories || []).map((c) =>
          c.slug === newSubcatSlug && !c.subcategories.includes(clean)
            ? { ...c, subcategories: [...c.subcategories, clean] }
            : c
        ),
      }),
      {
        action: 'subcategoria_creada',
        entityType: 'category',
        entityId: newSubcatSlug,
        summary: `Subcategoría «${clean}» añadida en ${MARKET_CATEGORY_SHORT_LABELS[newSubcatSlug]}.`,
      },
      `Subcategoría «${clean}» agregada.`
    );
    setNewSubcatName('');
  };

  const handleAddBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newBrandName.trim();
    if (clean.length < 2) return;
    const id = `br-${Date.now()}`;
    commit(
      (prev) => ({
        ...prev,
        brands: [
          {
            id,
            name: clean.slice(0, 60),
            specialty: newBrandSpec.trim().slice(0, 100) || 'Bienestar animal',
            active: true,
          },
          ...(prev.brands || []),
        ],
      }),
      {
        action: 'marca_creada',
        entityType: 'brand',
        entityId: id,
        summary: `Marca «${clean}» creada en Zoovio Market.`,
      },
      `Marca «${clean}» agregada.`
    );
    setNewBrandName('');
    setNewBrandSpec('');
  };

  const handleAddPromo = (e: React.FormEvent) => {
    e.preventDefault();
    const code = promoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (code.length < 3 || !promoLabel.trim()) return;
    const coupon: MarketCoupon = {
      code,
      label: promoLabel.trim().slice(0, 80),
      description: 'Promoción creada desde Zoovio Admin.',
      discountType: promoType,
      value: promoType === 'free_shipping' ? 0 : Math.max(0, Number(promoValue) || 0),
      minSubtotalCop: Math.max(0, Number(promoMin) || 0),
      expiresAtIso: '2027-12-31T23:59:59.000Z',
      active: true,
    };
    commit(
      (prev) => ({
        ...prev,
        promotions: [coupon, ...(prev.promotions || []).filter((p) => p.code !== code)],
      }),
      {
        action: 'promocion_creada',
        entityType: 'promotion',
        entityId: code,
        summary: `Cupón «${code}» creado (${coupon.label}).`,
      },
      `Promoción «${code}» publicada.`
    );
    setPromoCode('');
    setPromoLabel('');
  };

  return (
    <div className="zm-shell" style={{ paddingBottom: '1rem' }}>
      <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <p className="zm-kicker">Zoovio Market · Gobierno comercial independiente</p>
            <h2 className="text-lg font-extrabold text-[var(--zm-ink)] m-0 mt-1">
              Administración del marketplace multivendedor
            </h2>
            <p className="text-xs text-[var(--zm-muted)] m-0 mt-1">
              Aislado de los datos clínicos de Zoovio Health. Los pagos reales siguen desactivados hasta autorización comercial.
            </p>
          </div>
          {feedback ? (
            <div className="text-xs font-semibold text-[var(--zm-teal)] bg-[var(--zm-teal-soft)] border border-[var(--zm-teal-border)] px-3 py-2 rounded-xl">
              {feedback}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-1.5 pt-3 border-t border-[var(--zm-border)]" role="tablist" aria-label="Controles de Zoovio Market">
          {ADMIN_SECTIONS.map(({ key, label, Icon }) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={section === key}
              onClick={() => setSection(key)}
              className="zm-tab inline-flex items-center gap-1.5"
            >
              <Icon size={14} aria-hidden />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </section>

      {section === 'resumen' ? (
        <div className="zm-kpi-grid">
          <div className="zm-kpi-card">
            <p className="zm-kpi-label">Proveedores aprobados</p>
            <p className="zm-kpi-value">{stats.approvedProviders}</p>
            <p className="zm-kpi-sub">{stats.pendingProviders} pendientes de revisión</p>
          </div>
          <div className="zm-kpi-card">
            <p className="zm-kpi-label">Productos publicados</p>
            <p className="zm-kpi-value">{stats.activeProducts}</p>
            <p className="zm-kpi-sub">{stats.lowStock} con stock bajo (≤5)</p>
          </div>
          <div className="zm-kpi-card">
            <p className="zm-kpi-label">Ventas brutas registradas</p>
            <p className="zm-kpi-value">{formatMarketCop(stats.grossSalesCop)}</p>
            <p className="zm-kpi-sub">{stats.ordersCount} pedidos · {stats.returnsCount} devoluciones</p>
          </div>
          <div className="zm-kpi-card">
            <p className="zm-kpi-label">Comisión plataforma</p>
            <p className="zm-kpi-value">{formatMarketCop(stats.commissionCop)}</p>
            <p className="zm-kpi-sub">Pagos en línea en pausa (Fase 2)</p>
          </div>
        </div>
      ) : null}

      {section === 'proveedores' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Proveedor</th>
                  <th>Ciudad</th>
                  <th>Estado</th>
                  <th>Comisión</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {state.vendors.map((v) => {
                  const status = v.approvalStatus || (v.verified ? 'aprobado' : 'pendiente_revision');
                  return (
                    <tr key={v.id}>
                      <td>
                        <strong>{v.name}</strong>
                        <div className="text-xs text-[var(--zm-muted)]">{v.specialty}</div>
                      </td>
                      <td>{v.city}</td>
                      <td className="font-semibold text-xs">{MARKET_APPROVAL_STATUS_LABELS[status]}</td>
                      <td className="zm-num">{v.commissionRatePercent}%</td>
                      <td>
                        <div className="flex flex-wrap gap-1.5">
                          <button
                            type="button"
                            className="zm-btn-teal min-h-[34px] px-2.5 text-xs"
                            onClick={() => handleProviderDecision(v.id, 'aprobado')}
                          >
                            <CheckCircle2 size={13} aria-hidden /> Aprobar
                          </button>
                          <button
                            type="button"
                            className="zm-text-toggle min-h-[34px] text-xs"
                            onClick={() => handleProviderDecision(v.id, 'observado')}
                          >
                            <PauseCircle size={13} aria-hidden /> Observar
                          </button>
                          <button
                            type="button"
                            className="zm-text-toggle min-h-[34px] text-xs"
                            onClick={() => handleProviderDecision(v.id, 'rechazado')}
                          >
                            <XCircle size={13} aria-hidden /> Rechazar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'productos' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Producto</th>
                  <th>Proveedor</th>
                  <th>Categoría</th>
                  <th>Precio</th>
                  <th>Estado</th>
                  <th>Acción</th>
                </tr>
              </thead>
              <tbody>
                {state.products.map((p) => {
                  const vendor = vendorsById.get(p.vendorId);
                  return (
                    <tr key={p.id}>
                      <td>
                        <strong>{p.name}</strong>
                        <div className="text-xs text-[var(--zm-muted)]">
                          {p.brand} · {p.sku}
                          {p.requiresPrescription ? ' · Receta vet.' : ''}
                        </div>
                      </td>
                      <td>{vendor?.name || '—'}</td>
                      <td>{MARKET_CATEGORY_SHORT_LABELS[p.category]}</td>
                      <td className="zm-num">{formatMarketCop(p.priceCop)}</td>
                      <td className="text-xs font-semibold">{p.active ? 'Publicado' : 'Pausado / Revisión'}</td>
                      <td>
                        <button
                          type="button"
                          className="zm-text-toggle min-h-[34px] text-xs"
                          onClick={() => handleToggleProductActive(p.id)}
                        >
                          {p.active ? 'Pausar' : 'Publicar'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'inventario' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Artículo</th>
                  <th>Proveedor</th>
                  <th>Stock</th>
                  <th>Ajuste rápido</th>
                </tr>
              </thead>
              <tbody>
                {state.products.filter((p) => !p.isServiceItem).map((p) => (
                  <tr key={p.id}>
                    <td className="zm-num text-xs">{p.sku}</td>
                    <td>
                      <strong>{p.name}</strong>
                      {p.stock <= 5 ? (
                        <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                          Stock bajo
                        </div>
                      ) : null}
                    </td>
                    <td>{vendorsById.get(p.vendorId)?.name || '—'}</td>
                    <td className="zm-num font-bold">{p.stock}</td>
                    <td>
                      <div className="flex items-center gap-1.5">
                        <button type="button" className="zm-text-toggle min-h-[32px] px-2 text-xs" onClick={() => handleAdjustStock(p.id, -1)}>-1</button>
                        <button type="button" className="zm-text-toggle min-h-[32px] px-2 text-xs" onClick={() => handleAdjustStock(p.id, 5)}>+5</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'categorias' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5 space-y-4">
          <form onSubmit={handleAddSubcategory} className="flex flex-wrap gap-2">
            <select
              aria-label="Categoría padre"
              value={newSubcatSlug}
              onChange={(e) => setNewSubcatSlug(e.target.value as MarketCategory)}
              className="zm-select"
            >
              {(state.categories || []).map((c) => (
                <option key={c.id} value={c.slug}>{c.name}</option>
              ))}
            </select>
            <input
              type="text"
              value={newSubcatName}
              onChange={(e) => setNewSubcatName(e.target.value)}
              placeholder="Nueva subcategoría"
              className="zm-search-input max-w-[240px]"
              style={{ paddingLeft: '0.85rem' }}
            />
            <button type="submit" className="pp-btn min-h-[40px]">
              <Plus size={14} aria-hidden /> Añadir
            </button>
          </form>
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Categoría</th>
                  <th>Subcategorías</th>
                </tr>
              </thead>
              <tbody>
                {(state.categories || []).map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td className="text-xs text-[var(--zm-muted)]">{c.subcategories.join(' · ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'marcas' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5 space-y-4">
          <form onSubmit={handleAddBrand} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={newBrandName}
              onChange={(e) => setNewBrandName(e.target.value)}
              placeholder="Nombre de la marca"
              className="zm-search-input max-w-[220px]"
              style={{ paddingLeft: '0.85rem' }}
            />
            <input
              type="text"
              value={newBrandSpec}
              onChange={(e) => setNewBrandSpec(e.target.value)}
              placeholder="Especialidad"
              className="zm-search-input max-w-[240px]"
              style={{ paddingLeft: '0.85rem' }}
            />
            <button type="submit" className="pp-btn min-h-[40px]">
              <Plus size={14} aria-hidden /> Agregar marca
            </button>
          </form>
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Marca</th>
                  <th>Especialidad</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {(state.brands || []).map((b) => (
                  <tr key={b.id}>
                    <td><strong>{b.name}</strong></td>
                    <td className="text-xs text-[var(--zm-muted)]">{b.specialty}</td>
                    <td className="text-xs font-semibold">{b.active ? 'Activa' : 'Inactiva'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'pedidos' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          {state.orders.length === 0 ? (
            <p className="text-sm text-[var(--zm-muted)] m-0">
              Aún no hay pedidos registrados en este dispositivo.
            </p>
          ) : (
            <div className="zm-table-wrap">
              <table className="zm-table">
                <thead>
                  <tr>
                    <th>Pedido</th>
                    <th>Cliente</th>
                    <th>Total</th>
                    <th>Estado</th>
                    <th>Devolución</th>
                  </tr>
                </thead>
                <tbody>
                  {state.orders.map((o) => (
                    <tr key={o.id}>
                      <td className="zm-num"><strong>{o.orderNumber}</strong></td>
                      <td>{o.customerName}</td>
                      <td className="zm-num">{formatMarketCop(o.totalCop)}</td>
                      <td className="text-xs">{MARKET_ORDER_STATUS_LABELS[o.status]}</td>
                      <td>
                        <select
                          aria-label={`Estado de devolución ${o.orderNumber}`}
                          value={o.returnStatus || 'ninguna'}
                          onChange={(e) => handleUpdateReturnStatus(o.id, e.target.value as MarketReturnStatus)}
                          className="zm-select"
                        >
                          {(Object.keys(MARKET_RETURN_STATUS_LABELS) as MarketReturnStatus[]).map((rs) => (
                            <option key={rs} value={rs}>{MARKET_RETURN_STATUS_LABELS[rs]}</option>
                          ))}
                        </select>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      {section === 'promociones' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5 space-y-4">
          <form onSubmit={handleAddPromo} className="flex flex-wrap gap-2">
            <input
              type="text"
              value={promoCode}
              onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
              placeholder="CÓDIGO"
              className="zm-search-input max-w-[140px]"
              style={{ paddingLeft: '0.85rem' }}
            />
            <input
              type="text"
              value={promoLabel}
              onChange={(e) => setPromoLabel(e.target.value)}
              placeholder="Descripción corta"
              className="zm-search-input max-w-[200px]"
              style={{ paddingLeft: '0.85rem' }}
            />
            <select
              aria-label="Tipo descuento"
              value={promoType}
              onChange={(e) => setPromoType(e.target.value as 'percent' | 'fixed' | 'free_shipping')}
              className="zm-select"
            >
              <option value="percent">Porcentaje (%)</option>
              <option value="fixed">Monto fijo (COP)</option>
              <option value="free_shipping">Envío gratis</option>
            </select>
            {promoType !== 'free_shipping' ? (
              <input
                type="number"
                min={0}
                value={promoValue}
                onChange={(e) => setPromoValue(e.target.value)}
                className="zm-search-input max-w-[110px]"
                style={{ paddingLeft: '0.85rem' }}
                aria-label="Valor del descuento"
              />
            ) : null}
            <input
              type="number"
              min={0}
              value={promoMin}
              onChange={(e) => setPromoMin(e.target.value)}
              className="zm-search-input max-w-[120px]"
              style={{ paddingLeft: '0.85rem' }}
              aria-label="Mínimo de compra COP"
            />
            <button type="submit" className="pp-btn min-h-[40px]">
              <Plus size={14} aria-hidden /> Crear cupón
            </button>
          </form>
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Código</th>
                  <th>Beneficio</th>
                  <th>Compra mínima</th>
                  <th>Estado</th>
                </tr>
              </thead>
              <tbody>
                {(state.promotions || []).map((c) => (
                  <tr key={c.code}>
                    <td className="zm-num"><strong>{c.code}</strong></td>
                    <td>{c.label}</td>
                    <td className="zm-num">{formatMarketCop(c.minSubtotalCop)}</td>
                    <td className="text-xs font-semibold">{c.active ? 'Activo' : 'Pausado'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'vendedores' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          <div className="zm-table-wrap">
            <table className="zm-table">
              <thead>
                <tr>
                  <th>Vendedor</th>
                  <th>Productos</th>
                  <th>Ventas brutas</th>
                  <th>Comisión (%)</th>
                  <th>Neto vendedor</th>
                </tr>
              </thead>
              <tbody>
                {state.vendors.map((v) => {
                  const m = computeVendorMetrics(v.id, state.products, state.orders);
                  return (
                    <tr key={v.id}>
                      <td><strong>{v.name}</strong></td>
                      <td className="zm-num">{m.activeProductCount}</td>
                      <td className="zm-num">{formatMarketCop(m.grossSalesCop)}</td>
                      <td>
                        <input
                          type="number"
                          min={0}
                          max={40}
                          aria-label={`Comisión de ${v.name}`}
                          value={v.commissionRatePercent}
                          onChange={(e) => handleUpdateCommission(v.id, Number(e.target.value))}
                          className="zm-select w-20 zm-num"
                        />
                      </td>
                      <td className="zm-num font-semibold">{formatMarketCop(m.netPayoutCop)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {section === 'auditoria' ? (
        <section className="rounded-[20px] bg-[var(--zm-surface)] border border-[var(--zm-border)] p-5">
          {!state.auditLogs || state.auditLogs.length === 0 ? (
            <p className="text-sm text-[var(--zm-muted)] m-0">
              Sin eventos de auditoría aún. Las aprobaciones, cambios de inventario, categorías y promociones aparecerán aquí.
            </p>
          ) : (
            <div className="zm-table-wrap">
              <table className="zm-table">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Actor</th>
                    <th>Acción</th>
                    <th>Detalle</th>
                  </tr>
                </thead>
                <tbody>
                  {state.auditLogs.slice(0, 50).map((entry) => (
                    <tr key={entry.id}>
                      <td className="zm-num text-xs">
                        {new Date(entry.atIso).toLocaleString('es-CO', {
                          day: '2-digit',
                          month: 'short',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                      <td className="text-xs">
                        <strong>{entry.actorName}</strong> ({entry.actorRole})
                      </td>
                      <td className="text-xs font-semibold">{entry.action}</td>
                      <td className="text-xs">{entry.summary}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}
    </div>
  );
};
