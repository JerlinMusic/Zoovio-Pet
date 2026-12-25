import crypto from 'node:crypto';
import express, { type Request, type Response, type Router } from 'express';
import {
  DEFAULT_MARKET_PRODUCTS,
  DEFAULT_MARKET_VENDORS,
  FREE_SHIPPING_THRESHOLD_COP,
  MARKET_COUPONS,
  STANDARD_SHIPPING_FEE_COP,
  validateMarketCoupon,
  type MarketDeliveryMode,
  type MarketOrderVendorSplit,
  type MarketProduct,
  type MarketVendor,
} from './zoovioMarket';

export type MarketPaymentGatewayId = 'none_configured' | 'wompi' | 'mercadopago' | 'payu';

export interface MarketVerifiedCaller {
  uid: string;
  email?: string;
  email_verified?: boolean;
}

export interface MarketApiRouterDeps {
  requireVerifiedBearerToken: (authHeader?: string) => Promise<MarketVerifiedCaller>;
  checkRateLimit: (key: string, maxRequests: number, windowMs: number) => boolean;
  sanitizeText: (input: unknown, maxLen: number) => string;
  /** Optional server-injected env override for testing. */
  paymentGateway?: string;
  webhookSecret?: string;
  /** Optional custom catalog providers for testing/future Firestore integration. */
  getVendors?: () => ReadonlyArray<MarketVendor>;
  getProducts?: () => ReadonlyArray<MarketProduct>;
}

export interface MarketQuoteItemInput {
  productId: string;
  quantity: number;
}

export interface MarketQuotedLine {
  productId: string;
  vendorId: string;
  vendorName: string;
  sku: string;
  name: string;
  unitPriceCop: number;
  quantity: number;
  lineTotalCop: number;
  commissionRatePercent: number;
  commissionCop: number;
  vendorNetCop: number;
  requiresPrescription: boolean;
}

export interface MarketServerQuoteResult {
  ok: true;
  currency: 'COP';
  deliveryMode: MarketDeliveryMode;
  lines: MarketQuotedLine[];
  vendorSplits: MarketOrderVendorSplit[];
  subtotalCop: number;
  discountCop: number;
  shippingFeeCop: number;
  totalCop: number;
  commissionTotalCop: number;
  vendorNetTotalCop: number;
  appliedCouponCode: string | null;
  requiresPrescriptionValidation: boolean;
  quotedAtIso: string;
}

export interface MarketPreparedSuborder {
  suborderId: string;
  parentOrderId: string;
  vendorId: string;
  vendorName: string;
  subtotalCop: number;
  commissionRatePercent: number;
  commissionCop: number;
  netPayoutCop: number;
  status: 'pendiente';
  paymentStatus: 'pendiente_pasarela';
  itemCount: number;
}

export interface MarketPreparedOrderResult {
  ok: true;
  parentOrderId: string;
  idempotencyKey: string;
  deduplicated: boolean;
  buyerUid: string;
  currency: 'COP';
  paymentStatus: 'pendiente_pasarela';
  simulatedOnly: true;
  gatewayStatus: MarketPaymentGatewayId;
  totalCop: number;
  subtotalCop: number;
  discountCop: number;
  shippingFeeCop: number;
  commissionTotalCop: number;
  vendorNetTotalCop: number;
  suborders: MarketPreparedSuborder[];
  requiresPrescriptionValidation: boolean;
  preparedAtIso: string;
}

export type MarketQuoteErrorCode =
  | 'EMPTY_CART'
  | 'INVALID_ITEM'
  | 'PRODUCT_NOT_FOUND'
  | 'PROVIDER_NOT_APPROVED'
  | 'INSUFFICIENT_STOCK'
  | 'COUPON_INVALID';

export interface MarketQuoteError {
  ok: false;
  httpStatus: number;
  code: MarketQuoteErrorCode;
  message: string;
}

const VALID_GATEWAYS = new Set<MarketPaymentGatewayId>(['wompi', 'mercadopago', 'payu']);
const FORBIDDEN_CARD_KEYS = new Set([
  'cardnumber',
  'card_number',
  'pan',
  'cvv',
  'cvc',
  'securitycode',
  'security_code',
  'expiry',
  'exp_month',
  'exp_year',
  'trackdata',
]);

const IDEMPOTENCY_PATTERN = /^[a-zA-Z0-9_-]{8,128}$/;

