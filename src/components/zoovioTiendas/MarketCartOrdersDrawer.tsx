import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import {
  computeMarketCartSummary,
  formatMarketCop,
  FREE_SHIPPING_THRESHOLD_COP,
  MARKET_COUPONS,
  MARKET_ORDER_STATUS_LABELS,
  MARKET_ORDER_STATUS_ORDER,
  MARKET_PAYMENT_METHOD_LABELS,
  type MarketCartItem,
  type MarketDeliveryMode,
  type MarketOrder,
  type MarketPaymentMethod,
  type MarketProduct,
  type MarketCoupon,
  type MarketVendor,
} from '../../lib/zoovioMarket';
import { SafeMarketImage } from './marketMedia';

export interface MarketCartOrdersDrawerProps {
  initialView?: 'carrito' | 'pedidos';
  cart: ReadonlyArray<MarketCartItem>;
  productsById: ReadonlyMap<string, MarketProduct>;
  vendorsById: ReadonlyMap<string, MarketVendor>;
  orders: ReadonlyArray<MarketOrder>;
  promotions?: ReadonlyArray<MarketCoupon>;
  userDisplayName?: string;
  activePetName?: string;
  onClose: () => void;
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  onClearCart: () => void;
  onPlaceOrder: (payload: {
    deliveryMode: MarketDeliveryMode;
    paymentMethod: MarketPaymentMethod;
    couponCode: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    deliveryNotes: string;
  }) => MarketOrder | null;
}

