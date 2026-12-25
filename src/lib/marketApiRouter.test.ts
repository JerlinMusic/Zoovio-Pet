import assert from 'node:assert/strict';
import test from 'node:test';
import {
  calculateServerMarketQuote,
  computeWebhookHmacHex,
  payloadContainsSensitiveCardData,
  resolveConfiguredGateway,
  verifyWebhookSignature,
} from './marketApiRouter';
import { DEFAULT_MARKET_PRODUCTS, DEFAULT_MARKET_VENDORS, type MarketVendor } from './zoovioMarket';

test('server quote ignores client prices and computes exact splits & commissions', () => {
  const quote = calculateServerMarketQuote({
    items: [
      { productId: 'mkt-salmon-integral', quantity: 1, priceCop: 1 }, // spoofed client price
      { productId: 'mkt-impermeable-salvia', quantity: 1 },
    ] as unknown,
    deliveryMode: 'domicilio',
    couponCode: 'ZOOVIO10',
    vendors: DEFAULT_MARKET_VENDORS,
    products: DEFAULT_MARKET_PRODUCTS,
    nowIso: '2026-12-25T10:00:00.000Z',
  });
  assert.equal(quote.ok, true);
  if (!quote.ok) return;
  assert.equal(quote.subtotalCop, 89900 + 74900);
  assert.equal(quote.discountCop, Math.round((89900 + 74900) * 0.1));
  assert.equal(quote.shippingFeeCop, 0);
  assert.equal(quote.vendorSplits.length, 2);
  assert.equal(
    quote.commissionTotalCop + quote.vendorNetTotalCop,
    quote.subtotalCop
  );
});

test('server quote rejects unapproved provider products', () => {
  const pendingVendor: MarketVendor = {
    ...DEFAULT_MARKET_VENDORS[0],
    id: 'vendor-pending',
    verified: false,
    active: true,
    approvalStatus: 'pendiente_revision',
  };
  const quote = calculateServerMarketQuote({
    items: [{ productId: 'prod-pending', quantity: 1 }],
    deliveryMode: 'recogida',
    vendors: [pendingVendor],
    products: [
      {
        ...DEFAULT_MARKET_PRODUCTS[0],
        id: 'prod-pending',
        vendorId: 'vendor-pending',
        stock: 10,
      },
    ],
  });
  assert.equal(quote.ok, false);
  if (quote.ok) return;
  assert.equal(quote.code, 'PROVIDER_NOT_APPROVED');
  assert.equal(quote.httpStatus, 403);
});

test('server quote rejects insufficient stock cleanly', () => {
  const quote = calculateServerMarketQuote({
    items: [{ productId: 'mkt-cama-ortopedica', quantity: 50 }],
    deliveryMode: 'domicilio',
    vendors: DEFAULT_MARKET_VENDORS,
    products: DEFAULT_MARKET_PRODUCTS,
  });
  assert.equal(quote.ok, false);
  if (quote.ok) return;
  assert.equal(quote.code, 'INSUFFICIENT_STOCK');
  assert.equal(quote.httpStatus, 409);
});

test('server quote flags regulated prescription items for validation', () => {
  const quote = calculateServerMarketQuote({
    items: [{ productId: 'mkt-vet-dermo-receta', quantity: 1 }],
    deliveryMode: 'recogida',
    vendors: DEFAULT_MARKET_VENDORS,
    products: DEFAULT_MARKET_PRODUCTS,
  });
  assert.equal(quote.ok, true);
  if (!quote.ok) return;
  assert.equal(quote.requiresPrescriptionValidation, true);
});

test('payloadContainsSensitiveCardData detects nested PAN/CVV fields', () => {
  assert.equal(payloadContainsSensitiveCardData({ items: [{ productId: 'a', quantity: 1 }] }), false);
  assert.equal(payloadContainsSensitiveCardData({ payment: { cardNumber: '4111' } }), true);
  assert.equal(payloadContainsSensitiveCardData({ cvv: '123' }), true);
});

test('HMAC-SHA256 webhook signature verification uses constant-time check', () => {
  const raw = JSON.stringify({ event: 'transaction.updated', id: 'tx_123' });
  const secret = 'test-market-webhook-secret';
  const validSig = computeWebhookHmacHex(raw, secret);
  assert.equal(verifyWebhookSignature(raw, validSig, secret), true);
  assert.equal(verifyWebhookSignature(raw, `sha256=${validSig}`, secret), true);
  assert.equal(verifyWebhookSignature(raw, 'deadbeef'.repeat(8), secret), false);
  assert.equal(verifyWebhookSignature(raw, validSig, 'other-secret'), false);
});

test('resolveConfiguredGateway defaults safely to none_configured', () => {
  assert.equal(resolveConfiguredGateway(undefined), 'none_configured');
  assert.equal(resolveConfiguredGateway('unknown'), 'none_configured');
  assert.equal(resolveConfiguredGateway('WOMPI'), 'wompi');
  assert.equal(resolveConfiguredGateway('mercadopago'), 'mercadopago');
});
