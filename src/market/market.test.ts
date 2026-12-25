import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { filterCatalogProducts, getRelatedProducts } from './catalog.ts';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';
import type { MarketProductRecord, MarketProviderRecord } from './types.ts';
import {
  detectImageMime,
  validatePriceCop,
  validateProductInput,
  validateProviderApplication,
  validateStock,
  validateUploadedPhoto,
} from './validation.ts';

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

describe('zoovio market validation', () => {
  it('rejects unsafe prices, stock and provider payloads', () => {
    assert.equal(validatePriceCop(99), null);
    assert.equal(validatePriceCop(1500.5), null);
    assert.equal(validatePriceCop(25000), 25000);
    assert.equal(validateStock(-1), null);
    assert.equal(validateStock(12), 12);
    assert.equal('error' in validateProviderApplication({ commercialName: 'A' }), true);
    assert.equal('error' in validateProductInput({ name: 'Croquetas', priceCop: 10 }), true);
  });

  it('accepts a complete provider application and product payload', () => {
    const provider = validateProviderApplication(application);
    assert.equal('error' in provider, false);
    const product = validateProductInput({
      name: 'Croquetas adultas',
      description: 'Alimento completo para perros adultos de raza mediana.',
      categoryId: 'alimentacion',
      subcategory: 'Alimento seco',
      brand: 'NutriPatas',
      priceCop: 89000,
      stock: 14,
      species: ['perro'],
    });
    assert.equal('error' in product, false);
  });

  it('validates image magic bytes and rejects mismatched files', () => {
    const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xdb, 0x00]);
    assert.equal(detectImageMime(jpeg), 'image/jpeg');
    const ok = validateUploadedPhoto({ buffer: jpeg, declaredMime: 'image/jpeg', fileName: 'foto.jpg' });
    assert.equal('error' in ok, false);
    const bad = validateUploadedPhoto({
      buffer: Buffer.from('not-an-image'),
      declaredMime: 'image/jpeg',
      fileName: 'foto.jpg',
    });
    assert.equal('error' in bad, true);
  });
});

describe('zoovio market catalog helpers', () => {
  const provider: MarketProviderRecord = {
    id: 'providerA',
    ownerUid: 'providerA',
    commercialName: 'NutriPatas',
    vendorType: 'proveedor_nutricion',
    description: 'Desc',
    city: 'Bogotá',
    neighborhood: 'Chapinero',
    specialty: 'Nutrición',
    categories: ['alimentacion'],
    species: ['perro'],
    status: 'aprobado',
    nit: '900',
    contactName: 'Ana',
    contactEmail: 'ana@test',
    contactPhone: '3001234567',
    address: 'Calle 1',
    reviewedByUid: 'admin1',
    reviewNotes: '',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    updatedAtIso: '2026-01-01T00:00:00.000Z',
  };
  const published: MarketProductRecord = {
    id: 'p1',
    providerId: 'providerA',
    name: 'Croquetas',
    description: 'Alimento seco',
    photoUrls: [],
    categoryId: 'alimentacion',
    subcategory: 'Alimento seco',
    brand: 'NutriPatas',
    priceCop: 50000,
    stock: 4,
    species: ['perro'],
    publicationStatus: 'publicado',
    featured: true,
    reviewedByUid: 'admin1',
    reviewNotes: '',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    updatedAtIso: '2026-01-01T00:00:00.000Z',
  };

  it('hides unpublished products and unapproved providers from the public catalog', () => {
    const providers = new Map([[provider.id, provider]]);
    const hidden = { ...published, id: 'p2', publicationStatus: 'pendiente_revision' as const };
    const pendingProvider = { ...provider, id: 'providerB', status: 'pendiente_revision' as const };
    const foreign = { ...published, id: 'p3', providerId: 'providerB' };
    const result = filterCatalogProducts(
      [published, hidden, foreign],
      new Map([...providers, [pendingProvider.id, pendingProvider]]),
      { q: 'croquetas', species: 'perro' }
    );
    assert.deepEqual(result.map((item) => item.id), ['p1']);
  });

  it('returns related products from the same category first', () => {
    const related = getRelatedProducts(published, [
      published,
      { ...published, id: 'p2', name: 'Snack', categoryId: 'alimentacion', featured: false },
      { ...published, id: 'p3', name: 'Cama', categoryId: 'accesorios', brand: 'Otra', featured: false },
    ]);
    assert.equal(related[0]?.id, 'p2');
  });
});

