import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';

function token(uid: string): DecodedIdToken {
  return {
    uid,
    email: `${uid}@zoovio.test`,
    email_verified: true,
    aud: 'test',
    auth_time: 1,
    exp: 999999,
    firebase: { identities: {}, sign_in_provider: 'password' },
    iat: 1,
    iss: 'test',
    sub: uid,
  } as DecodedIdToken;
}

async function withServer(
  handler: (baseUrl: string) => Promise<void>,
  generateMarketAiJson?: (params: { systemInstruction: string; userPrompt: string }) => Promise<string | null>
) {
  const store = createMemoryMarketStore(true, true);
  const app = express();
  app.use(express.json());
  let hits = 0;
  app.use(
    '/api/market',
    createMarketApiRouter({
      store,
      requireSession: async (authHeader) => {
        const match = /^Bearer\s+(.+)$/.exec(authHeader || '');
        if (!match) throw new Error('INVALID_SESSION');
        if (match[1] === 'owner-token') return token('owner1');
        if (match[1] === 'provider-a') return token('demoProviderA');
        throw new Error('INVALID_SESSION');
      },
      isAdminAccount: async () => false,
      checkRateLimit: () => {
        hits += 1;
        return hits < 40;
      },
      generateMarketAiJson,
    })
  );
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('No server address');
  try {
    await handler(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
}

async function json(baseUrl: string, path: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, init);
  const body = await response.json().catch(() => ({}));
  return { status: response.status, body };
}

describe('zoovio market AI API', () => {
  it('requires a Firebase token and never returns clinical fields', async () => {
    await withServer(async (baseUrl) => {
      const unauth = await json(baseUrl, '/api/market/ai/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: 'alimento para perro' }),
      });
      assert.equal(unauth.status, 401);

      const search = await json(baseUrl, '/api/market/ai/search', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: 'alimento para cachorro',
          allergies: ['pollo'],
          pets: [{ petName: 'Luna', species: 'perro', lifeStage: 'cachorro' }],
        }),
      });
      assert.equal(search.status, 200);
      assert.equal(search.body.fallback, true);
      assert.ok(Array.isArray(search.body.products));
      assert.ok(search.body.products.some((item: { id: string }) => item.id === 'demoProdPuppy'));
      assert.equal(JSON.stringify(search.body).includes('allergies'), false);
      assert.equal(JSON.stringify(search.body).includes('pollo'), false);
    });
  });

  it('blocks diagnosis requests and compares published products', async () => {
    await withServer(async (baseUrl) => {
      const blocked = await json(baseUrl, '/api/market/ai/assistant', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: 'Diagnostica a mi perro y prescribe un antibiótico' }),
      });
      assert.equal(blocked.status, 200);
      assert.equal(blocked.body.blocked, true);
      assert.match(String(blocked.body.reply), /veterinario/i);
      assert.deepEqual(blocked.body.products, []);

      const compared = await json(baseUrl, '/api/market/ai/compare', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productIds: ['demoProdFood', 'demoProdPuppy'],
          pets: [{ petName: 'Luna', species: 'perro' }],
        }),
      });
      assert.equal(compared.status, 200);
      assert.equal(compared.body.columns.length, 2);
      assert.ok(compared.body.recommendedProductId);
    });
  });

  it('falls back when Gemini is unavailable and keeps provider isolation', async () => {
    await withServer(async (baseUrl) => {
      const reco = await json(baseUrl, '/api/market/ai/recommendations', {
        method: 'POST',
        headers: { Authorization: 'Bearer owner-token', 'Content-Type': 'application/json' },
        body: JSON.stringify({ pets: [{ petName: 'Luna', species: 'perro', lifeStage: 'adulto' }] }),
      });
      assert.equal(reco.status, 200);
      assert.equal(reco.body.fallback, true);
      assert.ok(reco.body.recommendations.length > 0);
      assert.ok(
        reco.body.recommendations.every((item: { compatibility: Array<{ compatible: boolean }> }) =>
          item.compatibility.every((mark) => mark.compatible)
        )
      );

      const providerPeek = await json(baseUrl, '/api/market/ai/recommendations', {
        method: 'POST',
        headers: { Authorization: 'Bearer provider-a', 'Content-Type': 'application/json' },
        body: JSON.stringify({ pets: [{ petName: 'Luna', species: 'perro' }] }),
      });
      assert.equal(providerPeek.status, 200);
      assert.equal(JSON.stringify(providerPeek.body).includes('chronicConditions'), false);
    }, async () => null);
  });
});
