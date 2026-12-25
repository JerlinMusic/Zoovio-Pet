import React, { useEffect, useState } from 'react';
import {
  decideAdminMarketProduct,
  decideAdminMarketProvider,
  fetchAdminMarketAuditLogs,
  fetchAdminMarketCategories,
  fetchAdminMarketOrders,
  fetchAdminMarketPayments,
  fetchAdminMarketProducts,
  fetchAdminMarketPromotions,
  fetchAdminMarketProviders,
  fetchAdminMarketAnalytics,
  fetchAdminTrustAlerts,
  moderateAdminTrustTarget,
  resolveAdminTrustAlert,
  saveAdminMarketCategory,
  seedAdminMarketCategories,
} from '../../market/marketApi.ts';
import {
  MARKET_PROVIDER_STATUS_LABELS,
  MARKET_PUBLICATION_STATUS_LABELS,
  type MarketAuditLogRecord,
  type MarketCategoryRecord,
  type MarketOrderRecord,
  type MarketPaymentRecord,
  type MarketProductRecord,
  type MarketPromotionRecord,
  type MarketProviderRecord,
} from '../../market/types.ts';
import { formatMarketCop } from '../../market/catalog.ts';
import { slugifyMarketName } from '../../market/validation.ts';
import './zoovio-market-live.css';

interface AdminMarketPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
  demo?: boolean;
}

