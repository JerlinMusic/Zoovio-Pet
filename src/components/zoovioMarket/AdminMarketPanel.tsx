import React, { useEffect, useMemo, useState } from 'react';
import {
  adjustAdminMarketInventory,
  createAdminMarketPromotion,
  decideAdminMarketProduct,
  decideAdminMarketProvider,
  decideAdminMarketReturn,
  fetchAdminMarketAuditLogs,
  fetchAdminMarketBrands,
  fetchAdminMarketCategories,
  fetchAdminMarketInventory,
  fetchAdminMarketOrderDetail,
  fetchAdminMarketOrders,
  fetchAdminMarketPayments,
  fetchAdminMarketProducts,
  fetchAdminMarketPromotions,
  fetchAdminMarketProviders,
  fetchAdminMarketReturns,
  fetchAdminMarketStats,
  fetchAdminMarketAnalytics,
  fetchAdminTrustAlerts,
  moderateAdminMarketProduct,
  moderateAdminTrustTarget,
  refundAdminMarketPayment,
  resolveAdminTrustAlert,
  saveAdminMarketBrand,
  saveAdminMarketCategory,
  seedAdminMarketCategories,
  updateAdminMarketPromotion,
} from '../../market/marketApi.ts';
import {
  MARKET_PROVIDER_STATUS_LABELS,
  MARKET_PUBLICATION_STATUS_LABELS,
  MARKET_RETURN_STATUS_LABELS,
  type MarketAdminStats,
  type MarketAuditLogRecord,
  type MarketBrandRecord,
  type MarketCategoryRecord,
  type MarketInventoryRecord,
  type MarketOrderRecord,
  type MarketPaymentRecord,
  type MarketProductRecord,
  type MarketPromotionRecord,
  type MarketProviderRecord,
  type MarketPublicationStatus,
  type MarketReturnRecord,
} from '../../market/types.ts';
import { formatMarketCop } from '../../market/catalog.ts';
import { slugifyMarketName } from '../../market/validation.ts';
import './zoovio-market-live.css';

interface AdminMarketPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
  demo?: boolean;
}

type AdminMarketSection =
  | 'resumen'
  | 'productos'
  | 'categorias'
  | 'marcas'
  | 'proveedores'
  | 'inventario'
  | 'pedidos'
  | 'promociones'
  | 'proteccion'
  | 'inteligencia'
  | 'auditoria';

const SECTIONS: Array<{ id: AdminMarketSection; label: string }> = [
  { id: 'resumen', label: 'Estadísticas' },
  { id: 'productos', label: 'Productos' },
  { id: 'categorias', label: 'Categorías' },
  { id: 'marcas', label: 'Marcas' },
  { id: 'proveedores', label: 'Vendedores' },
  { id: 'inventario', label: 'Inventario' },
  { id: 'pedidos', label: 'Pedidos y devoluciones' },
  { id: 'promociones', label: 'Promociones' },
  { id: 'proteccion', label: 'Protección comercial' },
  { id: 'inteligencia', label: 'Inteligencia comercial' },
  { id: 'auditoria', label: 'Auditoría' },
];

