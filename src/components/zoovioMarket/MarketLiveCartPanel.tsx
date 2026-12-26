import React, { useEffect, useMemo, useState } from 'react';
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
  const idempotencyKey = useMemo(() => `chk_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`, [view]);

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
        couponMessage: couponApplied ? 'Cupón ZOOVIO10 aplicado en la vista demo.' : coupon ? 'El cupón demo requiere ZOOVIO10 y mínimo $50.000.' : '',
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
                setNotice('Pedido demo creado con subpedidos por proveedor. El cobro real permanece pendiente de configuración comercial.');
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
        <>
          <h3>Historial y seguimiento</h3>
          {demoCommerce ? (
            demoOrder ? (
              <article className="zml-provider-block">
                <strong>Pedido demo pendiente de pago</strong>
                <p>Total {formatMarketCop(demoOrder.totalCop)} · Pago: pendiente de configuración comercial</p>
                {demoOrder.providers.map((provider) => (
                  <p key={provider.providerId} className="zml-muted">
                    Subpedido {provider.commercialName}: {provider.items.map((item) => `${item.quantity} × ${item.name}`).join(', ')} · mercancía {formatMarketCop(provider.subtotalCop)} · descuento {formatMarketCop(provider.discountCop)} · envío {formatMarketCop(provider.shippingCop)} · total {formatMarketCop(provider.totalCop)}
                  </p>
                ))}
              </article>
            ) : (
              <p className="zml-muted">Crea un pedido desde Checkout para ver el historial demo.</p>
            )
          ) : orders.length === 0 ? (
            <p className="zml-muted">Aún no tienes pedidos oficiales.</p>
          ) : (
            orders.map((bundle) => (
              <article key={bundle.order.id} className="zml-provider-block">
                <strong>Pedido {orderStatusLabel(String(bundle.order.status)).toLowerCase()}</strong>
                <p>Estado: {orderStatusLabel(String(bundle.order.status))} · Total {formatMarketCop(bundle.order.totalCop)}</p>
                <ol aria-label="Seguimiento de tu pedido">
                  {buildOrderTimeline(String(bundle.order.status), bundle.shipments.map((s) => String(s.status))).map((step) => (
                    <li key={step.id} data-state={step.state}>{step.state === 'done' ? '✓ ' : step.state === 'alert' ? '⚠ ' : ''}{step.label}</li>
                  ))}
                </ol>
                {bundle.suborders.map((suborder, index) => (
                  <p key={suborder.id} className="zml-muted">
                    Tienda {index + 1}: {orderStatusLabel(String(suborder.status))} · {formatMarketCop(suborder.totalCop)}
                  </p>
                ))}
                {bundle.shipments.map((shipment, index) => (
                  <p key={shipment.id} className="zml-muted">
                    Envío {index + 1}: {shipmentStatusLabel(String(shipment.status))} {shipment.trackingCode ? `· Guía ${shipment.trackingCode}` : ''}
                  </p>
                ))}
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
              </article>
            ))
          )}
        </>
      ) : null}
    </section>
  );
};
