import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  MapPin,
  PackageCheck,
  Phone,
  Receipt,
  RefreshCw,
  Search,
  ShoppingBag,
  Truck,
} from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import { updateProviderSuborder } from '../../market/marketApi.ts';
import {
  MARKET_CARRIER_LABELS,
  MARKET_CARRIERS,
  type MarketCarrierId,
  type MarketOrderRecord,
  type MarketShipmentRecord,
} from '../../market/types.ts';
import { buildOrderTimeline, orderStatusLabel, shipmentStatusLabel } from '../../lib/orderTracking.ts';

type OrderFilter = 'all' | 'pendiente_pago' | 'pagado' | 'preparando' | 'enviado' | 'entregado' | 'cancelado';

export interface StoreOrdersHistoryPanelProps {
  suborders: MarketOrderRecord[];
  shipments: MarketShipmentRecord[];
  salesStats: {
    ordersCount: number;
    paidCount: number;
    merchandiseCop: number;
    commissionCop: number;
    payoutCop: number;
    pendingCount: number;
  };
  defaultCarrier: MarketCarrierId;
  getIdToken: () => Promise<string | undefined | null>;
  onRefresh: () => Promise<void>;
  onOpenInvoices: () => void;
  lastSyncedIso: string;
}

function formatDateTime(iso: string): string {
  if (!iso) return 'Fecha no disponible';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatTimeOnly(iso: string): string {
  if (!iso) return 'Sin sincronizar';
  try {
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

const PAYMENT_STATUS_LABEL: Record<string, string> = {
  pendiente_configuracion: 'Pendiente de pago',
  iniciado: 'Pago iniciado',
  aprobado: 'Pago aprobado',
  rechazado: 'Pago rechazado',
  reembolsado: 'Reembolsado',
  fallido: 'Pago fallido',
};

export const StoreOrdersHistoryPanel: React.FC<StoreOrdersHistoryPanelProps> = ({
  suborders,
  shipments,
  salesStats,
  defaultCarrier,
  getIdToken,
  onRefresh,
  onOpenInvoices,
  lastSyncedIso,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<OrderFilter>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState<Record<string, { carrier: string; trackingCode: string }>>({});
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [autoSync, setAutoSync] = useState(true);
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'error'; text: string } | null>(null);

  useEffect(() => {
    if (!autoSync) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== 'visible') return;
      if (updatingId) return;
      void onRefresh();
    }, 30000);
    return () => window.clearInterval(timer);
  }, [autoSync, onRefresh, updatingId]);

  const shipmentsBySuborder = useMemo(() => {
    const map = new Map<string, MarketShipmentRecord>();
    for (const sh of shipments) map.set(sh.suborderId, sh);
    return map;
  }, [shipments]);

  const counts = useMemo(() => {
    const map: Record<OrderFilter, number> = {
      all: suborders.length,
      pendiente_pago: 0,
      pagado: 0,
      preparando: 0,
      enviado: 0,
      entregado: 0,
      cancelado: 0,
    };
    for (const order of suborders) {
      const st = String(order.status) as OrderFilter;
      if (st in map) map[st] += 1;
    }
    return map;
  }, [suborders]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('es');
    return [...suborders]
      .filter((order) => {
        if (filter !== 'all' && order.status !== filter) return false;
        if (!q) return true;
        const sh = shipmentsBySuborder.get(order.id);
        const haystack = [
          order.id,
          order.parentOrderId,
          order.shippingCity,
          order.shippingAddress,
          order.shippingPhone,
          order.couponCode,
          order.status,
          sh?.carrier || '',
          sh?.trackingCode || '',
          ...order.items.map((item) => `${item.name} ${item.brand}`),
        ]
          .join(' ')
          .toLocaleLowerCase('es');
        return haystack.includes(q);
      })
      .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));
  }, [suborders, filter, query, shipmentsBySuborder]);

  const handleManualRefresh = async () => {
    setSyncing(true);
    setFeedback(null);
    try {
      await onRefresh();
      setFeedback({ tone: 'ok', text: 'Historial de pedidos actualizado.' });
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el historial.',
      });
    } finally {
      setSyncing(false);
    }
  };

  const handleStatusUpdate = async (
    suborder: MarketOrderRecord,
    nextStatus: 'preparando' | 'enviado' | 'entregado'
  ) => {
    const existingShipment = shipmentsBySuborder.get(suborder.id);
    const draft = trackingDraft[suborder.id] || {
      carrier: existingShipment?.carrier || defaultCarrier,
      trackingCode: existingShipment?.trackingCode || '',
    };
    const trackingCode = draft.trackingCode.trim() || existingShipment?.trackingCode || '';
    if (nextStatus === 'enviado' && !trackingCode) {
      setFeedback({
        tone: 'error',
        text: 'Ingresa el número de guía antes de marcar el pedido como enviado.',
      });
      return;
    }

    setUpdatingId(suborder.id);
    setFeedback(null);
    try {
      await updateProviderSuborder(getIdToken, suborder.id, {
        status: nextStatus,
        carrier: draft.carrier || defaultCarrier,
        trackingCode,
      });
      setFeedback({
        tone: 'ok',
        text: `Pedido ${suborder.id} actualizado a «${orderStatusLabel(nextStatus)}».`,
      });
      await onRefresh();
    } catch (err) {
      setFeedback({
        tone: 'error',
        text: err instanceof Error ? err.message : 'No se pudo actualizar el pedido.',
      });
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="zml-section-stack">
      <section className="zml-store-kpi-grid" aria-label="Resumen del historial de compras y pedidos">
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Compras registradas</span>
          <strong className="zml-kpi-value">{salesStats.ordersCount}</strong>
          <span className="zml-kpi-sub">{counts.entregado} entregadas</span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Pagados</span>
          <strong className="zml-kpi-value">{salesStats.paidCount}</strong>
          <span className="zml-kpi-sub">{counts.pendiente_pago} pendientes de pago</span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">En despacho</span>
          <strong className="zml-kpi-value">{counts.preparando + counts.enviado}</strong>
          <span className="zml-kpi-sub">
            {counts.preparando} preparando · {counts.enviado} enviados
          </span>
        </article>
        <article className="zml-store-kpi-card">
          <span className="zml-kpi-label">Liquidación estimada</span>
          <strong className="zml-kpi-value">{formatMarketCop(salesStats.payoutCop)}</strong>
          <span className="zml-kpi-sub">Ventas netas: {formatMarketCop(salesStats.merchandiseCop)}</span>
        </article>
      </section>

      {feedback ? (
        <div
          className={`zml-feedback ${feedback.tone === 'error' ? 'is-error' : 'is-ok'}`}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
        >
          {feedback.tone === 'error' ? <AlertTriangle size={16} aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
          <span>{feedback.text}</span>
        </div>
      ) : null}

      <section className="zml-panel">
        <div className="zml-section-head">
          <div>
            <h2>Historial detallado de compras y pedidos</h2>
            <p className="zml-muted">
              Consulta cada compra realizada por propietarios en tu tienda, su desglose económico, datos de envío y estado de despacho.
            </p>
          </div>
          <div className="zml-live-controls">
            <span className={`zml-live-badge${autoSync ? ' is-on' : ''}`}>
              <span className="zml-live-dot" aria-hidden="true" />
              {autoSync ? 'En vivo' : 'Manual'} · {formatTimeOnly(lastSyncedIso)}
            </span>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setAutoSync((prev) => !prev)}
              aria-pressed={autoSync}
            >
              {autoSync ? 'Pausar auto' : 'Activar auto'}
            </button>
            <button
              type="button"
              className="pp-btn alt"
              disabled={syncing}
              onClick={() => void handleManualRefresh()}
            >
              <RefreshCw size={15} aria-hidden="true" className={syncing ? 'petbot-spin' : undefined} />
              {syncing ? 'Actualizando…' : 'Actualizar'}
            </button>
          </div>
        </div>

        <div className="zml-toolbar">
          <div className="zml-search-wrap">
            <Search size={15} aria-hidden="true" />
            <input
              type="search"
              className="zml-input"
              aria-label="Buscar pedidos e historial de compras"
              placeholder="Buscar por pedido, producto, ciudad, teléfono o número de guía…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="zml-chip-row" role="group" aria-label="Filtrar pedidos por estado">
          {([
            ['all', `Todos (${counts.all})`],
            ['pendiente_pago', `Pendiente pago (${counts.pendiente_pago})`],
            ['pagado', `Pagado (${counts.pagado})`],
            ['preparando', `Preparando (${counts.preparando})`],
            ['enviado', `Enviado (${counts.enviado})`],
            ['entregado', `Entregado (${counts.entregado})`],
            ['cancelado', `Cancelado (${counts.cancelado})`],
          ] as Array<[OrderFilter, string]>).map(([id, label]) => (
            <button
              key={id}
              type="button"
              aria-pressed={filter === id}
              className={`zml-filter-chip${filter === id ? ' is-active' : ''}`}
              onClick={() => setFilter(id)}
            >
              {label}
            </button>
          ))}
        </div>

        {suborders.length === 0 ? (
          <div className="zml-empty">
            <ShoppingBag size={22} aria-hidden="true" />
            <p>Aún no hay compras ni subpedidos registrados en tu tienda.</p>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="zml-empty">
            <p>No hay pedidos que coincidan con tu búsqueda o filtro.</p>
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => {
                setQuery('');
                setFilter('all');
              }}
            >
              Mostrar todos
            </button>
          </div>
        ) : (
          <div className="zml-order-history-list">
            {filteredOrders.map((suborder) => {
              const shipment = shipmentsBySuborder.get(suborder.id);
              const isOpen = expandedId === suborder.id;
              const unitsCount = suborder.items.reduce((sum, item) => sum + item.quantity, 0);
              const timeline = buildOrderTimeline(
                String(suborder.status),
                shipment ? [String(shipment.status)] : []
              );
              const draft = trackingDraft[suborder.id] || {
                carrier: shipment?.carrier || defaultCarrier,
                trackingCode: shipment?.trackingCode || '',
              };
              const isUpdating = updatingId === suborder.id;

              return (
                <article key={suborder.id} className={`zml-order-card${isOpen ? ' is-expanded' : ''}`}>
                  <div className="zml-order-card-head">
                    <div className="zml-order-card-main">
                      <div className="zml-order-id-row">
                        <strong className="zml-num">Pedido #{suborder.id}</strong>
                        <span className={`zml-status-pill is-order-${suborder.status}`}>
                          {orderStatusLabel(String(suborder.status))}
                        </span>
                        {suborder.paymentStatus ? (
                          <span className="zml-store-meta-chip">
                            {PAYMENT_STATUS_LABEL[suborder.paymentStatus] || suborder.paymentStatus}
                          </span>
                        ) : null}
                      </div>
                      <p className="zml-muted zml-order-summary-line">
                        {formatDateTime(suborder.createdAtIso)} · {unitsCount}{' '}
                        {unitsCount === 1 ? 'unidad' : 'unidades'} ({suborder.items.length}{' '}
                        {suborder.items.length === 1 ? 'referencia' : 'referencias'})
                        {suborder.shippingCity ? ` · ${suborder.shippingCity}` : ''}
                      </p>
                      <p className="zml-order-items-preview">
                        {suborder.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')}
                      </p>
                    </div>

                    <div className="zml-order-card-right">
                      <strong className="zml-price zml-num">{formatMarketCop(suborder.totalCop)}</strong>
                      <span className="zml-muted">
                        Pago neto: {formatMarketCop(suborder.providerPayoutCop)}
                      </span>
                      <button
                        type="button"
                        className="pp-btn alt zml-btn-xs"
                        aria-expanded={isOpen}
                        onClick={() => setExpandedId(isOpen ? null : suborder.id)}
                      >
                        {isOpen ? (
                          <>
                            <ChevronUp size={15} aria-hidden="true" />
                            Ocultar detalle
                          </>
                        ) : (
                          <>
                            <ChevronDown size={15} aria-hidden="true" />
                            Ver detalle
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isOpen ? (
                    <div className="zml-order-detail">
                      <div className="zml-order-detail-grid">
                        <div className="zml-detail-block">
                          <h3>
                            <PackageCheck size={15} aria-hidden="true" /> Productos incluidos
                          </h3>
                          <div className="zml-table-wrap">
                            <table className="zml-table zml-table-compact">
                              <thead>
                                <tr>
                                  <th>Producto</th>
                                  <th>Cant.</th>
                                  <th>Precio unit.</th>
                                  <th>Subtotal</th>
                                </tr>
                              </thead>
                              <tbody>
                                {suborder.items.map((item) => (
                                  <tr key={`${suborder.id}-${item.productId}`}>
                                    <td>
                                      <strong>{item.name}</strong>
                                      {item.brand ? (
                                        <>
                                          <br />
                                          <span className="zml-muted">{item.brand}</span>
                                        </>
                                      ) : null}
                                    </td>
                                    <td className="zml-num">{item.quantity}</td>
                                    <td className="zml-num">{formatMarketCop(item.unitPriceCop)}</td>
                                    <td className="zml-num">
                                      <strong>{formatMarketCop(item.lineTotalCop)}</strong>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <div className="zml-detail-block">
                          <h3>
                            <Receipt size={15} aria-hidden="true" /> Desglose económico
                          </h3>
                          <dl className="zml-breakdown-list">
                            <div>
                              <dt>Subtotal mercancía</dt>
                              <dd className="zml-num">{formatMarketCop(suborder.merchandiseSubtotalCop)}</dd>
                            </div>
                            {suborder.discountCop > 0 ? (
                              <div>
                                <dt>Descuento {suborder.couponCode ? `(${suborder.couponCode})` : ''}</dt>
                                <dd className="zml-num">−{formatMarketCop(suborder.discountCop)}</dd>
                              </div>
                            ) : null}
                            <div>
                              <dt>Envío</dt>
                              <dd className="zml-num">{formatMarketCop(suborder.shippingCop)}</dd>
                            </div>
                            <div className="is-total">
                              <dt>Total del pedido</dt>
                              <dd className="zml-num">{formatMarketCop(suborder.totalCop)}</dd>
                            </div>
                            <div>
                              <dt>Comisión Zoovio ({(suborder.commissionBps / 100).toFixed(1)}%)</dt>
                              <dd className="zml-num">−{formatMarketCop(suborder.commissionCop)}</dd>
                            </div>
                            <div className="is-payout">
                              <dt>Liquidación tienda</dt>
                              <dd className="zml-num">{formatMarketCop(suborder.providerPayoutCop)}</dd>
                            </div>
                          </dl>
                          {suborder.parentOrderId ? (
                            <p className="zml-muted zml-num">Orden general: {suborder.parentOrderId}</p>
                          ) : null}
                          <div className="zml-actions">
                            <button
                              type="button"
                              className="pp-btn alt zml-btn-xs"
                              onClick={onOpenInvoices}
                            >
                              <Receipt size={14} aria-hidden="true" />
                              Ir a Facturas digitales
                            </button>
                          </div>
                        </div>
                      </div>

                      <div className="zml-order-detail-grid">
                        <div className="zml-detail-block">
                          <h3>
                            <MapPin size={15} aria-hidden="true" /> Datos de entrega
                          </h3>
                          <p>
                            <strong>Ciudad:</strong> {suborder.shippingCity || 'No especificada'}
                          </p>
                          <p>
                            <strong>Dirección:</strong> {suborder.shippingAddress || 'No especificada'}
                          </p>
                          <p>
                            <Phone size={13} aria-hidden="true" className="inline-icon" />{' '}
                            <strong>Teléfono:</strong> {suborder.shippingPhone || 'No registrado'}
                          </p>
                          <p className="zml-muted">
                            Estado de envío:{' '}
                            <strong>{shipment ? shipmentStatusLabel(String(shipment.status)) : 'Pendiente'}</strong>
                            {shipment?.carrier ? ` · ${MARKET_CARRIER_LABELS[shipment.carrier as MarketCarrierId] || shipment.carrier}` : ''}
                            {shipment?.trackingCode ? ` · Guía ${shipment.trackingCode}` : ''}
                          </p>
                        </div>

                        <div className="zml-detail-block">
                          <h3>
                            <Truck size={15} aria-hidden="true" /> Seguimiento y gestión
                          </h3>
                          <ol className="zml-order-timeline" aria-label={`Progreso del pedido ${suborder.id}`}>
                            {timeline.map((step) => (
                              <li key={step.id} data-state={step.state}>
                                {step.state === 'done' ? '✓ ' : step.state === 'alert' ? '⚠ ' : ''}
                                {step.label}
                              </li>
                            ))}
                          </ol>

                          {suborder.status !== 'cancelado' ? (
                            <div className="zml-order-controls">
                              <select
                                className="zml-select"
                                aria-label={`Transportadora ${suborder.id}`}
                                value={draft.carrier}
                                disabled={isUpdating}
                                onChange={(e) =>
                                  setTrackingDraft((current) => ({
                                    ...current,
                                    [suborder.id]: {
                                      carrier: e.target.value,
                                      trackingCode: draft.trackingCode,
                                    },
                                  }))
                                }
                              >
                                {MARKET_CARRIERS.map((carrier) => (
                                  <option key={carrier} value={carrier}>
                                    {MARKET_CARRIER_LABELS[carrier]}
                                  </option>
                                ))}
                              </select>
                              <input
                                className="zml-input"
                                aria-label={`Guía ${suborder.id}`}
                                placeholder="Número de guía"
                                value={draft.trackingCode}
                                disabled={isUpdating}
                                onChange={(e) =>
                                  setTrackingDraft((current) => ({
                                    ...current,
                                    [suborder.id]: {
                                      carrier: draft.carrier,
                                      trackingCode: e.target.value,
                                    },
                                  }))
                                }
                              />
                              <div className="zml-actions">
                                {(['preparando', 'enviado', 'entregado'] as const).map((status) => (
                                  <button
                                    key={status}
                                    type="button"
                                    className={`pp-btn ${suborder.status === status ? '' : 'alt'} zml-btn-xs`}
                                    disabled={isUpdating}
                                    onClick={() => void handleStatusUpdate(suborder, status)}
                                  >
                                    {isUpdating ? 'Guardando…' : orderStatusLabel(status)}
                                  </button>
                                ))}
                              </div>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