export const AdminMarketPanel: React.FC<AdminMarketPanelProps> = ({ getIdToken, demo = false }) => {
  const [section, setSection] = useState<AdminMarketSection>('resumen');
  const [providers, setProviders] = useState<MarketProviderRecord[]>([]);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [logs, setLogs] = useState<MarketAuditLogRecord[]>([]);
  const [orders, setOrders] = useState<MarketOrderRecord[]>([]);
  const [payments, setPayments] = useState<MarketPaymentRecord[]>([]);
  const [promotions, setPromotions] = useState<MarketPromotionRecord[]>([]);
  const [settlements, setSettlements] = useState<Array<Record<string, unknown>>>([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [brands, setBrands] = useState<MarketBrandRecord[]>([]);
  const [derivedBrands, setDerivedBrands] = useState<string[]>([]);
  const [inventory, setInventory] = useState<Array<MarketInventoryRecord & { productName: string; availability: string }>>([]);
  const [returns, setReturns] = useState<MarketReturnRecord[]>([]);
  const [stats, setStats] = useState<MarketAdminStats | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [categoryName, setCategoryName] = useState('');
  const [categoryParent, setCategoryParent] = useState('');
  const [brandName, setBrandName] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [promoValue, setPromoValue] = useState('10');
  const [auditQuery, setAuditQuery] = useState('');
  const [auditAction, setAuditAction] = useState('');
  const [auditRole, setAuditRole] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<{ order: MarketOrderRecord; suborders: MarketOrderRecord[] } | null>(null);
  const [stockDraft, setStockDraft] = useState<Record<string, string>>({});
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');
  const [analytics, setAnalytics] = useState<Record<string, unknown> | null>(null);
  const [alerts, setAlerts] = useState<Array<Record<string, unknown>>>([]);

  const reload = async () => {
    if (demo) {
      setAnalytics({
        buyerBehavior: { buyers: 6, repurchaseBuyers: 2, averageTicketCop: 112400, paidOrders: 9 },
        topProducts: [{ productId: 'demoProdFood', name: 'Croquetas adultas', quantity: 14, revenueCop: 1246000 }],
        demandByCategory: [{ categoryId: 'alimentacion', quantity: 18, revenueCop: 1480000 }],
        lowStock: [{ productId: 'demoProdBed', name: 'Cama ortopédica', stock: 3 }],
        providerPerformance: [{ providerId: 'demoProviderA', commercialName: 'NutriPatas SAS', paidSuborders: 7, merchandiseCop: 980000 }],
      });
      setAlerts([
        { id: 'demo-alt-1', kind: 'pico_pedidos', severity: 'media', status: 'abierta', details: 'Pico anómalo: 4 pedidos en 15 minutos.', targetType: 'market_orders', targetId: 'owner-demo', providerId: '' },
        { id: 'demo-alt-2', kind: 'precio_irregular', severity: 'media', status: 'abierta', details: 'Precio irregular en Croquetas adultas.', targetType: 'market_products', targetId: 'demoProdFood', providerId: 'demoProviderA' },
      ]);
      setLogs([{ id: 'demo-log-1', actorUid: 'system', actorRole: 'system', action: 'trust_alert_pico_pedidos', targetType: 'market_orders', targetId: 'owner-demo', details: 'Alerta registrada en auditoría', createdAtIso: '2026-12-25T00:00:00.000Z' }]);
      return;
    }
    const [nextProviders, nextProducts, nextCategories, nextLogs, nextOrders, nextPayments, nextPromotions, nextBrands, nextInventory, nextReturns, nextStats, nextAnalytics, nextAlerts] = await Promise.all([
      fetchAdminMarketProviders(getIdToken),
      fetchAdminMarketProducts(getIdToken),
      fetchAdminMarketCategories(getIdToken),
      fetchAdminMarketAuditLogs(getIdToken, { q: auditQuery, action: auditAction, actorRole: auditRole }),
      fetchAdminMarketOrders(getIdToken).catch(() => []),
      fetchAdminMarketPayments(getIdToken).catch(() => ({ payments: [], settlements: [], gateway: { configured: false } })),
      fetchAdminMarketPromotions(getIdToken).catch(() => []),
      fetchAdminMarketBrands(getIdToken).catch(() => ({ brands: [], derived: [] })),
      fetchAdminMarketInventory(getIdToken).catch(() => []),
      fetchAdminMarketReturns(getIdToken).catch(() => []),
      fetchAdminMarketStats(getIdToken).catch(() => null),
      fetchAdminMarketAnalytics(getIdToken).catch(() => null),
      fetchAdminTrustAlerts(getIdToken).catch(() => []),
    ]);
    setProviders(nextProviders);
    setProducts(nextProducts);
    setCategories(nextCategories);
    setLogs(nextLogs);
    setOrders(nextOrders);
    setPayments(nextPayments.payments);
    setSettlements(nextPayments.settlements);
    setGatewayConfigured(nextPayments.gateway.configured);
    setPromotions(nextPromotions);
    setBrands(nextBrands.brands);
    setDerivedBrands(nextBrands.derived);
    setInventory(nextInventory);
    setReturns(nextReturns);
    setStats(nextStats);
    setAnalytics(nextAnalytics);
    setAlerts(nextAlerts);
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar Zoovio Market Admin.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const lowStock = useMemo(() => inventory.filter((item) => item.availability !== 'disponible'), [inventory]);

  const run = async (work: () => Promise<void>, ok: string, fail: string) => {
    try {
      setError('');
      await work();
      setFeedback(ok);
      await reload();
    } catch (err) {
      setError(err instanceof Error ? err.message : fail);
    }
  };

  return (
    <div className="zml-shell zml-admin-app">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Admin · Zoovio Market</p>
        <h2 className="zml-title">Arquitectura administrativa de Zoovio Market</h2>
        <p className="zml-muted">
          Controles de catálogo, vendedores, inventario, pedidos, promociones y auditoría. Sin acceso a datos clínicos de Zoovio Health.
          Pasarela Wompi: {gatewayConfigured ? 'configurada' : 'pendiente de configuración comercial'}.
        </p>
      </section>
      {error ? <p className="zml-status" role="alert">{error}</p> : null}
      {feedback ? <p className="zml-muted" role="status">{feedback}</p> : null}

      <nav className="zml-admin-nav" aria-label="Secciones administrativas de Zoovio Market">
        {SECTIONS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`zml-chip ${section === item.id ? 'is-active' : ''}`}
            aria-current={section === item.id ? 'page' : undefined}
            onClick={() => setSection(item.id)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {section === 'resumen' ? (
        <section className="zml-panel">
          <h3>Estadísticas comerciales</h3>
          {stats ? (
            <>
              <div className="zml-stat-grid">
                <article><strong>{stats.productsPublished}</strong><span>Productos publicados</span></article>
                <article><strong>{stats.providersApproved}</strong><span>Vendedores aprobados</span></article>
                <article><strong>{stats.ordersPaid}</strong><span>Pedidos pagados</span></article>
                <article><strong>{formatMarketCop(stats.salesCop)}</strong><span>Ventas registradas</span></article>
                <article><strong>{formatMarketCop(stats.commissionCop)}</strong><span>Comisiones</span></article>
                <article><strong>{stats.lowStockCount + stats.outOfStockCount}</strong><span>Alertas de inventario</span></article>
                <article><strong>{stats.returnsOpen}</strong><span>Devoluciones abiertas</span></article>
                <article><strong>{stats.promotionsActive}</strong><span>Promociones activas</span></article>
              </div>
              <h4>Rendimiento de proveedores</h4>
              <table className="zml-table">
                <thead><tr><th>Proveedor</th><th>Estado</th><th>Publicados</th><th>Pedidos</th><th>Ventas</th></tr></thead>
                <tbody>
                  {stats.providerPerformance.map((row) => (
                    <tr key={row.providerId}>
                      <td>{row.commercialName}</td>
                      <td>{MARKET_PROVIDER_STATUS_LABELS[row.status]}</td>
                      <td>{row.productsPublished}</td>
                      <td>{row.ordersCount}</td>
                      <td>{formatMarketCop(row.salesCop)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          ) : (
            <p className="zml-muted">Las estadísticas se calculan con los datos reales del store cuando el endpoint responde.</p>
          )}
        </section>
      ) : null}

      {section === 'proveedores' ? (
        <section className="zml-panel">
          <h3>Control de vendedores</h3>
          <table className="zml-table">
            <thead><tr><th>Comercio</th><th>Estado</th><th>Contacto</th><th>Decisión</th></tr></thead>
            <tbody>
              {providers.map((provider) => (
                <tr key={provider.id}>
                  <td>{provider.commercialName}<br /><span className="zml-muted">{provider.city} · NIT {provider.nit}</span></td>
                  <td>{MARKET_PROVIDER_STATUS_LABELS[provider.status]}</td>
                  <td>{provider.contactName}<br />{provider.contactEmail}</td>
                  <td>
                    <input
                      className="zml-input"
                      placeholder="Notas"
                      aria-label={`Notas para ${provider.commercialName}`}
                      value={notes[provider.id] || ''}
                      onChange={(event) => setNotes({ ...notes, [provider.id]: event.target.value })}
                    />
                    <div className="zml-actions">
                      {(['aprobado', 'observado', 'rechazado', 'suspendido'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          className="pp-btn alt"
                          onClick={() => run(
                            () => decideAdminMarketProvider(getIdToken, provider.id, status, notes[provider.id] || ''),
                            `Proveedor ${provider.commercialName}: ${status}`,
                            'No se pudo actualizar el proveedor.'
                          )}
                        >
                          {status === 'aprobado' ? 'Aprobar / verificar' : status === 'suspendido' ? 'Suspender' : status}
                        </button>
                      ))}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {section === 'productos' ? (
        <section className="zml-panel">
          <h3>Gestión y moderación de productos</h3>
          <table className="zml-table">
            <thead><tr><th>Producto</th><th>Proveedor</th><th>Estado</th><th>Acción</th></tr></thead>
            <tbody>
              {products.map((product) => (
                <tr key={product.id}>
                  <td>
                    {product.name}<br />
                    <span className="zml-muted">{product.brand} · {formatMarketCop(product.priceCop)} · stock {product.stock}</span>
                    <input
                      className="zml-input"
                      aria-label={`Nombre moderado de ${product.name}`}
                      defaultValue={product.name}
                      onBlur={(event) => {
                        const name = event.target.value.trim();
                        if (name && name !== product.name) {
                          void run(
                            () => moderateAdminMarketProduct(getIdToken, product.id, { name, publicationStatus: product.publicationStatus, featured: product.featured }),
                            'Producto moderado.',
                            'No se pudo editar el producto.'
                          );
                        }
                      }}
                    />
                  </td>
                  <td>{product.providerId}</td>
                  <td>{MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}</td>
                  <td className="zml-actions">
                    {([
                      ['publicado', 'Publicar'],
                      ['pausado', 'Pausar'],
                      ['rechazado', 'Rechazar'],
                      ['archivado', 'Archivar'],
                    ] as Array<[MarketPublicationStatus, string]>).map(([status, label]) => (
                      <button
                        key={status}
                        type="button"
                        className={status === 'publicado' ? 'pp-btn' : 'pp-btn alt'}
                        onClick={() => run(
                          () => decideAdminMarketProduct(getIdToken, product.id, status, status === 'publicado', notes[product.id] || label),
                          `Producto ${label.toLowerCase()}.`,
                          'No se pudo actualizar el producto.'
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {section === 'categorias' ? (
        <section className="zml-panel zml-form">
          <h3>Categorías y subcategorías</h3>
          <button type="button" className="pp-btn alt" onClick={() => run(
            async () => { await seedAdminMarketCategories(getIdToken); },
            'Categorías iniciales revisadas.',
            'No se pudieron crear las categorías iniciales.'
          )}>Crear categorías iniciales si el catálogo está vacío</button>
          <label>Nueva categoría<input className="zml-input" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} /></label>
          <label>Categoría padre
            <select className="zml-select" value={categoryParent} onChange={(event) => setCategoryParent(event.target.value)}>
              <option value="">Ninguna</option>
              {categories.filter((category) => !category.parentId).map((category) => (
                <option key={category.id} value={category.id}>{category.name}</option>
              ))}
            </select>
          </label>
          <button type="button" className="pp-btn" onClick={() => run(
            () => saveAdminMarketCategory(getIdToken, {
              name: categoryName,
              slug: slugifyMarketName(categoryName),
              parentId: categoryParent,
              sortOrder: categories.length + 1,
              active: true,
            }),
            'Categoría guardada.',
            'No se pudo guardar la categoría.'
          )}>Guardar categoría</button>
          <ul className="zml-admin-list">
            {categories.map((category) => (
              <li key={category.id}>
                <span>{category.parentId ? '↳ ' : ''}{category.name} ({category.active ? 'activa' : 'inactiva'})</span>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => run(
                    () => saveAdminMarketCategory(getIdToken, { ...category, active: !category.active }),
                    `Categoría ${category.active ? 'desactivada' : 'activada'}.`,
                    'No se pudo actualizar la categoría.'
                  )}
                >
                  {category.active ? 'Desactivar' : 'Activar'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {section === 'marcas' ? (
        <section className="zml-panel zml-form">
          <h3>Catálogo de marcas</h3>
          <label>Nueva marca<input className="zml-input" value={brandName} onChange={(event) => setBrandName(event.target.value)} /></label>
          <button type="button" className="pp-btn" onClick={() => run(
            async () => {
              await saveAdminMarketBrand(getIdToken, { name: brandName, slug: slugifyMarketName(brandName), active: true });
              setBrandName('');
            },
            'Marca guardada.',
            'No se pudo guardar la marca.'
          )}>Guardar marca</button>
          <ul className="zml-admin-list">
            {brands.map((brand) => (
              <li key={brand.id}>
                <span>{brand.name} ({brand.active ? 'activa' : 'inactiva'})</span>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => run(
                    () => saveAdminMarketBrand(getIdToken, { ...brand, active: !brand.active }),
                    `Marca ${brand.active ? 'desactivada' : 'activada'}.`,
                    'No se pudo actualizar la marca.'
                  )}
                >
                  {brand.active ? 'Desactivar' : 'Activar'}
                </button>
              </li>
            ))}
          </ul>
          {derivedBrands.length > 0 ? (
            <p className="zml-muted">Marcas detectadas en productos: {derivedBrands.join(', ')}</p>
          ) : null}
        </section>
      ) : null}

      {section === 'inventario' ? (
        <section className="zml-panel">
          <h3>Inventario y disponibilidad</h3>
          <p className="zml-muted">{lowStock.length} productos con stock bajo o agotado. Los ajustes quedan auditados.</p>
          <table className="zml-table">
            <thead><tr><th>Producto</th><th>Stock</th><th>Reservado</th><th>Estado</th><th>Ajuste</th></tr></thead>
            <tbody>
              {inventory.map((item) => (
                <tr key={item.productId}>
                  <td>{item.productName}<br /><span className="zml-muted">{item.providerId}</span></td>
                  <td>{item.stock}</td>
                  <td>{item.reservedStock}</td>
                  <td>{item.availability}</td>
                  <td className="zml-actions">
                    <input
                      className="zml-input"
                      inputMode="numeric"
                      aria-label={`Nuevo stock de ${item.productName}`}
                      value={stockDraft[item.productId] ?? String(item.stock)}
                      onChange={(event) => setStockDraft({ ...stockDraft, [item.productId]: event.target.value })}
                    />
                    <button
                      type="button"
                      className="pp-btn"
                      onClick={() => run(
                        () => adjustAdminMarketInventory(getIdToken, item.productId, Number(stockDraft[item.productId] ?? item.stock)),
                        'Inventario ajustado.',
                        'No se pudo ajustar el inventario.'
                      )}
                    >
                      Guardar
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}

      {section === 'pedidos' ? (
        <>
          <section className="zml-panel">
            <h3>Pedidos y subpedidos</h3>
            <table className="zml-table">
              <thead><tr><th>Pedido</th><th>Comprador</th><th>Estado</th><th>Total</th><th>Detalle</th></tr></thead>
              <tbody>
                {orders.map((order) => (
                  <tr key={order.id}>
                    <td>{order.id}</td>
                    <td>{order.buyerUid}</td>
                    <td>{order.status}</td>
                    <td>{formatMarketCop(order.totalCop)}</td>
                    <td>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={async () => {
                          try {
                            const detail = await fetchAdminMarketOrderDetail(getIdToken, order.id);
                            setSelectedOrder({ order: detail.order, suborders: detail.suborders });
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'No se pudo abrir el pedido.');
                          }
                        }}
                      >
                        Ver subpedidos
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {selectedOrder ? (
              <div className="zml-provider-block">
                <strong>{selectedOrder.order.id}</strong>
                {selectedOrder.suborders.map((suborder) => (
                  <p key={suborder.id} className="zml-muted">
                    Subpedido {suborder.id} · {suborder.providerId} · {suborder.status} · {formatMarketCop(suborder.totalCop)}
                  </p>
                ))}
              </div>
            ) : null}
          </section>

          <section className="zml-panel">
            <h3>Devoluciones</h3>
            <table className="zml-table">
              <thead><tr><th>Solicitud</th><th>Pedido</th><th>Estado</th><th>Motivo</th><th>Decisión</th></tr></thead>
              <tbody>
                {returns.map((item) => (
                  <tr key={item.id}>
                    <td>{item.id}</td>
                    <td>{item.orderId}</td>
                    <td>{MARKET_RETURN_STATUS_LABELS[item.status]}</td>
                    <td>{item.reason}</td>
                    <td className="zml-actions">
                      {(['aprobada', 'rechazada', 'reembolsada'] as const).map((status) => (
                        <button
                          key={status}
                          type="button"
                          className="pp-btn alt"
                          onClick={() => run(
                            () => decideAdminMarketReturn(getIdToken, item.id, status, notes[item.id] || status),
                            `Devolución ${status}.`,
                            'No se pudo actualizar la devolución.'
                          )}
                        >
                          {status}
                        </button>
                      ))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="zml-panel">
            <h3>Pagos, comisiones y liquidaciones</h3>
            <table className="zml-table">
              <thead><tr><th>Pago</th><th>Estado</th><th>Monto</th><th>Liquidación</th><th>Reembolso</th></tr></thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>{payment.reference}</td>
                    <td>{payment.status}</td>
                    <td>{formatMarketCop(payment.amountCop)}</td>
                    <td>{payment.settlementStatus}</td>
                    <td>
                      {payment.status === 'aprobado' ? (
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => run(
                            () => refundAdminMarketPayment(getIdToken, payment.id),
                            'Reembolso solicitado. No se ejecuta un cobro inverso sin confirmación de la pasarela.',
                            'No se pudo registrar el reembolso.'
                          )}
                        >
                          Solicitar reembolso
                        </button>
                      ) : (
                        payment.refundStatus || '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul>
              {settlements.map((item, index) => (
                <li key={`${String(item.suborderId)}-${index}`}>
                  Proveedor {String(item.providerId)} · Comisión {formatMarketCop(Number(item.commissionCop || 0))} · Pago {formatMarketCop(Number(item.providerPayoutCop || 0))}
                </li>
              ))}
            </ul>
          </section>
        </>
      ) : null}

      {section === 'promociones' ? (
        <section className="zml-panel zml-form">
          <h3>Promociones y descuentos</h3>
          <label>Código<input className="zml-input" value={promoCode} onChange={(event) => setPromoCode(event.target.value)} /></label>
          <label>Valor porcentual<input className="zml-input" inputMode="numeric" value={promoValue} onChange={(event) => setPromoValue(event.target.value)} /></label>
          <button type="button" className="pp-btn" onClick={() => run(
            async () => {
              await createAdminMarketPromotion(getIdToken, {
                code: promoCode,
                type: 'percent',
                value: Number(promoValue),
                minSubtotalCop: 0,
                active: true,
              });
              setPromoCode('');
            },
            'Promoción creada.',
            'No se pudo crear la promoción.'
          )}>Crear cupón</button>
          <ul className="zml-admin-list">
            {promotions.map((promotion) => (
              <li key={promotion.id}>
                <span>
                  {promotion.code} · {promotion.type} {promotion.value} · {promotion.active ? 'activa' : 'inactiva'} · {promotion.startsAtIso} → {promotion.endsAtIso}
                </span>
                <button
                  type="button"
                  className="pp-btn alt"
                  onClick={() => run(
                    () => updateAdminMarketPromotion(getIdToken, promotion.id, { active: !promotion.active }),
                    `Promoción ${promotion.active ? 'desactivada' : 'activada'}.`,
                    'No se pudo actualizar la promoción.'
                  )}
                >
                  {promotion.active ? 'Desactivar' : 'Activar'}
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {section === 'proteccion' ? (
        <section className="zml-panel">
          <h3>Protección comercial</h3>
          <p className="zml-muted">Alertas de picos de pedidos, precios irregulares, reportes repetidos e intentos anormales. Las acciones quedan en auditoría.</p>
          {alerts.length === 0 ? <p className="zml-muted">No hay alertas abiertas.</p> : (
            <table className="zml-table">
              <thead><tr><th>Tipo</th><th>Estado</th><th>Detalle</th><th>Acciones</th></tr></thead>
              <tbody>
                {alerts.map((alert) => (
                  <tr key={String(alert.id)}>
                    <td>{String(alert.kind)} · {String(alert.severity)}</td>
                    <td>{String(alert.status)}</td>
                    <td>{String(alert.details)}</td>
                    <td className="zml-actions">
                      {alert.status === 'abierta' ? (
                        <>
                          <button type="button" className="pp-btn alt" onClick={async () => {
                            if (demo) {
                              setAlerts((current) => current.map((item) => item.id === alert.id ? { ...item, status: 'resuelta' } : item));
                              return;
                            }
                            try {
                              await resolveAdminTrustAlert(getIdToken, String(alert.id), 'Resuelta por administración');
                              await reload();
                            } catch (err) {
                              setError(err instanceof Error ? err.message : 'No se pudo resolver la alerta.');
                            }
                          }}>Resolver alerta</button>
                          {alert.targetType === 'market_products' ? (
                            <button type="button" className="pp-btn alt" onClick={async () => {
                              if (demo) {
                                setFeedback('Producto demo pausado por protección comercial.');
                                return;
                              }
                              try {
                                await moderateAdminTrustTarget(getIdToken, { action: 'pausar_producto', targetId: String(alert.targetId), notes: 'Pausado por protección comercial' });
                                await reload();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'No se pudo pausar el producto.');
                              }
                            }}>Pausar producto</button>
                          ) : null}
                          {alert.providerId ? (
                            <button type="button" className="pp-btn alt" onClick={async () => {
                              if (demo) {
                                setFeedback('Proveedor demo suspendido por protección comercial.');
                                return;
                              }
                              try {
                                await moderateAdminTrustTarget(getIdToken, { action: 'suspender_proveedor', targetId: String(alert.providerId), notes: 'Suspendido por protección comercial' });
                                await reload();
                              } catch (err) {
                                setError(err instanceof Error ? err.message : 'No se pudo suspender el proveedor.');
                              }
                            }}>Suspender proveedor</button>
                          ) : null}
                        </>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      ) : null}

      {section === 'inteligencia' ? (
        <section className="zml-panel">
          <h3>Inteligencia comercial</h3>
          <p>Ticket promedio: {formatMarketCop(Number((analytics?.buyerBehavior as Record<string, unknown> | undefined)?.averageTicketCop || 0))}</p>
          <p>Compradores: {String((analytics?.buyerBehavior as Record<string, unknown> | undefined)?.buyers || 0)} · Recompra: {String((analytics?.buyerBehavior as Record<string, unknown> | undefined)?.repurchaseBuyers || 0)}</p>
          <h4>Productos más vendidos</h4>
          <ul>
            {(Array.isArray(analytics?.topProducts) ? analytics?.topProducts as Array<Record<string, unknown>> : []).map((item) => (
              <li key={String(item.productId)}>{String(item.name)} · {String(item.quantity)} und · {formatMarketCop(Number(item.revenueCop || 0))}</li>
            ))}
          </ul>
          <h4>Demanda por categoría</h4>
          <ul>
            {(Array.isArray(analytics?.demandByCategory) ? analytics?.demandByCategory as Array<Record<string, unknown>> : []).map((item) => (
              <li key={String(item.categoryId)}>{String(item.categoryId)} · {String(item.quantity)} und</li>
            ))}
          </ul>
          <h4>Bajo stock</h4>
          <ul>
            {(Array.isArray(analytics?.lowStock) ? analytics?.lowStock as Array<Record<string, unknown>> : []).map((item) => (
              <li key={String(item.productId)}>{String(item.name)} · stock {String(item.stock)}</li>
            ))}
          </ul>
          <h4>Rendimiento de proveedores</h4>
          <ul>
            {(Array.isArray(analytics?.providerPerformance) ? analytics?.providerPerformance as Array<Record<string, unknown>> : []).map((item) => (
              <li key={String(item.providerId)}>{String(item.commercialName)} · {String(item.paidSuborders)} pagados · {formatMarketCop(Number(item.merchandiseCop || 0))}</li>
            ))}
          </ul>
        </section>
      ) : null}

      {section === 'auditoria' ? (
        <section className="zml-panel">
          <h3>Auditoría de operaciones</h3>
          <div className="zml-filters">
            <input className="zml-input" placeholder="Buscar" aria-label="Buscar en auditoría" value={auditQuery} onChange={(event) => setAuditQuery(event.target.value)} />
            <input className="zml-input" placeholder="Acción" aria-label="Filtrar por acción" value={auditAction} onChange={(event) => setAuditAction(event.target.value)} />
            <select className="zml-select" aria-label="Filtrar por rol" value={auditRole} onChange={(event) => setAuditRole(event.target.value)}>
              <option value="">Todos los roles</option>
              <option value="admin">Admin</option>
              <option value="provider">Proveedor</option>
              <option value="buyer">Comprador</option>
              <option value="system">Sistema</option>
            </select>
            <button type="button" className="pp-btn" onClick={() => run(async () => undefined, 'Auditoría filtrada.', 'No se pudo filtrar la auditoría.')}>
              Filtrar
            </button>
          </div>
          <table className="zml-table">
            <thead><tr><th>Fecha</th><th>Rol</th><th>Acción</th><th>Objetivo</th><th>Detalle</th></tr></thead>
            <tbody>
              {logs.map((log) => (
                <tr key={log.id}>
                  <td>{log.createdAtIso}</td>
                  <td>{log.actorRole}</td>
                  <td>{log.action}</td>
                  <td>{log.targetType}/{log.targetId}</td>
                  <td>{log.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ) : null}
    </div>
  );
};
