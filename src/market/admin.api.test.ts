import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';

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
        if (match[1] === 'owner-token') return token('owner1');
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
  species: ['perro'],
};

describe('Zoovio Market admin architecture and predictive catalog search', () => {
  it('keeps predictive suggestions public and admin controls restricted', async () => {
    await withServer(async (baseUrl) => {
      const unauthStats = await json(baseUrl, '/api/market/admin/stats');
      assert.equal(unauthStats.status, 401);

      const ownerStats = await json(baseUrl, '/api/market/admin/stats', {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(ownerStats.status, 403);

      const suggest = await json(baseUrl, '/api/market/suggest?q=ali');
      assert.equal(suggest.status, 200);
      assert.equal(suggest.body.source, 'catalog');
      assert.ok(Array.isArray(suggest.body.suggestions));
    });
  });

  it('lets admin manage brands, inventory, promotions, stats and audit filters', async () => {
    await withServer(async (baseUrl, store) => {
      await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify(application),
      });
      await json(baseUrl, '/api/market/admin/providers/providerA/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado', reviewNotes: 'Verificado' }),
      });
      const created = await json(baseUrl, '/api/market/provider/products', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Croquetas premium',
          description: 'Alimento completo para perros adultos.',
          categoryId: 'alimentacion',
          subcategory: 'Alimento seco',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 8,
          species: ['perro'],
          publicationIntent: 'publicar',
        }),
      });
      assert.equal(created.status, 201);
      const productId = created.body.product.id as string;
      await json(baseUrl, `/api/market/admin/products/${productId}/decision`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicationStatus: 'publicado', featured: true, reviewNotes: 'OK' }),
      });

      const brand = await json(baseUrl, '/api/market/admin/brands', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: 'NutriPatas', slug: 'nutripatas', active: true }),
      });
      assert.equal(brand.status, 201);

      const inventory = await json(baseUrl, `/api/market/admin/inventory/${productId}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock: 2 }),
      });
      assert.equal(inventory.status, 200);
      assert.equal(inventory.body.product.stock, 2);

      const paused = await json(baseUrl, `/api/market/admin/products/${productId}/decision`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicationStatus: 'pausado', featured: false, reviewNotes: 'Pausa comercial' }),
      });
      assert.equal(paused.status, 200);
      assert.equal(paused.body.product.publicationStatus, 'pausado');

      const promo = await json(baseUrl, '/api/market/admin/promotions', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: 'MARKET15', type: 'percent', value: 15, minSubtotalCop: 20000, active: true }),
      });
      assert.equal(promo.status, 201);
      const promoOff = await json(baseUrl, `/api/market/admin/promotions/${promo.body.promotion.id}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ active: false }),
      });
      assert.equal(promoOff.status, 200);
      assert.equal(promoOff.body.promotion.active, false);

      const stats = await json(baseUrl, '/api/market/admin/stats', {
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(stats.status, 200);
      assert.equal(stats.body.stats.providersApproved, 1);
      assert.ok(stats.body.stats.productsTotal >= 1);

      const audit = await json(baseUrl, '/api/market/admin/audit-logs?action=brand_created&actorRole=admin', {
        headers: { Authorization: 'Bearer admin-token' },
      });
      assert.equal(audit.status, 200);
      assert.ok(audit.body.logs.some((log: { action: string }) => log.action === 'brand_created'));

      const suspended = await json(baseUrl, '/api/market/admin/providers/providerA/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'suspendido', reviewNotes: 'Control de vendedor' }),
      });
      assert.equal(suspended.status, 200);
      assert.equal(suspended.body.provider.status, 'suspendido');

      const publicAfterSuspend = await json(baseUrl, '/api/market/products');
      assert.equal(publicAfterSuspend.body.products.length, 0);

      const providerPeek = await json(baseUrl, '/api/market/admin/inventory', {
        headers: { Authorization: 'Bearer provider-a' },
      });
      assert.equal(providerPeek.status, 403);

      const stored = await store.getProduct(productId);
      assert.equal(stored?.stock, 2);
    });
  });
});