describe('zoovio market API authorization and isolation', () => {
  it('requires a valid token for provider application and admin routes', async () => {
    await withServer(async (baseUrl) => {
      const unauth = await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(application),
      });
      assert.equal(unauth.status, 401);

      const ownerAdmin = await json(baseUrl, '/api/market/admin/providers', {
        headers: { Authorization: 'Bearer owner-token' },
      });
      assert.equal(ownerAdmin.status, 403);
    });
  });

  it('lets only approved providers publish products and isolates catalogs by provider', async () => {
    await withServer(async (baseUrl, store) => {
      const applyA = await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify(application),
      });
      assert.equal(applyA.status, 201);

      const blockedCreate = await json(baseUrl, '/api/market/provider/products', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos de raza mediana.',
          categoryId: 'alimentacion',
          subcategory: 'Alimento seco',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 10,
          species: ['perro'],
        }),
      });
      assert.equal(blockedCreate.status, 403);

      const approve = await json(baseUrl, '/api/market/admin/providers/providerA/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado', reviewNotes: 'Documentación completa' }),
      });
      assert.equal(approve.status, 200);

      const created = await json(baseUrl, '/api/market/provider/products', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos de raza mediana.',
          categoryId: 'alimentacion',
          subcategory: 'Alimento seco',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 10,
          species: ['perro'],
        }),
      });
      assert.equal(created.status, 201);
      const productId = created.body.product.id as string;

      const publicBefore = await json(baseUrl, '/api/market/products');
      assert.equal(publicBefore.body.products.length, 0);

      const moderate = await json(baseUrl, `/api/market/admin/products/${productId}/decision`, {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ publicationStatus: 'publicado', featured: true, reviewNotes: 'OK' }),
      });
      assert.equal(moderate.status, 200);

      const publicAfter = await json(baseUrl, '/api/market/products?q=croquetas&species=perro');
      assert.equal(publicAfter.body.products.length, 1);
      const publicProvider = publicAfter.body.providers.find((item: { commercialName: string }) => item.commercialName === 'NutriPatas SAS');
      assert.ok(publicProvider?.id);
      assert.notEqual(publicProvider.id, 'providerA');
      assert.equal('ownerUid' in publicProvider, false);
      assert.equal('reviewedByUid' in publicProvider, false);
      assert.equal('reviewNotes' in publicProvider, false);
      assert.equal(publicAfter.body.products[0].providerId, publicProvider.id);
      assert.equal('reviewedByUid' in publicAfter.body.products[0], false);
      assert.equal('reviewNotes' in publicAfter.body.products[0], false);
      assert.equal(JSON.stringify(publicAfter.body).includes('providerA'), false);
      const publicDetail = await json(baseUrl, `/api/market/products/${productId}`);
      assert.equal(publicDetail.status, 200);
      assert.equal(publicDetail.body.product.providerId, publicProvider.id);
      assert.equal('ownerUid' in publicDetail.body.provider, false);
      assert.equal('reviewedByUid' in publicDetail.body.product, false);
      assert.equal('reviewNotes' in publicDetail.body.product, false);
      assert.equal(publicAfter.body.providers[0].nit, undefined);

      await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...application, commercialName: 'Otra Tienda', nit: '900999888' }),
      });
      await json(baseUrl, '/api/market/admin/providers/providerB/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado', reviewNotes: 'OK' }),
      });

      const steal = await json(baseUrl, `/api/market/provider/products/${productId}`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Producto robado',
          description: 'Intento de modificar el inventario de otro proveedor.',
          categoryId: 'alimentacion',
          subcategory: 'Alimento seco',
          brand: 'Hack',
          priceCop: 1000,
          stock: 1,
          species: ['perro'],
        }),
      });
      assert.equal(steal.status, 404);

      const stockHack = await json(baseUrl, `/api/market/provider/products/${productId}/stock`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ stock: 0 }),
      });
      assert.equal(stockHack.status, 404);

      const ownList = await json(baseUrl, '/api/market/provider/products', {
        headers: { Authorization: 'Bearer provider-b' },
      });
      assert.equal(ownList.status, 200);
      assert.equal(ownList.body.products.length, 0);

      const logs = await store.listAuditLogs();
      assert.equal(logs.some((log) => log.action === 'provider_aprobado'), true);
      assert.equal(logs.some((log) => log.action === 'product_publicado'), true);
    });
  });

  it('lets an approved store draft, publish and pause only its own products and services', async () => {
    await withServer(async (baseUrl) => {
      await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify(application),
      });
      await json(baseUrl, '/api/market/admin/providers/providerA/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado' }),
      });
      const created = await json(baseUrl, '/api/market/provider/products', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos de raza mediana.',
          categoryId: 'alimentacion',
          brand: 'NutriPatas',
          priceCop: 89000,
          stock: 10,
          species: ['perro'],
          publicationIntent: 'borrador',
        }),
      });
      assert.equal(created.status, 201);
      assert.equal(created.body.product.publicationStatus, 'borrador');

      const service = await json(baseUrl, '/api/market/provider/services', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Baño hipoalergénico',
          description: 'Servicio de baño suave para perros y gatos de cualquier tamaño.',
          categoryId: 'servicios',
          priceCop: 45000,
          durationLabel: '45 min',
          species: ['perro', 'gato'],
          publicationIntent: 'publicar',
        }),
      });
      assert.equal(service.status, 201);
      assert.equal(service.body.service.publicationStatus, 'pendiente_revision');

      await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...application, commercialName: 'Otra Tienda', nit: '900999888' }),
      });
      await json(baseUrl, '/api/market/admin/providers/providerB/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado' }),
      });
      const steal = await json(baseUrl, `/api/market/provider/services/${service.body.service.id}/publication`, {
        method: 'PATCH',
        headers: { Authorization: 'Bearer provider-b', 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'pausar' }),
      });
      assert.equal(steal.status, 404);
    });
  });

  it('rejects client-side price tampering on the server', async () => {
    await withServer(async (baseUrl) => {
      await json(baseUrl, '/api/market/providers/apply', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify(application),
      });
      await json(baseUrl, '/api/market/admin/providers/providerA/decision', {
        method: 'POST',
        headers: { Authorization: 'Bearer admin-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'aprobado' }),
      });
      const tampered = await json(baseUrl, '/api/market/provider/products', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: 'Croquetas adultas',
          description: 'Alimento completo para perros adultos de raza mediana.',
          categoryId: 'alimentacion',
          brand: 'NutriPatas',
          priceCop: -50,
          stock: 10,
          species: ['perro'],
        }),
      });
      assert.equal(tampered.status, 400);
    });
  });
});