export function resolveConfiguredGateway(raw?: string): MarketPaymentGatewayId {
  const clean = (raw || '').trim().toLowerCase() as MarketPaymentGatewayId;
  return VALID_GATEWAYS.has(clean) ? clean : 'none_configured';
}

export function payloadContainsSensitiveCardData(value: unknown, depth = 0): boolean {
  if (!value || typeof value !== 'object' || depth > 4) return false;
  if (Array.isArray(value)) {
    return value.some((item) => payloadContainsSensitiveCardData(item, depth + 1));
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    if (FORBIDDEN_CARD_KEYS.has(k.toLowerCase())) return true;
    if (payloadContainsSensitiveCardData(v, depth + 1)) return true;
  }
  return false;
}

export function computeWebhookHmacHex(rawBody: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(rawBody, 'utf8').digest('hex');
}

export function verifyWebhookSignature(
  rawBody: string,
  providedSignature: string,
  secret: string
): boolean {
  const cleanSecret = secret.trim();
  const cleanSig = providedSignature.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!cleanSecret || !/^[a-f0-9]{64}$/.test(cleanSig)) return false;
  const expected = computeWebhookHmacHex(rawBody, cleanSecret);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(cleanSig, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Pure server-side quote calculation that ignores any client-provided prices,
 * enforces approved provider gating, checks live stock, and computes vendor splits.
 */
export function calculateServerMarketQuote(params: {
  items: unknown;
  deliveryMode: unknown;
  couponCode?: unknown;
  vendors: ReadonlyArray<MarketVendor>;
  products: ReadonlyArray<MarketProduct>;
  nowIso?: string;
}): MarketServerQuoteResult | MarketQuoteError {
  if (!Array.isArray(params.items) || params.items.length === 0) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'EMPTY_CART',
      message: 'El carrito no contiene artículos válidos.',
    };
  }
  if (params.items.length > 50) {
    return {
      ok: false,
      httpStatus: 400,
      code: 'INVALID_ITEM',
      message: 'Se excedió el límite máximo de 50 referencias por pedido.',
    };
  }

  const deliveryMode: MarketDeliveryMode =
    params.deliveryMode === 'recogida' ? 'recogida' : 'domicilio';
  const vendorsById = new Map(params.vendors.map((v) => [v.id, v]));
  const productsById = new Map(params.products.map((p) => [p.id, p]));
  const mergedQty = new Map<string, number>();

  for (const rawItem of params.items) {
    if (!rawItem || typeof rawItem !== 'object') {
      return {
        ok: false,
        httpStatus: 400,
        code: 'INVALID_ITEM',
        message: 'Cada artículo debe incluir productId y quantity.',
      };
    }
    const candidate = rawItem as Partial<MarketQuoteItemInput>;
    const productId = typeof candidate.productId === 'string' ? candidate.productId.trim() : '';
    const qty = Number(candidate.quantity);
    if (!productId || !Number.isInteger(qty) || qty < 1 || qty > 99) {
      return {
        ok: false,
        httpStatus: 400,
        code: 'INVALID_ITEM',
        message: 'Cantidad o identificador de producto inválido (1–99 unidades).',
      };
    }
    mergedQty.set(productId, Math.min(99, (mergedQty.get(productId) || 0) + qty));
  }

  const lines: MarketQuotedLine[] = [];
  const splitMap = new Map<string, MarketOrderVendorSplit>();
  let subtotalCop = 0;
  let requiresPrescriptionValidation = false;

  for (const [productId, quantity] of mergedQty.entries()) {
    const product = productsById.get(productId);
    if (!product || !product.active) {
      return {
        ok: false,
        httpStatus: 404,
        code: 'PRODUCT_NOT_FOUND',
        message: `Producto no disponible en el catálogo activo (${productId}).`,
      };
    }
    const vendor = vendorsById.get(product.vendorId);
    const providerApproved =
      Boolean(vendor) &&
      vendor!.active &&
      (vendor!.approvalStatus ? vendor!.approvalStatus === 'aprobado' : vendor!.verified);

    if (!providerApproved) {
      return {
        ok: false,
        httpStatus: 403,
        code: 'PROVIDER_NOT_APPROVED',
        message: `El proveedor asociado a «${product.name}» no está aprobado para comercialización.`,
      };
    }

    if (!product.isServiceItem && product.stock < quantity) {
      return {
        ok: false,
        httpStatus: 409,
        code: 'INSUFFICIENT_STOCK',
        message: `Stock insuficiente para «${product.name}» (disponible: ${product.stock}).`,
      };
    }

    const commissionRate = Math.min(40, Math.max(0, vendor!.commissionRatePercent));
    const lineTotal = product.priceCop * quantity;
    const commission = Math.round((lineTotal * commissionRate) / 100);
    const vendorNet = lineTotal - commission;
    subtotalCop += lineTotal;
    if (product.requiresPrescription) requiresPrescriptionValidation = true;

    lines.push({
      productId: product.id,
      vendorId: vendor!.id,
      vendorName: vendor!.name,
      sku: product.sku,
      name: product.name,
      unitPriceCop: product.priceCop,
      quantity,
      lineTotalCop: lineTotal,
      commissionRatePercent: commissionRate,
      commissionCop: commission,
      vendorNetCop: vendorNet,
      requiresPrescription: Boolean(product.requiresPrescription),
    });

    const existing = splitMap.get(vendor!.id);
    if (existing) {
      existing.subtotalCop += lineTotal;
      existing.commissionCop += commission;
      existing.netPayoutCop += vendorNet;
    } else {
      splitMap.set(vendor!.id, {
        vendorId: vendor!.id,
        vendorName: vendor!.name,
        subtotalCop: lineTotal,
        commissionRatePercent: commissionRate,
        commissionCop: commission,
        netPayoutCop: vendorNet,
        status: 'pendiente',
      });
    }
  }

  const rawCoupon = typeof params.couponCode === 'string' ? params.couponCode.trim() : '';
  const nowIso = params.nowIso || new Date().toISOString();
  let discountCop = 0;
  let shippingFeeCop =
    deliveryMode === 'domicilio' && subtotalCop > 0 && subtotalCop < FREE_SHIPPING_THRESHOLD_COP
      ? STANDARD_SHIPPING_FEE_COP
      : 0;
  let appliedCouponCode: string | null = null;

  if (rawCoupon) {
    const { coupon, error } = validateMarketCoupon(rawCoupon, subtotalCop, MARKET_COUPONS, nowIso);
    if (error || !coupon) {
      return {
        ok: false,
        httpStatus: 400,
        code: 'COUPON_INVALID',
        message: error || 'Cupón promocional no válido.',
      };
    }
    appliedCouponCode = coupon.code;
    if (coupon.discountType === 'percent') {
      discountCop = Math.min(subtotalCop, Math.round((subtotalCop * coupon.value) / 100));
    } else if (coupon.discountType === 'fixed') {
      discountCop = Math.min(subtotalCop, coupon.value);
    } else if (coupon.discountType === 'free_shipping') {
      shippingFeeCop = 0;
    }
  }

  const vendorSplits = Array.from(splitMap.values());
  const commissionTotalCop = vendorSplits.reduce((sum, s) => sum + s.commissionCop, 0);
  const vendorNetTotalCop = vendorSplits.reduce((sum, s) => sum + s.netPayoutCop, 0);
  const totalCop = Math.max(0, subtotalCop - discountCop + shippingFeeCop);

  return {
    ok: true,
    currency: 'COP',
    deliveryMode,
    lines,
    vendorSplits,
    subtotalCop,
    discountCop,
    shippingFeeCop,
    totalCop,
    commissionTotalCop,
    vendorNetTotalCop,
    appliedCouponCode,
    requiresPrescriptionValidation,
    quotedAtIso: nowIso,
  };
}

