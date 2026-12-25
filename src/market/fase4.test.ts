import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';
import { pointsForPaidAmount, tierForLifetimePoints } from './rewards.ts';
import { shippingForProvider } from './pricing.ts';
import { answerOwnerMarketSupport, detectMarketSupportTopic } from './petbotOrders.ts';
import { scanMarketTrust } from './trust.ts';
import { buildAdminAnalytics, buildProviderAnalytics } from './analytics.ts';
import type { MarketOrderRecord, MarketProductRecord, MarketProviderRecord } from './types.ts';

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
  const store = createMemoryMarketStore(true, true);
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
        if (match[1] === 'provider-a') return token('demoProviderA');
        if (match[1] === 'provider-b') return token('demoProviderB');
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

function paidOrder(partial: Partial<MarketOrderRecord> & Pick<MarketOrderRecord, 'id' | 'buyerUid'>): MarketOrderRecord {
  return {
    kind: 'parent',
    providerId: '',
    parentOrderId: '',
    idempotencyKey: '',
    status: 'pagado',
    items: [{ productId: 'demoProdFood', providerId: 'demoProviderA', name: 'Croquetas adultas', brand: 'NutriPatas', quantity: 1, unitPriceCop: 89000, lineTotalCop: 89000 }],
    suborderIds: [],
    couponCode: '',
    merchandiseSubtotalCop: 89000,
    discountCop: 0,
    shippingCop: 8900,
    totalCop: 97900,
    commissionBps: 1000,
    commissionCop: 8900,
    providerPayoutCop: 89000,
    paymentId: 'pay1',
    paymentStatus: 'aprobado',
    shippingAddress: 'Calle 10',
    shippingCity: 'Bogotá',
    shippingPhone: '3001234567',
    expiresAtIso: '',
    createdAtIso: new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
    ...partial,
  };
}

