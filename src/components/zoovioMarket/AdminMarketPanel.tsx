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
}

export const AdminMarketPanel: React.FC<AdminMarketPanelProps> = ({ getIdToken }) => {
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

  const reload = async () => {
    const [nextProviders, nextProducts, nextCategories, nextLogs, nextOrders, nextPayments, nextPromotions] = await Promise.all([
      fetchAdminMarketProviders(getIdToken),
      fetchAdminMarketProducts(getIdToken),
      fetchAdminMarketCategories(getIdToken),
      fetchAdminMarketAuditLogs(getIdToken),
      fetchAdminMarketOrders(getIdToken).catch(() => []),
      fetchAdminMarketPayments(getIdToken).catch(() => ({ payments: [], settlements: [], gateway: { configured: false } })),
      fetchAdminMarketPromotions(getIdToken).catch(() => []),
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
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar Zoovio Market Admin.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="zml-shell">
      <section className="zml-hero">
        <p className="zml-kicker">Zoovio Admin · Zoovio Market</p>
        <h2 className="zml-title">Proveedores, moderación, categorías y auditoría</h2>
        <p className="zml-muted">Supervisión de pedidos, pagos, comisiones, liquidaciones y auditoría. Pasarela Wompi: {gatewayConfigured ? 'configurada' : 'pendiente de configuración comercial'}.</p>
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