export const AdminMarketPanel: React.FC<AdminMarketPanelProps> = ({ getIdToken, demo = false }) => {
  const [providers, setProviders] = useState<MarketProviderRecord[]>([]);
  const [products, setProducts] = useState<MarketProductRecord[]>([]);
  const [categories, setCategories] = useState<MarketCategoryRecord[]>([]);
  const [logs, setLogs] = useState<MarketAuditLogRecord[]>([]);
  const [orders, setOrders] = useState<MarketOrderRecord[]>([]);
  const [payments, setPayments] = useState<MarketPaymentRecord[]>([]);
  const [promotions, setPromotions] = useState<MarketPromotionRecord[]>([]);
  const [settlements, setSettlements] = useState<Array<Record<string, unknown>>>([]);
  const [gatewayConfigured, setGatewayConfigured] = useState(false);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [categoryName, setCategoryName] = useState('');
  const [categoryParent, setCategoryParent] = useState('');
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
    const [nextProviders, nextProducts, nextCategories, nextLogs, nextOrders, nextPayments, nextPromotions, nextAnalytics, nextAlerts] = await Promise.all([
      fetchAdminMarketProviders(getIdToken),
      fetchAdminMarketProducts(getIdToken),
      fetchAdminMarketCategories(getIdToken),
      fetchAdminMarketAuditLogs(getIdToken),
      fetchAdminMarketOrders(getIdToken).catch(() => []),
      fetchAdminMarketPayments(getIdToken).catch(() => ({ payments: [], settlements: [], gateway: { configured: false } })),
      fetchAdminMarketPromotions(getIdToken).catch(() => []),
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
    setAnalytics(nextAnalytics);
    setAlerts(nextAlerts);
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar Zoovio Market Admin.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="zml-shell">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Admin · Zoovio Market</p>
        <h2 className="zml-title">Proveedores, moderación, protección comercial e inteligencia</h2>
        <p className="zml-muted">Supervisión de pedidos, pagos, comisiones, liquidaciones, alertas y analítica. Pasarela Wompi: {gatewayConfigured ? 'configurada' : 'pendiente de configuración comercial'}.</p>
      </section>
      {error ? <p className="zml-status">{error}</p> : null}
      {feedback ? <p className="zml-muted">{feedback}</p> : null}

      <section className="zml-panel">
        <h3>Proveedores</h3>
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
                    value={notes[provider.id] || ''}
                    onChange={(event) => setNotes({ ...notes, [provider.id]: event.target.value })}
                  />
                  <div className="zml-actions">
                    {(['aprobado', 'observado', 'rechazado'] as const).map((status) => (
                      <button
                        key={status}
                        type="button"
                        className="pp-btn alt"
                        onClick={async () => {
                          try {
                            await decideAdminMarketProvider(getIdToken, provider.id, status, notes[provider.id] || '');
                            setFeedback(`Proveedor ${provider.commercialName}: ${status}`);
                            await reload();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'No se pudo actualizar el proveedor.');
                          }
                        }}
                      >
                        {status}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="zml-panel">
        <h3>Moderación de productos</h3>
        <table className="zml-table">
          <thead><tr><th>Producto</th><th>Proveedor</th><th>Estado</th><th>Acción</th></tr></thead>
          <tbody>
            {products.map((product) => (
              <tr key={product.id}>
                <td>{product.name}<br /><span className="zml-muted">{product.brand} · {product.priceCop} COP</span></td>
                <td>{product.providerId}</td>
                <td>{MARKET_PUBLICATION_STATUS_LABELS[product.publicationStatus]}</td>
                <td className="zml-actions">
                  <button type="button" className="pp-btn" onClick={async () => {
                    try {
                      await decideAdminMarketProduct(getIdToken, product.id, 'publicado', true, notes[product.id] || 'Publicado');
                      await reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo publicar.');
                    }
                  }}>Publicar</button>
                  <button type="button" className="pp-btn alt" onClick={async () => {
                    try {
                      await decideAdminMarketProduct(getIdToken, product.id, 'rechazado', false, notes[product.id] || 'Rechazado');
                      await reload();
                    } catch (err) {
                      setError(err instanceof Error ? err.message : 'No se pudo rechazar.');
                    }
                  }}>Rechazar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="zml-panel zml-form">
        <h3>Categorías</h3>
        <button type="button" className="pp-btn alt" onClick={async () => {
          try {
            await seedAdminMarketCategories(getIdToken);
            await reload();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudieron crear las categorías iniciales.');
          }
        }}>Crear categorías iniciales si el catálogo está vacío</button>
        <label>Nueva categoría<input className="zml-input" value={categoryName} onChange={(event) => setCategoryName(event.target.value)} /></label>
        <label>Categoría padre
          <select className="zml-select" value={categoryParent} onChange={(event) => setCategoryParent(event.target.value)}>
            <option value="">Ninguna</option>
            {categories.filter((category) => !category.parentId).map((category) => (
              <option key={category.id} value={category.id}>{category.name}</option>
            ))}
          </select>
        </label>
        <button type="button" className="pp-btn" onClick={async () => {
          try {
            await saveAdminMarketCategory(getIdToken, {
              name: categoryName,
              slug: slugifyMarketName(categoryName),
              parentId: categoryParent,
              sortOrder: categories.length + 1,
              active: true,
            });
            setCategoryName('');
            await reload();
          } catch (err) {
            setError(err instanceof Error ? err.message : 'No se pudo guardar la categoría.');
          }
        }}>Guardar categoría</button>
        <ul>
          {categories.map((category) => (
            <li key={category.id}>{category.parentId ? '↳ ' : ''}{category.name} ({category.active ? 'activa' : 'inactiva'})</li>
          ))}
        </ul>
      </section>

      <section className="zml-panel">
        <h3>Pedidos</h3>
        <table className="zml-table">
          <thead><tr><th>Pedido</th><th>Comprador</th><th>Estado</th><th>Total</th></tr></thead>
          <tbody>
            {orders.map((order) => (
              <tr key={order.id}>
                <td>{order.id}</td>
                <td>{order.buyerUid}</td>
                <td>{order.status}</td>
                <td>{formatMarketCop(order.totalCop)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="zml-panel">
        <h3>Pagos, comisiones y liquidaciones</h3>
        <table className="zml-table">
          <thead><tr><th>Pago</th><th>Estado</th><th>Monto</th><th>Liquidación</th></tr></thead>
          <tbody>
            {payments.map((payment) => (
              <tr key={payment.id}>
                <td>{payment.reference}</td>
                <td>{payment.status}</td>
                <td>{formatMarketCop(payment.amountCop)}</td>
                <td>{payment.settlementStatus}</td>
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

      <section className="zml-panel">
        <h3>Promociones</h3>
        <ul>
          {promotions.map((promotion) => (
            <li key={promotion.id}>{promotion.code} · {promotion.type} {promotion.value} · {promotion.active ? 'activa' : 'inactiva'}</li>
          ))}
        </ul>
      </section>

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

      <section className="zml-panel">
        <h3>Auditoría</h3>
        <table className="zml-table">
          <thead><tr><th>Fecha</th><th>Acción</th><th>Objetivo</th><th>Detalle</th></tr></thead>
          <tbody>
            {logs.map((log) => (
              <tr key={log.id}>
                <td>{log.createdAtIso}</td>
                <td>{log.action}</td>
                <td>{log.targetType}/{log.targetId}</td>
                <td>{log.details}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  );
};