export const MarketCartOrdersDrawer: React.FC<MarketCartOrdersDrawerProps> = ({
  initialView = 'carrito',
  cart,
  productsById,
  vendorsById,
  orders,
  promotions,
  userDisplayName,
  activePetName,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onPlaceOrder,
}) => {
  const [view, setView] = useState<'carrito' | 'pedidos'>(initialView);
  const [deliveryMode, setDeliveryMode] = useState<MarketDeliveryMode>('domicilio');
  const [paymentMethod, setPaymentMethod] = useState<MarketPaymentMethod>('contraentrega');
  const [couponInput, setCouponInput] = useState('');
  const [appliedCouponCode, setAppliedCouponCode] = useState('');
  const [customerName, setCustomerName] = useState(userDisplayName || '');
  const [customerPhone, setCustomerPhone] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [checkoutError, setCheckoutError] = useState('');
  const [latestOrder, setLatestOrder] = useState<MarketOrder | null>(null);

  const activeCoupons = promotions && promotions.length > 0 ? promotions : MARKET_COUPONS;

  const summary = useMemo(
    () =>
      computeMarketCartSummary(
        cart,
        productsById,
        vendorsById,
        deliveryMode,
        appliedCouponCode,
        new Date().toISOString(),
        activeCoupons
      ),
    [cart, productsById, vendorsById, deliveryMode, appliedCouponCode, activeCoupons]
  );

  const cartRows = useMemo(
    () =>
      cart
        .map((item) => {
          const product = productsById.get(item.productId);
          if (!product) return null;
          return {
            ...item,
            product,
            vendor: vendorsById.get(product.vendorId),
            lineTotal: product.priceCop * item.quantity,
          };
        })
        .filter((row): row is NonNullable<typeof row> => Boolean(row)),
    [cart, productsById, vendorsById]
  );

  const hasPrescriptionItem = cartRows.some((r) => r.product.requiresPrescription);
  const totalCount = cart.reduce((acc, item) => acc + item.quantity, 0);

  const handleApplyCoupon = () => {
    setAppliedCouponCode(couponInput.trim().toUpperCase());
  };

  const handleSubmitOrder = (e: React.FormEvent) => {
    e.preventDefault();
    setCheckoutError('');
    if (cartRows.length === 0) return;
    if (!customerName.trim() || !customerPhone.trim()) {
      setCheckoutError('Completa tu nombre y teléfono para coordinar el pedido.');
      return;
    }
    if (deliveryMode === 'domicilio' && !deliveryAddress.trim()) {
      setCheckoutError('Indica la dirección de entrega a domicilio.');
      return;
    }

    const created = onPlaceOrder({
      deliveryMode,
      paymentMethod,
      couponCode: summary.appliedCoupon?.code || '',
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      deliveryAddress: deliveryMode === 'domicilio' ? deliveryAddress.trim() : 'Recogida en tienda aliada',
      deliveryNotes: deliveryNotes.trim(),
    });
    if (created) {
      setLatestOrder(created);
      setCouponInput('');
      setAppliedCouponCode('');
      setDeliveryNotes('');
      setView('pedidos');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[1415] bg-slate-950/55 backdrop-blur-sm flex items-center justify-end pp-modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label="Carrito y pedidos de Zoovio Market"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg h-full max-h-[100dvh] flex flex-col bg-[var(--bg-card)] border-l border-[var(--border-card)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-5 border-b border-[var(--border-row)]">
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={view === 'carrito'}
              onClick={() => setView('carrito')}
              className={`zm-tab ${view === 'carrito' ? 'shadow-sm' : ''}`}
            >
              Carrito ({totalCount})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={view === 'pedidos'}
              onClick={() => setView('pedidos')}
              className={`zm-tab ${view === 'pedidos' ? 'shadow-sm' : ''}`}
            >
              Pedidos ({orders.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar carrito y pedidos"
            className="w-10 h-10 rounded-xl border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {view === 'carrito' ? (
          <form onSubmit={handleSubmitOrder} className="flex-1 flex flex-col min-h-0">
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              {cartRows.length === 0 ? (
                <div className="py-12 text-center space-y-2">
                  <Package size={32} className="mx-auto text-[var(--text-muted)]" aria-hidden="true" />
                  <p className="text-base font-semibold text-[var(--text-primary)] m-0">
                    Tu carrito está vacío
                  </p>
                  <p className="text-sm text-[var(--text-muted)] m-0">
                    Agrega nutrición, accesorios, higiene o productos veterinarios para armar tu pedido.
                  </p>
                </div>
              ) : (
                <>
                  {hasPrescriptionItem ? (
                    <div
                      role="note"
                      className="rounded-xl border border-orange-300 dark:border-orange-800 bg-orange-50/70 dark:bg-orange-950/30 p-3 flex items-start gap-2 text-xs text-orange-900 dark:text-orange-100"
                    >
                      <ShieldAlert size={15} className="shrink-0 mt-0.5" aria-hidden="true" />
                      <span>
                        Tu pedido incluye un producto que requiere receta o validación veterinaria antes del despacho por parte de la clínica aliada.
                      </span>
                    </div>
                  ) : null}

                  <div className="divide-y divide-[var(--border-row)]">
                    {cartRows.map((item) => (
                      <div key={item.productId} className="py-3 flex items-start gap-3">
                        <div className="w-16 h-16 rounded-xl overflow-hidden bg-[var(--bg-subtle)] shrink-0">
                          <SafeMarketImage visualKey={item.product.visualKey} alt={item.product.name} />
                        </div>
                        <div className="min-w-0 flex-1 space-y-1">
                          <strong className="block text-sm text-[var(--text-primary)] leading-snug">
                            {item.product.name}
                          </strong>
                          <p className="text-xs text-[var(--text-muted)] m-0 zm-tabular">
                            {item.vendor?.name || 'Aliado'} · {formatMarketCop(item.product.priceCop)} c/u
                          </p>
                          <div className="flex items-center gap-2 pt-1">
                            <button
                              type="button"
                              aria-label="Disminuir cantidad"
                              onClick={() => onUpdateQty(item.productId, -1)}
                              className="w-8 h-8 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer"
                            >
                              <Minus size={14} aria-hidden="true" />
                            </button>
                            <span className="text-sm font-semibold zm-tabular min-w-[20px] text-center text-[var(--text-primary)]">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label="Aumentar cantidad"
                              disabled={item.quantity >= item.product.stock}
                              onClick={() => onUpdateQty(item.productId, 1)}
                              className="w-8 h-8 rounded-lg border border-[var(--border-card)] bg-[var(--bg-subtle)] text-[var(--text-primary)] flex items-center justify-center cursor-pointer disabled:opacity-40"
                            >
                              <Plus size={14} aria-hidden="true" />
                            </button>
                            <strong className="ml-auto text-sm font-bold text-[var(--text-primary)] zm-tabular">
                              {formatMarketCop(item.lineTotal)}
                            </strong>
                            <button
                              type="button"
                              aria-label={`Eliminar ${item.product.name}`}
                              onClick={() => onRemoveItem(item.productId)}
                              className="w-8 h-8 rounded-lg text-[var(--text-muted)] hover:text-red-600 flex items-center justify-center cursor-pointer bg-transparent border-0"
                            >
                              <Trash2 size={15} aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Coupon section */}
                  <div className="space-y-2 pt-3 border-t border-[var(--border-row)]">
                    <label className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1.5">
                      <Tag size={13} aria-hidden="true" />
                      Cupón de descuento
                    </label>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={couponInput}
                        onChange={(e) => setCouponInput(e.target.value)}
                        placeholder="Ej. ZOOVIO10"
                        className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)] uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyCoupon}
                        className="pp-btn alt min-h-[40px] px-3.5 text-xs shrink-0"
                      >
                        Aplicar
                      </button>
                    </div>
                    {summary.couponError ? (
                      <p role="alert" className="text-xs text-red-600 dark:text-red-300 m-0">
                        {summary.couponError}
                      </p>
                    ) : summary.appliedCoupon ? (
                      <p role="status" className="text-xs font-medium text-[var(--accent-text)] m-0">
                        Cupón {summary.appliedCoupon.code} aplicado · {summary.appliedCoupon.label}.
                      </p>
                    ) : (
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        Cupones activos: {activeCoupons.filter((c) => c.active).map((c) => c.code).join(' · ')}
                      </p>
                    )}
                  </div>

                  {/* Delivery & Payment */}
                  <div className="space-y-3 pt-3 border-t border-[var(--border-row)]">
                    <div className="flex gap-1 p-1 rounded-xl bg-[var(--bg-subtle)]">
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('domicilio')}
                        className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer border-0 ${
                          deliveryMode === 'domicilio'
                            ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                            : 'bg-transparent text-[var(--text-muted)]'
                        }`}
                      >
                        Entrega a domicilio
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryMode('recogida')}
                        className={`flex-1 min-h-[38px] rounded-lg text-xs font-semibold cursor-pointer border-0 ${
                          deliveryMode === 'recogida'
                            ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-sm'
                            : 'bg-transparent text-[var(--text-muted)]'
                        }`}
                      >
                        Recoger en tienda
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <label className="text-xs font-semibold text-[var(--text-primary)]">
                        Nombre completo *
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder="Quien recibe"
                          className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                        />
                      </label>
                      <label className="text-xs font-semibold text-[var(--text-primary)]">
                        Teléfono / WhatsApp *
                        <input
                          type="tel"
                          required
                          maxLength={24}
                          value={customerPhone}
                          onChange={(e) => setCustomerPhone(e.target.value)}
                          placeholder="+573001234567"
                          className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                        />
                      </label>
                    </div>

                    {deliveryMode === 'domicilio' ? (
                      <label className="block text-xs font-semibold text-[var(--text-primary)]">
                        Dirección de entrega *
                        <input
                          type="text"
                          required
                          maxLength={140}
                          value={deliveryAddress}
                          onChange={(e) => setDeliveryAddress(e.target.value)}
                          placeholder="Calle, número, apto y ciudad"
                          className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                        />
                      </label>
                    ) : null}

                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      Método de pago (coordinado con el comercio)
                      <select
                        value={paymentMethod}
                        onChange={(e) => setPaymentMethod(e.target.value as MarketPaymentMethod)}
                        className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                      >
                        {(Object.keys(MARKET_PAYMENT_METHOD_LABELS) as MarketPaymentMethod[]).map((pm) => (
                          <option key={pm} value={pm}>
                            {MARKET_PAYMENT_METHOD_LABELS[pm]}
                          </option>
                        ))}
                      </select>
                    </label>

                    <label className="block text-xs font-semibold text-[var(--text-primary)]">
                      Notas de entrega (opcional)
                      <input
                        type="text"
                        maxLength={160}
                        value={deliveryNotes}
                        onChange={(e) => setDeliveryNotes(e.target.value)}
                        placeholder={activePetName ? `Para ${activePetName} · Ej. dejar en portería` : 'Ej. dejar en portería'}
                        className="mt-1 w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-input)] bg-[var(--bg-subtle)] text-sm text-[var(--text-primary)]"
                      />
                    </label>
                    <p className="text-[0.72rem] text-[var(--text-muted)] m-0">
                      No solicitamos datos de tarjetas en esta vista. Tu pedido se guarda localmente y se coordina con cada comercio aliado.
                    </p>
                  </div>

                  {checkoutError ? (
                    <div role="alert" className="rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-200">
                      {checkoutError}
                    </div>
                  ) : null}

                  {/* Totals summary */}
                  <div className="pt-3 border-t border-[var(--border-row)] space-y-1.5 text-sm">
                    <div className="flex justify-between text-[var(--text-muted)]">
                      <span>Subtotal</span>
                      <span className="zm-tabular">{formatMarketCop(summary.subtotalCop)}</span>
                    </div>
                    {summary.discountCop > 0 ? (
                      <div className="flex justify-between text-[var(--accent-text)] font-medium">
                        <span>Descuento ({summary.appliedCoupon?.code})</span>
                        <span className="zm-tabular">-{formatMarketCop(summary.discountCop)}</span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-[var(--text-muted)]">
                      <span>Envío</span>
                      <span className="zm-tabular">
                        {summary.shippingFeeCop === 0 ? 'Gratis' : formatMarketCop(summary.shippingFeeCop)}
                      </span>
                    </div>
                    <div className="flex justify-between font-bold text-base text-[var(--text-primary)] pt-1.5 border-t border-[var(--border-row)]">
                      <span>Total</span>
                      <span className="zm-tabular">{formatMarketCop(summary.totalCop)}</span>
                    </div>
                    {deliveryMode === 'domicilio' && summary.shippingFeeCop > 0 ? (
                      <p className="text-xs text-[var(--text-muted)] m-0">
                        Envío gratis desde {formatMarketCop(FREE_SHIPPING_THRESHOLD_COP)} o con el cupón ENVIOGRATIS.
                      </p>
                    ) : null}
                  </div>
                </>
              )}
            </div>

            {cartRows.length > 0 ? (
              <div className="p-4 border-t border-[var(--border-row)] flex items-center justify-between gap-2.5">
                <button
                  type="button"
                  onClick={onClearCart}
                  className="pp-btn alt min-h-[42px]"
                >
                  Vaciar
                </button>
                <button type="submit" className="pp-btn min-h-[42px] flex-1 justify-center">
                  Confirmar pedido
                </button>
              </div>
            ) : null}
          </form>
        ) : (
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            {latestOrder ? (
              <div
                role="status"
                className="rounded-xl border border-[var(--accent-text)]/35 bg-[var(--bg-hero)] p-4 space-y-1 text-sm text-[var(--text-primary)]"
              >
                <div className="flex items-center gap-2 font-bold">
                  <CheckCircle2 size={17} className="text-[var(--accent-text)]" aria-hidden="true" />
                  Pedido {latestOrder.orderNumber} registrado
                </div>
                <p className="text-xs text-[var(--text-muted)] m-0">
                  Total {formatMarketCop(latestOrder.totalCop)} · {MARKET_PAYMENT_METHOD_LABELS[latestOrder.paymentMethod]}. Puedes seguir su avance aquí o gestionarlo desde Proveedores.
                </p>
              </div>
            ) : null}

            {orders.length === 0 ? (
              <div className="py-12 text-center space-y-2">
                <Package size={32} className="mx-auto text-[var(--text-muted)]" aria-hidden="true" />
                <p className="text-base font-semibold text-[var(--text-primary)] m-0">
                  Aún no tienes pedidos
                </p>
                <p className="text-sm text-[var(--text-muted)] m-0">
                  Cuando confirmes una compra, verás aquí el recibo y el seguimiento paso a paso.
                </p>
              </div>
            ) : (
              orders.map((order) => {
                const statusIdx = MARKET_ORDER_STATUS_ORDER.indexOf(order.status);
                return (
                  <article
                    key={order.id}
                    className="rounded-2xl border border-[var(--border-card)] bg-[var(--bg-subtle)] p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <strong className="text-sm font-bold text-[var(--text-primary)] zm-tabular">
                          Pedido {order.orderNumber}
                        </strong>
                        <p className="text-xs text-[var(--text-muted)] m-0">
                          {new Date(order.createdAtIso).toLocaleDateString('es-CO', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric',
                          })}{' '}
                          · {order.deliveryMode === 'domicilio' ? 'Domicilio' : 'Recogida'}
                        </p>
                      </div>
                      <div className="text-right">
                        <strong className="block text-sm font-bold text-[var(--text-primary)] zm-tabular">
                          {formatMarketCop(order.totalCop)}
                        </strong>
                        <span className="text-xs font-semibold text-[var(--accent-text)]">
                          {MARKET_ORDER_STATUS_LABELS[order.status]}
                        </span>
                      </div>
                    </div>

                    <div className="zm-timeline" aria-label="Seguimiento del pedido">
                      {MARKET_ORDER_STATUS_ORDER.map((step, idx) => (
                        <div
                          key={step}
                          className={`zm-timeline-step${idx <= statusIdx ? ' is-done' : ''}`}
                        >
                          <div className="zm-timeline-bar" />
                          <span>{MARKET_ORDER_STATUS_LABELS[step]}</span>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-1 pt-2 border-t border-[var(--border-row)] text-xs text-[var(--text-muted)]">
                      {order.items.map((line) => (
                        <div key={`${order.id}-${line.productId}`} className="flex justify-between gap-2">
                          <span className="truncate">
                            {line.quantity}× {line.name}
                          </span>
                          <span className="zm-tabular shrink-0">{formatMarketCop(line.lineTotalCop)}</span>
                        </div>
                      ))}
                      <p className="m-0 pt-1.5 text-[0.72rem]">
                        Pago: {MARKET_PAYMENT_METHOD_LABELS[order.paymentMethod]}
                        {order.couponCode ? ` · Cupón ${order.couponCode}` : ''}
                      </p>
                    </div>
                  </article>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
};