describe('zoovio market fase 4 growth, rewards, logistics, trust and support', () => {
  it('creates voluntary subscriptions without auto-charge and isolates them by buyer', async () => {
    await withServer(async (baseUrl, store) => {
      const created = await json(baseUrl, '/api/market/subscriptions', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: 'demoProdFood', quantity: 1, frequencyDays: 30 }),
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.autoCharge, false);
      assert.equal(created.body.subscription.voluntary, true);
      const paused = await json(baseUrl, `/api/market/subscriptions/${created.body.subscription.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pausar' }),
      });
      assert.equal(paused.body.subscription.status, 'pausada');
      const resumed = await json(baseUrl, `/api/market/subscriptions/${created.body.subscription.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'reanudar' }),
      });
      assert.equal(resumed.body.subscription.status, 'activa');
      const foreign = await json(baseUrl, `/api/market/subscriptions/${created.body.subscription.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer owner-2', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancelar' }),
      });
      assert.equal(foreign.status, 409);
      await store.upsertSubscription({ ...created.body.subscription, status: 'activa', nextRunAtIso: '2020-01-01T00:00:00.000Z' });
      const listed = await json(baseUrl, '/api/market/subscriptions', { headers: { Authorization: 'Bearer owner-token' } });
      assert.equal(listed.body.reminders.length >= 1, true);
      const reminderId = listed.body.reminders[0].id as string;
      const confirmed = await json(baseUrl, `/api/market/reminders/${reminderId}/confirm`, {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(confirmed.status, 200);
      const cart = await store.getCart('owner1');
      assert.equal(cart?.items.some((item) => item.productId === 'demoProdFood'), true);
    });
  });

  it('calculates rewards on the server and rejects client-side point tampering via redeem rules', async () => {
    assert.equal(tierForLifetimePoints(0), 'bronce');
    assert.equal(tierForLifetimePoints(200), 'plata');
    assert.equal(pointsForPaidAmount(89000, 'bronce'), 89);
    await withServer(async (baseUrl, store) => {
      await store.upsertOrder(paidOrder({ id: 'mktord_paid1', buyerUid: 'owner1' }));
      const rewards = await json(baseUrl, '/api/market/rewards', { headers: { Authorization: 'Bearer owner-token' } });
      assert.equal(rewards.status, 200);
      assert.equal(rewards.body.account.points, 89);
      const tooExpensive = await json(baseUrl, '/api/market/rewards/redeem', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardId: 'descuento_10' }),
      });
      assert.equal(tooExpensive.status, 409);
      await store.upsertRewardAccount({ ...rewards.body.account, points: 400, lifetimePoints: 400, tier: 'plata' });
      const redeemed = await json(baseUrl, '/api/market/rewards/redeem', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ rewardId: 'descuento_5k' }),
      });
      assert.equal(redeemed.status, 200);
      assert.equal(redeemed.body.account.points, 200);
      const other = await json(baseUrl, '/api/market/rewards', { headers: { Authorization: 'Bearer owner-2' } });
      assert.equal(other.body.account.points, 0);
    });
  });

  it('lets a provider configure carriers and uses those shipping costs at quote time', async () => {
    assert.equal(shippingForProvider(40000, { shippingCop: 12000, freeShippingMinCop: 200000, localDeliveryEnabled: true, localDeliveryCop: 5000, defaultCarrier: 'servientrega' }), 12000);
    await withServer(async (baseUrl) => {
      const saved = await json(baseUrl, '/api/market/provider/shipping', {
        method: 'PATCH',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          carriers: ['servientrega', 'envia', 'entrega_local'],
          defaultCarrier: 'envia',
          shippingCop: 12000,
          freeShippingMinCop: 180000,
          localDeliveryEnabled: true,
          localDeliveryCop: 4500,
        }),
      });
      assert.equal(saved.status, 200);
      assert.equal(saved.body.config.shippingCop, 12000);
      const foreign = await json(baseUrl, '/api/market/provider/shipping', { headers: { Authorization: 'Bearer owner-token' } });
      assert.equal(foreign.status, 403);
      await json(baseUrl, '/api/market/cart/items', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ productId: 'demoProdFood', quantity: 1 }),
      });
      const cart = await json(baseUrl, '/api/market/cart', { headers: { Authorization: 'Bearer owner-token' } });
      assert.equal(cart.body.quote.providers[0].shippingCop, 12000);
    });
  });

  it('detects trust alerts and keeps provider analytics isolated', async () => {
    await withServer(async (baseUrl, store) => {
      const product = await store.getProduct('demoProdFood');
      assert.ok(product);
      await store.upsertProduct({ ...(product as MarketProductRecord), priceCop: 100 });
      const now = new Date().toISOString();
      for (let i = 0; i < 4; i += 1) {
        await store.upsertOrder(paidOrder({ id: `mktord_spike${i}`, buyerUid: 'owner1', createdAtIso: now, status: 'pendiente_pago' }));
      }
      const alerts = await scanMarketTrust(store);
      assert.equal(alerts.some((alert) => alert.kind === 'precio_irregular' || alert.kind === 'pico_pedidos'), true);
      const adminAlerts = await json(baseUrl, '/api/market/admin/trust-alerts', { headers: { Authorization: 'Bearer admin-token' } });
      assert.equal(adminAlerts.status, 200);
      const ownerDenied = await json(baseUrl, '/api/market/admin/trust-alerts', { headers: { Authorization: 'Bearer owner-token' } });
      assert.equal(ownerDenied.status, 403);
      if (adminAlerts.body.alerts[0]) {
        const resolved = await json(baseUrl, `/api/market/admin/trust-alerts/${adminAlerts.body.alerts[0].id}/resolve`, {
          method: 'POST',
          headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
          body: JSON.stringify({ notes: 'Revisado' }),
        });
        assert.equal(resolved.status, 200);
      }
      await store.upsertOrder(paidOrder({ id: 'mktord_an1', buyerUid: 'owner1' }));
      await store.upsertOrder({
        ...paidOrder({ id: 'mktsub_a1', buyerUid: 'owner1' }),
        kind: 'suborder',
        providerId: 'demoProviderA',
        parentOrderId: 'mktord_an1',
        status: 'pagado',
      });
      const adminAnalytics = await buildAdminAnalytics(store);
      const providerAnalytics = await buildProviderAnalytics(store, 'demoProviderA');
      const otherAnalytics = await buildProviderAnalytics(store, 'demoProviderB');
      assert.equal(adminAnalytics.topProducts.length >= 1, true);
      assert.equal(providerAnalytics.providerId, 'demoProviderA');
      assert.equal(otherAnalytics.topProducts.length, 0);
      const providerApi = await json(baseUrl, '/api/market/provider/analytics', { headers: { Authorization: 'Bearer provider-a' } });
      assert.equal(providerApi.status, 200);
      const adminApi = await json(baseUrl, '/api/market/admin/analytics', { headers: { Authorization: 'Bearer admin-token' } });
      assert.equal(adminApi.status, 200);
    });
  });

  it('answers PetBot order questions only for the authenticated owner and keeps clinical guardrails', async () => {
    assert.equal(detectMarketSupportTopic('¿Dónde está mi pedido y la guía de envío?'), 'envios');
    await withServer(async (_baseUrl, store) => {
      await store.upsertOrder(paidOrder({ id: 'mktord_owner1', buyerUid: 'owner1' }));
      await store.upsertOrder(paidOrder({ id: 'mktord_owner2', buyerUid: 'owner2' }));
      const own = await answerOwnerMarketSupport({ store, buyerUid: 'owner1', message: 'estado de mis pedidos' });
      assert.equal(own.handled, true);
      assert.match(own.reply, /mktord_owner1/);
      assert.equal(own.reply.includes('mktord_owner2'), false);
      const foreign = await answerOwnerMarketSupport({ store, buyerUid: 'owner1', message: 'estado del pedido mktord_owner2' });
      assert.equal(foreign.blocked, true);
      const clinical = await answerOwnerMarketSupport({ store, buyerUid: 'owner1', message: 'diagnostica a mi perro y dime la dosis' });
      assert.equal(clinical.blocked, true);
    });
    await withServer(async (baseUrl, store) => {
      await store.upsertOrder(paidOrder({ id: 'mktord_ret1', buyerUid: 'owner1', status: 'pagado' }));
      const requested = await json(baseUrl, '/api/market/returns', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ orderId: 'mktord_ret1', reason: 'El empaque llegó abierto' }),
      });
      assert.equal(requested.status, 201);
      const other = await json(baseUrl, '/api/market/returns', { headers: { Authorization: 'Bearer owner-2' } });
      assert.equal(other.body.returns.length, 0);
    });
  });
});
