import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, MapPin, PackageCheck, Receipt, Search, ShoppingBag, Truck } from 'lucide-react';
import { formatMarketCop } from '../../market/catalog.ts';
import {
  applyMarketCoupon,
  cancelBuyerMarketOrder,
  checkoutMarketCart,
  fetchBuyerMarketOrders,
  fetchMarketCart,
  initMarketPayment,
  requestBuyerMarketReturn,
  updateMarketCartItem,
  type MarketOrderBundle,
} from '../../market/marketApi.ts';
import type { MarketCartQuote, MarketProductRecord } from '../../market/types.ts';
import { buildOrderTimeline, orderStatusLabel, shipmentStatusLabel } from '../../lib/orderTracking.ts';

type OwnerOrderFilter =
  | 'all'
  | 'pendiente_pago'
  | 'pagado'
  | 'en_preparacion'
  | 'parcialmente_enviado'
  | 'completado'
  | 'cancelado';

function formatOrderDate(iso: string): string {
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

interface MarketLiveCartPanelProps {
  getIdToken?: () => Promise<string | undefined | null>;
  demoCommerce?: boolean;
  demoProducts?: MarketProductRecord[];
  demoProviderNames?: Record<string, string>;
  demoItems?: Array<{ productId: string; quantity: number }>;
  onDemoAdd?: (productId: string) => void;
  onStatusMessage?: (msg: string) => void;
  requestedView?: 'carrito' | 'checkout' | 'pedidos';
}

interface DemoCartItem {
  productId: string;
  quantity: number;
}

export const MarketLiveCartPanel: React.FC<MarketLiveCartPanelProps> = ({
  getIdToken,
  demoCommerce = false,
  demoProducts = [],
  demoProviderNames = {},
  demoItems: controlledDemoItems,
  onDemoAdd,
  onStatusMessage,
  requestedView,
}) => {
  const [quote, setQuote] = useState<MarketCartQuote | null>(null);
  const [orders, setOrders] = useState<MarketOrderBundle[]>([]);
  const [coupon, setCoupon] = useState('');
  const [view, setView] = useState<'carrito' | 'checkout' | 'pedidos'>(requestedView || 'carrito');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [shippingAddress, setShippingAddress] = useState('Calle 10 # 20-30');
  const [shippingCity, setShippingCity] = useState('Bogotá');
  const [shippingPhone, setShippingPhone] = useState('3001234567');
  const [internalDemoItems, setInternalDemoItems] = useState<DemoCartItem[]>([]);
  const demoItems = controlledDemoItems ?? internalDemoItems;
  const [demoOrder, setDemoOrder] = useState<MarketCartQuote | null>(null);
  const [orderQuery, setOrderQuery] = useState('');
  const [orderFilter, setOrderFilter] = useState<OwnerOrderFilter>('all');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);
  const idempotencyKey = useMemo(() => `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, [view]);

  const ownerOrderCounts = useMemo(() => {
    const map: Record<OwnerOrderFilter, number> = {
      all: orders.length,
      pendiente_pago: 0,
      pagado: 0,
      en_preparacion: 0,
      parcialmente_enviado: 0,
      completado: 0,
      cancelado: 0,
    };
    for (const bundle of orders) {
      const st = String(bundle.order.status) as OwnerOrderFilter;
      if (st in map) map[st] += 1;
    }
    return map;
  }, [orders]);

  const filteredOwnerOrders = useMemo(() => {
    const q = orderQuery.trim().toLocaleLowerCase('es');
    return [...orders]
      .filter((bundle) => {
        if (orderFilter !== 'all' && String(bundle.order.status) !== orderFilter) return false;
        if (!q) return true;
        const haystack = [
          bundle.order.id,
          bundle.order.shippingCity,
          bundle.order.shippingAddress,
          bundle.order.couponCode,
          ...bundle.suborders.flatMap((s) => s.items.map((item) => `${item.name} ${item.brand}`)),
          ...bundle.shipments.map((s) => `${s.carrier || ''} ${s.trackingCode || ''}`),
        ]
          .join(' ')
          .toLocaleLowerCase('es');
        return haystack.includes(q);
      })
      .sort((a, b) => (b.order.createdAtIso || '').localeCompare(a.order.createdAtIso || ''));
  }, [orders, orderFilter, orderQuery]);

  const reload = async () => {
    if (demoCommerce) {
      const providers = new Map<string, MarketCartQuote['providers'][number]>();
      for (const item of demoItems) {
        const product = demoProducts.find((entry) => entry.id === item.productId);
        if (!product) continue;
        const current = providers.get(product.providerId) || {
          providerId: product.providerId,
          commercialName: demoProviderNames[product.providerId] || 'Proveedor',
          items: [],
          subtotalCop: 0,
          discountCop: 0,
          shippingCop: 0,
          totalCop: 0,
        };
        const lineTotalCop = product.priceCop * item.quantity;
        current.items.push({
          productId: product.id,
          providerId: product.providerId,
          name: product.name,
          brand: product.brand,
          quantity: item.quantity,
          unitPriceCop: product.priceCop,
          lineTotalCop,
        });
        current.subtotalCop += lineTotalCop;
        providers.set(product.providerId, current);
      }
      const grouped = [...providers.values()].map((provider) => {
        const shippingCop = provider.subtotalCop >= 150000 ? 0 : provider.subtotalCop > 0 ? 8900 : 0;
        return { ...provider, shippingCop, totalCop: provider.subtotalCop + shippingCop };
      });
      const merchandiseSubtotalCop = grouped.reduce((sum, provider) => sum + provider.subtotalCop, 0);
      const couponApplied = coupon.toUpperCase() === 'ZOOVIO10' && merchandiseSubtotalCop >= 50000;
      const discountCop = couponApplied ? Math.round(merchandiseSubtotalCop * 0.1) : 0;
      const priced = grouped.map((provider) => {
        const share = merchandiseSubtotalCop > 0 ? Math.round((discountCop * provider.subtotalCop) / merchandiseSubtotalCop) : 0;
        const net = Math.max(0, provider.subtotalCop - share);
        const shippingCop = net >= 150000 ? 0 : net > 0 ? 8900 : 0;
        return { ...provider, discountCop: share, shippingCop, totalCop: net + shippingCop };
      });
      const shippingCop = priced.reduce((sum, provider) => sum + provider.shippingCop, 0);
      setQuote({
        buyerUid: 'demo',
        couponCode: coupon,
        couponApplied,
        couponMessage: couponApplied ? 'Cupón ZOOVIO10 aplicado.' : coupon ? 'Este cupón requiere ZOOVIO10 y mínimo $50.000.' : '',
        providers: priced,
        merchandiseSubtotalCop,
        discountCop,
        shippingCop,
        totalCop: Math.max(0, merchandiseSubtotalCop - discountCop) + shippingCop,
        currency: 'COP',
      });
      return;
    }
    if (!getIdToken) return;
    const [cartPayload, nextOrders] = await Promise.all([
      fetchMarketCart(getIdToken),
      fetchBuyerMarketOrders(getIdToken).catch(() => []),
    ]);
    setQuote(cartPayload.quote);
    setOrders(nextOrders);
    if (cartPayload.quoteError) setError(cartPayload.quoteError);
  };

  useEffect(() => {
    reload().catch((err: unknown) => setError(err instanceof Error ? err.message : 'No se pudo cargar el carrito.'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [demoItems, demoCommerce]);

  useEffect(() => {
    if (requestedView) setView(requestedView);
  }, [requestedView]);

  const addDemoProduct = (productId: string) => {
    if (onDemoAdd) {
      onDemoAdd(productId);
      return;
    }
    setInternalDemoItems((current) => {
      const existing = current.find((item) => item.productId === productId);
      if (existing) return current.map((item) => (item.productId === productId ? { ...item, quantity: item.quantity + 1 } : item));
      return [...current, { productId, quantity: 1 }];
    });
  };

  return (
    <section className="zml-panel" aria-label="Carrito multivendedor">
      <div className="zml-chip-row">
        {(['carrito', 'checkout', 'pedidos'] as const).map((item) => (
          <button key={item} type="button" className={`zml-chip ${view === item ? 'is-active' : ''}`} onClick={() => setView(item)}>
            {item === 'carrito' ? 'Carrito' : item === 'checkout' ? 'Checkout' : 'Mis pedidos'}
          </button>
        ))}
      </div>
      {error ? <p className="zml-status" role="alert">{error}</p> : null}
      {notice ? <p className="zml-muted" role="status">{notice}</p> : null}

      {demoCommerce && view === 'carrito' ? (
        <div className="zml-actions">
          {demoProducts.map((product) => (
            <button key={product.id} type="button" className="pp-btn alt" onClick={() => addDemoProduct(product.id)}>
              Añadir {product.name}
            </button>
          ))}
        </div>
      ) : null}

      {view === 'carrito' ? (
        <>
          <h3>Carrito multivendedor</h3>
          {!quote || quote.providers.length === 0 ? (
            <p className="zml-muted">Tu carrito oficial está vacío. Agrega productos de uno o varios proveedores.</p>
          ) : (
            quote.providers.map((provider) => (
              <article key={provider.providerId} className="zml-provider-block">
                <h4>{provider.commercialName}</h4>
                {provider.items.map((item) => (
                  <div key={item.productId} className="zml-cart-line">
                    <span>{item.name} · {item.quantity} × {formatMarketCop(item.unitPriceCop)}</span>
                    <strong>{formatMarketCop(item.lineTotalCop)}</strong>
                    {!demoCommerce ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={async () => {
                          try {
                            await updateMarketCartItem(getIdToken, item.productId, item.quantity - 1);
                            await reload();
                          } catch (err) {
                            setError(err instanceof Error ? err.message : 'No se pudo actualizar el carrito.');
                          }
                        }}
                      >
                        Quitar
                      </button>
                    ) : null}
                  </div>
                ))}
                <p className="zml-muted">Subtotal {formatMarketCop(provider.subtotalCop)} · Envío {formatMarketCop(provider.shippingCop)}</p>
              </article>
            ))
          )}
          <div className="zml-toolbar">
            <input className="zml-input" value={coupon} onChange={(event) => setCoupon(event.target.value)} placeholder="Cupón ZOOVIO10" aria-label="Cupón" />
            <button
              type="button"
              className="pp-btn alt"
              onClick={async () => {
                if (demoCommerce) {
                  await reload();
                  return;
                }
                try {
                  const result = await applyMarketCoupon(getIdToken, coupon);
                  setQuote(result.quote);
                  setNotice(result.quote.couponMessage);
                } catch (err) {
                  setError(err instanceof Error ? err.message : 'No se pudo aplicar el cupón.');
                }
              }}
            >
              Aplicar cupón
            </button>
          </div>
          {quote ? (
            <p className="zml-price zml-cart-total">
              Subtotal {formatMarketCop(quote.merchandiseSubtotalCop)} · Descuento {formatMarketCop(quote.discountCop)} · Envíos {formatMarketCop(quote.shippingCop)} · Total {formatMarketCop(quote.totalCop)}
            </p>
          ) : null}
        </>
      ) : null}

      {view === 'checkout' ? (
        <form
          className="zml-form"
          onSubmit={async (event) => {
            event.preventDefault();
            setBusy(true);
            setError('');
            try {
              if (demoCommerce) {
                setDemoOrder(quote);
                setNotice('Pedido registrado con subpedidos por proveedor. El cobro en línea permanece pendiente de activación comercial.');
                setView('pedidos');
                return;
              }
              const created = await checkoutMarketCart(getIdToken, {
                idempotencyKey,
                shippingAddress,
                shippingCity,
                shippingPhone,
                clientTotalCop: quote?.totalCop,
              });
              const payment = await initMarketPayment(getIdToken, created.order.id, created.order.totalCop);
              setNotice(payment.checkout.message);
              onStatusMessage?.(payment.checkout.message);
              await reload();
              setView('pedidos');
            } catch (err) {
              setError(err instanceof Error ? err.message : 'No se pudo completar el checkout.');
            } finally {
              setBusy(false);
            }
          }}
        >
          <h3>Checkout y pago</h3>
          <p className="zml-muted">Los precios, el stock y el total se recalculan en el servidor. El pedido no se marca pagado sin webhook firmado.</p>
          <label>Dirección<input className="zml-input" value={shippingAddress} onChange={(event) => setShippingAddress(event.target.value)} required /></label>
          <label>Ciudad<input className="zml-input" value={shippingCity} onChange={(event) => setShippingCity(event.target.value)} required /></label>
          <label>Teléfono<input className="zml-input" value={shippingPhone} onChange={(event) => setShippingPhone(event.target.value)} required /></label>
          {quote ? <p className="zml-price zml-cart-total">Total a pagar {formatMarketCop(quote.totalCop)}</p> : null}
          <button className="pp-btn" type="submit" disabled={busy}>Crear pedido e iniciar pago</button>
        </form>
      ) : null}

      {view === 'pedidos' ? (
        <div className="zml-section-stack">
          <div className="zml-section-head">
            <div>
              <h3>Historial detallado de compras</h3>
              <p className="zml-muted">Consulta cada pedido, los productos incluidos, el desglose de pago y el estado de tu envío.</p>
            </div>
          </div>
          {demoCommerce ? (
            demoOrder ? (
              <article className="zml-order-card is-expanded">
                <div className="zml-order-card-head">
                  <div className="zml-order-card-main">
                    <strong>Pedido pendiente de pago</strong>
                    <p className="zml-muted">Pago: pendiente de configuración comercial</p>
                  </div>
                  <div className="zml-order-card-right">
                    <strong className="zml-price zml-num">{formatMarketCop(demoOrder.totalCop)}</strong>
                  </div>
                </div>
                <div className="zml-order-detail">
                  {demoOrder.providers.map((provider) => (
                    <p key={provider.providerId} className="zml-muted">
                      Subpedido {provider.commercialName}: {provider.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')} · mercancía {formatMarketCop(provider.subtotalCop)} · descuento {formatMarketCop(provider.discountCop)} · envío {formatMarketCop(provider.shippingCop)} · total {formatMarketCop(provider.totalCop)}
                    </p>
                  ))}
                </div>
              </article>
            ) : (
              <div className="zml-empty">
                <ShoppingBag size={22} aria-hidden="true" />
                <p>Aún no tienes pedidos registrados.</p>
              </div>
            )
          ) : orders.length === 0 ? (
            <div className="zml-empty">
              <ShoppingBag size={22} aria-hidden="true" />
              <p>Aún no tienes compras ni pedidos oficiales registrados.</p>
            </div>
          ) : (
            <>
              <div className="zml-toolbar">
                <div className="zml-search-wrap">
                  <Search size={15} aria-hidden="true" />
                  <input
                    type="search"
                    className="zml-input"
                    aria-label="Buscar en mis compras"
                    placeholder="Buscar por producto, pedido, ciudad o número de guía…"
                    value={orderQuery}
                    onChange={(event) => setOrderQuery(event.target.value)}
                  />
                </div>
              </div>

              <div className="zml-chip-row" role="group" aria-label="Filtrar mis pedidos por estado">
                {([
                  ['all', `Todos (${ownerOrderCounts.all})`],
                  ['pendiente_pago', `Pendiente pago (${ownerOrderCounts.pendiente_pago})`],
                  ['pagado', `Pagado (${ownerOrderCounts.pagado})`],
                  ['en_preparacion', `Preparación (${ownerOrderCounts.en_preparacion})`],
                  ['parcialmente_enviado', `En envío (${ownerOrderCounts.parcialmente_enviado})`],
                  ['completado', `Completado (${ownerOrderCounts.completado})`],
                  ['cancelado', `Cancelado (${ownerOrderCounts.cancelado})`],
                ] as Array<[OwnerOrderFilter, string]>).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={orderFilter === id}
                    className={`zml-filter-chip${orderFilter === id ? ' is-active' : ''}`}
                    onClick={() => setOrderFilter(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {filteredOwnerOrders.length === 0 ? (
                <div className="zml-empty">
                  <p>No encontramos pedidos con ese filtro o búsqueda.</p>
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => {
                      setOrderQuery('');
                      setOrderFilter('all');
                    }}
                  >
                    Limpiar filtros
                  </button>
                </div>
              ) : (
                <div className="zml-order-history-list">
                  {filteredOwnerOrders.map((bundle) => {
                    const isOpen = expandedOrderId === bundle.order.id;
                    const allItems = bundle.suborders.flatMap((s) => s.items);
                    const totalUnits = allItems.reduce((sum, item) => sum + item.quantity, 0);
                    return (
                      <article key={bundle.order.id} className={`zml-order-card${isOpen ? ' is-expanded' : ''}`}>
                        <div className="zml-order-card-head">
                          <div className="zml-order-card-main">
                            <div className="zml-order-id-row">
                              <strong className="zml-num">Pedido #{bundle.order.id}</strong>
                              <span className={`zml-status-pill is-order-${bundle.order.status}`}>
                                {orderStatusLabel(String(bundle.order.status))}
                              </span>
                            </div>
                            <p className="zml-muted zml-order-summary-line">
                              {formatOrderDate(bundle.order.createdAtIso)}
                              {totalUnits > 0 ? ` · ${totalUnits} ${totalUnits === 1 ? 'unidad' : 'unidades'}` : ''}
                              {bundle.suborders.length > 0
                                ? ` · ${bundle.suborders.length} ${bundle.suborders.length === 1 ? 'tienda' : 'tiendas'}`
                                : ''}
                              {bundle.order.shippingCity ? ` · ${bundle.order.shippingCity}` : ''}
                            </p>
                            {allItems.length > 0 ? (
                              <p className="zml-order-items-preview">
                                {allItems.map((item) => `${item.quantity} × ${item.name}`).join(', ')}
                              </p>
                            ) : null}
                          </div>

                          <div className="zml-order-card-right">
                            <strong className="zml-price zml-num">{formatMarketCop(bundle.order.totalCop)}</strong>
                            <button
                              type="button"
                              className="pp-btn alt zml-btn-xs"
                              aria-expanded={isOpen}
                              onClick={() => setExpandedOrderId(isOpen ? null : bundle.order.id)}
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
                                <h4>
                                  <PackageCheck size={15} aria-hidden="true" /> Productos por tienda
                                </h4>
                                {bundle.suborders.map((suborder, index) => (
                                  <div key={suborder.id} className="zml-suborder-block">
                                    <p className="zml-muted">
                                      <strong>Tienda {index + 1}</strong> · {orderStatusLabel(String(suborder.status))} · {formatMarketCop(suborder.totalCop)}
                                    </p>
                                    {suborder.items.length > 0 ? (
                                      <div className="zml-table-wrap">
                                        <table className="zml-table zml-table-compact">
                                          <thead>
                                            <tr>
                                              <th>Producto</th>
                                              <th>Cant.</th>
                                              <th>Unit.</th>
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
                                    ) : null}
                                  </div>
                                ))}
                              </div>

                              <div className="zml-detail-block">
                                <h4>
                                  <Receipt size={15} aria-hidden="true" /> Resumen de pago
                                </h4>
                                <dl className="zml-breakdown-list">
                                  <div>
                                    <dt>Subtotal mercancía</dt>
                                    <dd className="zml-num">{formatMarketCop(bundle.order.merchandiseSubtotalCop)}</dd>
                                  </div>
                                  {bundle.order.discountCop > 0 ? (
                                    <div>
                                      <dt>Descuento {bundle.order.couponCode ? `(${bundle.order.couponCode})` : ''}</dt>
                                      <dd className="zml-num">−{formatMarketCop(bundle.order.discountCop)}</dd>
                                    </div>
                                  ) : null}
                                  <div>
                                    <dt>Envío</dt>
                                    <dd className="zml-num">{formatMarketCop(bundle.order.shippingCop)}</dd>
                                  </div>
                                  <div className="is-total">
                                    <dt>Total</dt>
                                    <dd className="zml-num">{formatMarketCop(bundle.order.totalCop)}</dd>
                                  </div>
                                </dl>

                                {(bundle.order.shippingCity || bundle.order.shippingAddress) ? (
                                  <div className="zml-owner-shipping-box">
                                    <p>
                                      <MapPin size={14} aria-hidden="true" className="inline-icon" />{' '}
                                      <strong>Entrega:</strong>{' '}
                                      {[bundle.order.shippingAddress, bundle.order.shippingCity].filter(Boolean).join(', ')}
                                    </p>
                                  </div>
                                ) : null}
                              </div>
                            </div>

                            <div className="zml-detail-block">
                              <h4>
                                <Truck size={15} aria-hidden="true" /> Seguimiento del pedido
                              </h4>
                              <ol className="zml-order-timeline" aria-label="Seguimiento de tu pedido">
                                {buildOrderTimeline(String(bundle.order.status), bundle.shipments.map((s) => String(s.status))).map((step) => (
                                  <li key={step.id} data-state={step.state}>
                                    {step.state === 'done' ? '✓ ' : step.state === 'alert' ? '⚠ ' : ''}{step.label}
                                  </li>
                                ))}
                              </ol>
                              {bundle.shipments.map((shipment, index) => (
                                <p key={shipment.id} className="zml-muted">
                                  Envío {index + 1}: <strong>{shipmentStatusLabel(String(shipment.status))}</strong>
                                  {shipment.carrier ? ` · ${shipment.carrier}` : ''}
                                  {shipment.trackingCode ? ` · Guía ${shipment.trackingCode}` : ''}
                                </p>
                              ))}
                              <div className="zml-actions">
                                {bundle.order.status === 'pendiente_pago' ? (
                                  <button
                                    type="button"
                                    className="pp-btn alt"
                                    onClick={async () => {
                                      try {
                                        await cancelBuyerMarketOrder(getIdToken, bundle.order.id);
                                        await reload();
                                      } catch (err) {
                                        setError(err instanceof Error ? err.message : 'No se pudo cancelar.');
                                      }
                                    }}
                                  >
                                    Cancelar y liberar inventario
                                  </button>
                                ) : null}
                                {['pagado', 'en_preparacion', 'parcialmente_enviado', 'completado'].includes(String(bundle.order.status)) ? (
                                  <button
                                    type="button"
                                    className="pp-btn alt"
                                    onClick={async () => {
                                      const reason = window.prompt('Motivo de la devolución');
                                      if (!reason) return;
                                      try {
                                        await requestBuyerMarketReturn(getIdToken, bundle.order.id, reason);
                                        setNotice('Solicitud de devolución registrada para revisión administrativa.');
                                      } catch (err) {
                                        setError(err instanceof Error ? err.message : 'No se pudo solicitar la devolución.');
                                      }
                                    }}
                                  >
                                    Solicitar devolución
                                  </button>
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
            </>
          )}
        </div>
      ) : null}
    </section>
  );
};