export function createMarketApiRouter(deps: MarketApiRouterDeps): Router {
  const router = express.Router();
  const idempotencyStore = new Map<string, MarketPreparedOrderResult>();
  const getVendors = deps.getVendors || (() => DEFAULT_MARKET_VENDORS);
  const getProducts = deps.getProducts || (() => DEFAULT_MARKET_PRODUCTS);
  const getGateway = () =>
    resolveConfiguredGateway(deps.paymentGateway ?? process.env.MARKET_PAYMENT_GATEWAY);
  const getWebhookSecret = () =>
    (deps.webhookSecret ?? process.env.MARKET_WEBHOOK_SECRET ?? '').trim();

  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  // 1) Module readiness status (safe metadata only, zero secrets)
  router.get('/status', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!deps.checkRateLimit(`mkt-status:${ip}`, 60, 60_000)) {
      res.status(429).json({ error: 'Demasiadas solicitudes.' });
      return;
    }
    const gateway = getGateway();
    res.json({
      ok: true,
      module: 'zoovio_market',
      version: '1.0-phase1',
      currency: 'COP',
      paymentGatewayConfigured: gateway !== 'none_configured',
      paymentGateway: gateway,
      webhookSignatureConfigured: Boolean(getWebhookSecret()),
      clinicalDataIsolation: true,
      providerApprovalRequired: true,
      cardDataStorageAllowed: false,
    });
  });

  // 2) Public catalog snapshot (approved providers & active products only, zero clinical data)
  router.get('/catalog/snapshot', (req: Request, res: Response) => {
    const ip = req.ip || 'unknown';
    if (!deps.checkRateLimit(`mkt-cat:${ip}`, 60, 60_000)) {
      res.status(429).json({ error: 'Demasiadas solicitudes.' });
      return;
    }
    const approvedVendors = getVendors().filter(
      (v) => v.active && (v.approvalStatus ? v.approvalStatus === 'aprobado' : v.verified)
    );
    const approvedIds = new Set(approvedVendors.map((v) => v.id));
    const activeProducts = getProducts().filter((p) => p.active && approvedIds.has(p.vendorId));
    res.json({
      ok: true,
      providerCount: approvedVendors.length,
      productCount: activeProducts.length,
      providers: approvedVendors.map((v) => ({
        id: v.id,
        name: v.name,
        vendorType: v.vendorType,
        city: v.city,
        deliveryAvailable: v.deliveryAvailable,
        pickupAvailable: v.pickupAvailable,
        verified: v.verified,
      })),
      products: activeProducts.map((p) => ({
        id: p.id,
        vendorId: p.vendorId,
        sku: p.sku,
        name: p.name,
        brand: p.brand,
        category: p.category,
        priceCop: p.priceCop,
        stock: p.stock,
        requiresPrescription: Boolean(p.requiresPrescription),
      })),
    });
  });

  // 3) Server-side order quote (ignores any client-submitted prices)
  router.post('/orders/quote', async (req: Request, res: Response) => {
    let caller: MarketVerifiedCaller;
    try {
      caller = await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      res.status(code === 'UNVERIFIED_ACCOUNT' ? 403 : 401).json({
        error: 'Se requiere cuenta verificada para cotizar pedidos.',
      });
      return;
    }
    if (!deps.checkRateLimit(`mkt-quote:${caller.uid}`, 40, 60_000)) {
      res.status(429).json({ error: 'Demasiadas cotizaciones por minuto.' });
      return;
    }
    if (payloadContainsSensitiveCardData(req.body)) {
      res.status(400).json({
        error: 'CARD_DATA_FORBIDDEN',
        message: 'Zoovio Market no recibe ni almacena números de tarjeta ni CVV.',
      });
      return;
    }

    const result = calculateServerMarketQuote({
      items: req.body?.items,
      deliveryMode: req.body?.deliveryMode,
      couponCode: req.body?.couponCode,
      vendors: getVendors(),
      products: getProducts(),
    });
    if (!result.ok) {
      res.status(result.httpStatus).json({ error: result.code, message: result.message });
      return;
    }
    res.json(result);
  });

  // 4) Prepare multi-vendor order splits with idempotency (NEVER marks payment as completed)
  router.post('/orders/prepare', async (req: Request, res: Response) => {
    let caller: MarketVerifiedCaller;
    try {
      caller = await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      res.status(code === 'UNVERIFIED_ACCOUNT' ? 403 : 401).json({
        error: 'Se requiere cuenta verificada para preparar pedidos.',
      });
      return;
    }
    if (!deps.checkRateLimit(`mkt-prep:${caller.uid}`, 20, 60_000)) {
      res.status(429).json({ error: 'Demasiadas solicitudes de preparación de pedido.' });
      return;
    }
    if (payloadContainsSensitiveCardData(req.body)) {
      res.status(400).json({
        error: 'CARD_DATA_FORBIDDEN',
        message: 'No envíes datos sensibles de tarjeta al servidor de Zoovio Market.',
      });
      return;
    }

    const rawKey = deps.sanitizeText(req.body?.idempotencyKey || req.headers['idempotency-key'], 128);
    if (!IDEMPOTENCY_PATTERN.test(rawKey)) {
      res.status(400).json({
        error: 'INVALID_IDEMPOTENCY_KEY',
        message: 'Incluye una clave idempotencyKey alfanumérica válida (8–128 caracteres).',
      });
      return;
    }

    const scopedKey = `${caller.uid}:${rawKey}`;
    const existing = idempotencyStore.get(scopedKey);
    if (existing) {
      res.json({ ...existing, deduplicated: true });
      return;
    }

    const quote = calculateServerMarketQuote({
      items: req.body?.items,
      deliveryMode: req.body?.deliveryMode,
      couponCode: req.body?.couponCode,
      vendors: getVendors(),
      products: getProducts(),
    });
    if (!quote.ok) {
      res.status(quote.httpStatus).json({ error: quote.code, message: quote.message });
      return;
    }

    const parentOrderId = `MKT-P-${crypto.randomBytes(6).toString('hex').toUpperCase()}`;
    const suborders: MarketPreparedSuborder[] = quote.vendorSplits.map((split, idx) => ({
      suborderId: `${parentOrderId}-V${idx + 1}`,
      parentOrderId,
      vendorId: split.vendorId,
      vendorName: split.vendorName,
      subtotalCop: split.subtotalCop,
      commissionRatePercent: split.commissionRatePercent,
      commissionCop: split.commissionCop,
      netPayoutCop: split.netPayoutCop,
      status: 'pendiente',
      paymentStatus: 'pendiente_pasarela',
      itemCount: quote.lines
        .filter((l) => l.vendorId === split.vendorId)
        .reduce((acc, l) => acc + l.quantity, 0),
    }));

    const prepared: MarketPreparedOrderResult = {
      ok: true,
      parentOrderId,
      idempotencyKey: rawKey,
      deduplicated: false,
      buyerUid: caller.uid,
      currency: 'COP',
      paymentStatus: 'pendiente_pasarela',
      simulatedOnly: true,
      gatewayStatus: getGateway(),
      totalCop: quote.totalCop,
      subtotalCop: quote.subtotalCop,
      discountCop: quote.discountCop,
      shippingFeeCop: quote.shippingFeeCop,
      commissionTotalCop: quote.commissionTotalCop,
      vendorNetTotalCop: quote.vendorNetTotalCop,
      suborders,
      requiresPrescriptionValidation: quote.requiresPrescriptionValidation,
      preparedAtIso: quote.quotedAtIso,
    };

    if (idempotencyStore.size >= 500) {
      const oldestKey = idempotencyStore.keys().next().value;
      if (oldestKey) idempotencyStore.delete(oldestKey);
    }
    idempotencyStore.set(scopedKey, prepared);
    res.status(201).json(prepared);
  });

  // 5) Payment intent skeleton — gated behind explicit gateway activation
  router.post('/payments/intent', async (req: Request, res: Response) => {
    try {
      await deps.requireVerifiedBearerToken(req.headers.authorization);
    } catch (err) {
      const code = err instanceof Error ? err.message : 'UNAUTHORIZED';
      res.status(code === 'UNVERIFIED_ACCOUNT' ? 403 : 401).json({
        error: 'Se requiere cuenta verificada.',
      });
      return;
    }
    if (payloadContainsSensitiveCardData(req.body)) {
      res.status(400).json({
        error: 'CARD_DATA_FORBIDDEN',
        message: 'Zoovio Market nunca procesa ni almacena datos directos de tarjeta.',
      });
      return;
    }
    const gateway = getGateway();
    if (gateway === 'none_configured') {
      res.status(503).json({
        error: 'PAYMENT_GATEWAY_NOT_CONFIGURED',
        message:
          'Los pagos en línea aún no están activados. Requieren autorización comercial y configuración segura de pasarela (Wompi / Mercado Pago / PayU).',
      });
      return;
    }
    res.status(501).json({
      error: 'PAYMENT_ADAPTER_PENDING_PHASE_2',
      gateway,
      message:
        'La pasarela configurada requiere habilitar el adaptador certificado en Fase 2 antes de cobrar.',
    });
  });

  // 6) Payment webhook verification skeleton (HMAC-SHA256 + timingSafeEqual)
  router.post('/payments/webhook', (req: Request, res: Response) => {
    const secret = getWebhookSecret();
    if (!secret) {
      res.status(503).json({
        error: 'WEBHOOK_NOT_CONFIGURED',
        message: 'MARKET_WEBHOOK_SECRET no está configurado en el servidor.',
      });
      return;
    }
    const sig = deps.sanitizeText(req.headers['x-market-signature'], 160);
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
    if (!verifyWebhookSignature(rawBody, sig, secret)) {
      res.status(401).json({ error: 'INVALID_WEBHOOK_SIGNATURE' });
      return;
    }
    res.status(202).json({
      ok: true,
      verified: true,
      note: 'Firma verificada. La conciliación de pagos en vivo se activará en Fase 2.',
    });
  });

  return router;
}
