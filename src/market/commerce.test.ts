import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';
import { commissionForAmount, quoteCart, settlementForSuborder, shippingForProvider } from './pricing.ts';
import {
  buildWompiEventChecksum,
  buildWompiIntegritySignature,
  verifyWompiEventSignature,
  type WompiEventPayload,
} from './payments.ts';
import type { MarketProductRecord, MarketProviderRecord, MarketPromotionRecord } from './types.ts';

function token(uid: string, extras: Partial<DecodedIdToken> = {}): DecodedIdToken {
  return {
    uid,
    email: extras.email,
    email_verified: extras.email_verified ?? true,
    aud: 'test',
    auth_time: 1,
    exp: 999999,
    firebase: { identities: {}, sign_in_provider: 'password' },
    iat: 1,
    iss: 'test',
    sub: uid,
    ...extras,
  } as DecodedIdToken;
}

async function withServer(
  handler: (baseUrl: string, store: ReturnType<typeof createMemoryMarketStore>) => Promise<void>
) {
  const store = createMemoryMarketStore(true);
  const app = express();
  app.use(express.json());
  app.use(
    '/api/market',
    createMarketApiRouter({
      store,
      requireSession: async (authHeader) => {
        const match = /^Bearer\s+(.+)$/.exec(authHeader || '');
        if (!match) throw new Error('INVALID_SESSION');
        if (match[1] === 'admin-token') return token('admin1', { email: 'admin@zoovio.test' });
        if (match[1] === 'provider-a') return token('providerA');
        if (match[1] === 'provider-b') return token('providerB');
        if (match[1] === 'owner-token') return token('owner1');
        if (match[1] === 'owner-2') return token('owner2');
        throw new Error('INVALID_SESSION');
      },
      isAdminAccount: async (uid) => uid === 'admin1',
    })
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  try {
    await handler(`http://127.0.0.1:${address.port}`, store);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function json(baseUrl: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

const application = {
  commercialName: 'NutriPatas SAS',
  vendorType: 'proveedor_nutricion',
  description: 'Alimentos premium para perros y gatos en Bogotá.',
  city: 'Bogotá',
  neighborhood: 'Chapinero',
  specialty: 'Nutrición',
  nit: '900123456',
  contactName: 'Ana Pérez',
  contactEmail: 'ana@nutripatas.test',
  contactPhone: '3001234567',
  address: 'Calle 10 # 20-30',
  categories: ['alimentacion'],
  species: ['perro', 'gato'],
};

async function approveProvider(baseUrl: string, tokenName: string, providerId: string, extras: Record<string, unknown> = {}) {
  await json(baseUrl, '/api/market/providers/apply', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenName}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...application, ...extras }),
  });
  await json(baseUrl, `/api/market/admin/providers/${providerId}/decision`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ status: 'aprobado', reviewNotes: 'OK' }),
  });
}

async function publishProduct(
  baseUrl: string,
  tokenName: string,
  payload: Record<string, unknown>
): Promise<string> {
  const created = await json(baseUrl, '/api/market/provider/products', {
    method: 'POST',
    headers: { Authorization: `Bearer ${tokenName}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const productId = created.body.product.id as string;
  await json(baseUrl, `/api/market/admin/products/${productId}/decision`, {
    method: 'POST',
    headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
    body: JSON.stringify({ publicationStatus: 'publicado', featured: true, reviewNotes: 'OK' }),
  });
  return productId;
}

describe('zoovio market pricing and settlements', () => {
  it('calculates provider shipping, coupons, commissions and payouts on the server', () => {
    assert.equal(shippingForProvider(40000), 8900);
    assert.equal(shippingForProvider(150000), 0);
    assert.equal(commissionForAmount(100000), 10000);
    const settlement = settlementForSuborder({
      providerId: 'providerA',
      suborderId: 'sub1',
      merchandiseSubtotalCop: 100000,
      discountCop: 10000,
      shippingCop: 8900,
    });
    assert.equal(settlement.commissionCop, 9000);
    assert.equal(settlement.providerPayoutCop, 89900);

    const provider: MarketProviderRecord = {
      id: 'providerA',
      ownerUid: 'providerA',
      commercialName: 'NutriPatas',
      vendorType: 'proveedor_nutricion',
      description: 'Desc',
      city: 'Bogotá',
      neighborhood: '',
      specialty: '',
      categories: ['alimentacion'],
      species: ['perro'],
      status: 'aprobado',
      nit: '900',
      contactName: 'Ana',
      contactEmail: 'ana@test',
      contactPhone: '3001234567',
      address: 'Calle 1',
      reviewedByUid: '',
      reviewNotes: '',
      createdAtIso: '',
      updatedAtIso: '',
    };
    const product: MarketProductRecord = {
      id: 'p1',
      providerId: 'providerA',
      name: 'Croquetas',
      description: 'Alimento',
      photoUrls: [],
      categoryId: 'alimentacion',
      subcategory: '',
      brand: 'NutriPatas',
      priceCop: 60000,
      stock: 3,
      species: ['perro'],
      publicationStatus: 'publicado',
      featured: false,
      reviewedByUid: '',
      reviewNotes: '',
      createdAtIso: '',
      updatedAtIso: '',
    };
    const promotion: MarketPromotionRecord = {
      id: 'promo',
      code: 'ZOOVIO10',
      type: 'percent',
      value: 10,
      minSubtotalCop: 50000,
      providerId: '',
      active: true,
      startsAtIso: '2026-01-01T00:00:00.000Z',
      endsAtIso: '2027-12-31T23:59:59.000Z',
      createdAtIso: '',
      updatedAtIso: '',
    };
    const quote = quoteCart({
      buyerUid: 'owner1',
      items: [{ productId: 'p1', providerId: 'providerA', quantity: 1 }],
      couponCode: 'ZOOVIO10',
      productsById: new Map([[product.id, product]]),
      providersById: new Map([[provider.id, provider]]),
      promotions: [promotion],
      nowIso: '2026-06-01T00:00:00.000Z',
    });
    assert.equal('error' in quote, false);
    if ('error' in quote) return;
    assert.equal(quote.discountCop, 6000);
    assert.equal(quote.totalCop, 60000 - 6000 + 8900);
  });
});

describe('zoovio market webhook signatures', () => {
  it('accepts a valid Wompi checksum and rejects tampering', () => {
    const secret = 'evt_test_secret';
    const payload: WompiEventPayload = {
      event: 'transaction.updated',
      timestamp: 1530291411,
      data: {
        transaction: {
          id: 'tx_1',
          status: 'APPROVED',
          amount_in_cents: 4490000,
          reference: 'ZV-order',
        },
      },
      signature: {
        properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
        checksum: '',
      },
    };
    payload.signature!.checksum = buildWompiEventChecksum(payload, secret);
    assert.equal(verifyWompiEventSignature(payload, secret), true);
    payload.data!.transaction!.amount_in_cents = 1;
    assert.equal(verifyWompiEventSignature(payload, secret), false);
    assert.equal(
      buildWompiIntegritySignature({
        reference: 'ZV-order',
        amountInCents: 4490000,
        currency: 'COP',
        integritySecret: 'int_secret',
      }).length,
      64
    );
  });
});

describe('zoovio market cart, checkout, inventory and payments', () => {
  it('builds a multi-vendor cart, ignores client prices, and splits suborders', async () => {
    await withServer(async (baseUrl, store) => {
      await approveProvider(baseUrl, 'provider-a', 'providerA');
      await approveProvider(baseUrl, 'provider-b', 'providerB', {
        commercialName: 'Boutique Huella',
        nit: '900999888',
        vendorType: 'boutique_bienestar',
      });
      const foodId = await publishProduct(baseUrl, 'provider-a', {
        name: 'Croquetas adultas',
        description: 'Alimento completo para perros adultos de raza mediana.',
        categoryId: 'alimentacion',
        brand: 'NutriPatas',
        priceCop: 89000,
        stock: 4,
        species: ['perro'],
      });
      const bedId = await publishProduct(baseUrl, 'provider-b', {
        name: 'Cama ortopédica',
        description: 'Cama viscoelástica para perros y gatos de tamaño mediano.',
        categoryId: 'accesorios',
        brand: 'Huella',
        priceCop: 129000,
        stock: 3,
        species: ['perro'],
      });

      const unauth = await json(baseUrl, '/api/market/cart');
      assert.equal(unauth.status, 401);

      await json(baseUrl, '/api/market/cart/items', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: foodId, quantity: 1, priceCop: 1 }),
      });
      const cart = await json(baseUrl, '/api/market/cart/items', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: bedId, quantity: 1 }),
      });
      assert.equal(cart.status, 201);
      assert.equal(cart.body.quote.providers.length, 2);
      assert.equal(cart.body.quote.merchandiseSubtotalCop, 218000);

      const coupon = await json(baseUrl, '/api/market/cart/coupon', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ couponCode: 'ZOOVIO10' }),
      });
      assert.equal(coupon.body.quote.couponApplied, true);

      const tampered = await json(baseUrl, '/api/market/checkout', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: 'checkout-key-1',
          shippingAddress: 'Calle 10 # 20-30',
          shippingCity: 'Bogotá',
          shippingPhone: '3001234567',
          clientTotalCop: 100,
        }),
      });
      assert.equal(tampered.status, 409);

      const checkout = await json(baseUrl, '/api/market/checkout', {
        method: 'POST',
        headers: {
          Authorization: 'Bearer owner-token',
          'Content-Type': 'application/json',
          'Idempotency-Key': 'checkout-key-1',
        },
        body: JSON.stringify({
          idempotencyKey: 'checkout-key-1',
          shippingAddress: 'Calle 10 # 20-30',
          shippingCity: 'Bogotá',
          shippingPhone: '3001234567',
        }),
      });
      assert.equal(checkout.status, 201);
      assert.equal(checkout.body.suborders.length, 2);
      assert.equal(checkout.body.order.status, 'pendiente_pago');
      assert.equal(checkout.body.order.totalCop, coupon.body.quote.totalCop);

      const replay = await json(baseUrl, '/api/market/checkout', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          idempotencyKey: 'checkout-key-1',
          shippingAddress: 'Calle 10 # 20-30',
          shippingCity: 'Bogotá',
          shippingPhone: '3001234567',
        }),
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.order.id, checkout.body.order.id);
      assert.equal(replay.body.replayed, true);

      const reserved = await store.getInventory(foodId);
      assert.equal(reserved?.reservedStock, 1);

      const providerAOrders = await json(baseUrl, '/api/market/provider/orders', {
        headers: { Authorization: 'Bearer provider-a' },
      });
      const providerBOrders = await json(baseUrl, '/api/market/provider/orders', {
        headers: { Authorization: 'Bearer provider-b' },
      });
      assert.equal(providerAOrders.body.suborders.length, 1);
      assert.equal(providerBOrders.body.suborders.length, 1);
      assert.equal(providerAOrders.body.suborders[0].providerId, 'providerA');
      assert.equal(providerBOrders.body.suborders[0].providerId, 'providerB');
      assert.notEqual(providerAOrders.body.suborders[0].id, providerBOrders.body.suborders[0].id);

      const steal = await json(baseUrl, `/api/market/provider/orders/${providerAOrders.body.suborders[0].id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'preparando' }),
      });
      assert.equal(steal.status, 404);

      const buyerOrders = await json(baseUrl, '/api/market/orders', {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(buyerOrders.body.orders.length, 1);

      const otherBuyer = await json(baseUrl, `/api/market/orders/${checkout.body.order.id}`, {
        headers: { Authorization: 'Bearer owner-2' },
      });
      assert.equal(otherBuyer.status, 404);

      const payment = await json(baseUrl, '/api/market/payments/init', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: checkout.body.order.id, amountCop: checkout.body.order.totalCop }),
      });
      assert.equal(payment.status, 200);
      assert.equal(payment.body.checkout.status, 'pasarela_no_configurada');
      assert.equal(payment.body.payment.status, 'pendiente_configuracion');
      const stillPending = await store.getOrder(checkout.body.order.id);
      assert.equal(stillPending?.status, 'pendiente_pago');

      const webhook = await json(baseUrl, '/api/market/payments/webhook', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ event: 'transaction.updated' }),
      });
      assert.equal(webhook.status, 503);
      const unpaid = await store.getOrder(checkout.body.order.id);
      assert.equal(unpaid?.status, 'pendiente_pago');

      const cancelled = await json(baseUrl, `/api/market/orders/${checkout.body.order.id}/cancel`, {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(cancelled.status, 200);
      const released = await store.getInventory(foodId);
      assert.equal(released?.reservedStock, 0);
    });
  });

  it('prevents overselling the last unit under concurrent checkouts', async () => {
    await withServer(async (baseUrl, store) => {
      await approveProvider(baseUrl, 'provider-a', 'providerA');
      const foodId = await publishProduct(baseUrl, 'provider-a', {
        name: 'Croquetas adultas',
        description: 'Alimento completo para perros adultos de raza mediana.',
        categoryId: 'alimentacion',
        brand: 'NutriPatas',
        priceCop: 89000,
        stock: 1,
        species: ['perro'],
      });
      await json(baseUrl, '/api/market/cart/items', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: foodId, quantity: 1 }),
      });
      await json(baseUrl, '/api/market/cart/items', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-2', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: foodId, quantity: 1 }),
      });
      const payload = {
        shippingAddress: 'Calle 10 # 20-30',
        shippingCity: 'Bogotá',
        shippingPhone: '3001234567',
      };
      const [first, second] = await Promise.all([
        json(baseUrl, '/api/market/checkout', {
          method: 'POST',
          headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, idempotencyKey: 'concurrent-a' }),
        }),
        json(baseUrl, '/api/market/checkout', {
          method: 'POST',
          headers: { Authorization: 'Bearer owner-2', 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...payload, idempotencyKey: 'concurrent-b' }),
        }),
      ]);
      const statuses = [first.status, second.status].sort();
      assert.deepEqual(statuses, [201, 409]);
      const inventory = await store.getInventory(foodId);
      assert.equal(inventory?.reservedStock, 1);
      assert.equal((inventory?.stock || 0) - (inventory?.reservedStock || 0), 0);
    });
  });

  it('marks an order paid only after a signed webhook and keeps duplicate events idempotent', async () => {
    const previous = {
      WOMPI_PUBLIC_KEY: process.env.WOMPI_PUBLIC_KEY,
      WOMPI_PRIVATE_KEY: process.env.WOMPI_PRIVATE_KEY,
      WOMPI_EVENTS_SECRET: process.env.WOMPI_EVENTS_SECRET,
      WOMPI_INTEGRITY_SECRET: process.env.WOMPI_INTEGRITY_SECRET,
    };
    process.env.WOMPI_PUBLIC_KEY = 'pub_test_demo';
    process.env.WOMPI_PRIVATE_KEY = 'prv_test_demo';
    process.env.WOMPI_EVENTS_SECRET = 'evt_test_secret';
    process.env.WOMPI_INTEGRITY_SECRET = 'int_test_secret';
    try {
      await withServer(async (baseUrl, store) => {
        await approveProvider(baseUrl, 'provider-a', 'providerA');
        const foodId = await publishProduct(baseUrl, 'provider-a', {
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos de raza mediana.',
          categoryId: 'alimentacion',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 2,
          species: ['perro'],
        });
        await json(baseUrl, '/api/market/cart/items', {
          method: 'POST',
          headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
          body: JSON.stringify({ productId: foodId, quantity: 1 }),
        });
        const checkout = await json(baseUrl, '/api/market/checkout', {
          method: 'POST',
          headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
          body: JSON.stringify({
            idempotencyKey: 'paid-order-1',
            shippingAddress: 'Calle 10 # 20-30',
            shippingCity: 'Bogotá',
            shippingPhone: '3001234567',
          }),
        });
        const payment = await json(baseUrl, '/api/market/payments/init', {
          method: 'POST',
          headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderId: checkout.body.order.id, amountCop: checkout.body.order.totalCop }),
        });
        assert.equal(payment.body.checkout.status, 'iniciado');
        assert.equal((await store.getOrder(checkout.body.order.id))?.status, 'pendiente_pago');

        const bad = await json(baseUrl, '/api/market/payments/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            event: 'transaction.updated',
            timestamp: 1530291411,
            data: { transaction: { id: 'tx_bad', status: 'APPROVED', amount_in_cents: payment.body.payment.amountInCents, reference: payment.body.payment.reference } },
            signature: { properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'], checksum: '00' },
          }),
        });
        assert.equal(bad.status, 401);
        assert.equal((await store.getOrder(checkout.body.order.id))?.status, 'pendiente_pago');

        const payload: WompiEventPayload = {
          event: 'transaction.updated',
          timestamp: 1530291411,
          data: {
            transaction: {
              id: 'tx_ok',
              status: 'APPROVED',
              amount_in_cents: payment.body.payment.amountInCents,
              reference: payment.body.payment.reference,
            },
          },
          signature: {
            properties: ['transaction.id', 'transaction.status', 'transaction.amount_in_cents'],
            checksum: '',
          },
        };
        payload.signature!.checksum = buildWompiEventChecksum(payload, 'evt_test_secret');
        const ok = await json(baseUrl, '/api/market/payments/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        assert.equal(ok.status, 200);
        assert.equal((await store.getOrder(checkout.body.order.id))?.status, 'pagado');
        const inventory = await store.getInventory(foodId);
        assert.equal(inventory?.stock, 1);
        assert.equal(inventory?.reservedStock, 0);

        const duplicate = await json(baseUrl, '/api/market/payments/webhook', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        assert.equal(duplicate.status, 200);
        assert.equal(duplicate.body.duplicate, true);
        assert.equal((await store.getInventory(foodId))?.stock, 1);

        const adminPayments = await json(baseUrl, '/api/market/admin/payments', {
          headers: { Authorization: 'Bearer admin-token' },
        });
        assert.equal(adminPayments.status, 200);
        assert.equal(adminPayments.body.settlements.length >= 1, true);
        assert.equal(adminPayments.body.settlements[0].commissionCop > 0, true);
      });
    } finally {
      for (const [key, value] of Object.entries(previous)) {
        if (value == null) delete process.env[key];
        else process.env[key] = value;
      }
    }
  });
});
