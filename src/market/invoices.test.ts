import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import type { DecodedIdToken } from 'firebase-admin/auth';
import {
  annulInvoice,
  buildClinicInvoice,
  buildStoreInvoice,
  filterInvoicesByBogotaMonth,
  formatInvoiceNumber,
  markInvoicePaid,
  summarizeInvoices,
  toInvoiceDto,
  validateInvoiceConcepts,
} from './invoices.ts';
import { createMarketApiRouter } from './router.ts';
import { createMemoryMarketStore } from './store.ts';
import type { MarketOrderRecord, MarketProviderRecord } from './types.ts';

const NOW = '2026-12-26T18:00:00.000Z';

function provider(overrides: Partial<MarketProviderRecord> = {}): MarketProviderRecord {
  return {
    id: 'providerA', publicStoreId: 'store_public_a', ownerUid: 'providerA',
    commercialName: 'NutriPatas SAS', vendorType: 'proveedor_nutricion', description: '',
    city: 'Bogotá', neighborhood: '', specialty: '', categories: [], species: ['perro'],
    status: 'aprobado', nit: '900123456', contactName: '', contactEmail: '', contactPhone: '',
    address: '', reviewedByUid: '', reviewNotes: '', createdAtIso: NOW, updatedAtIso: NOW,
    ...overrides,
  };
}

function suborder(overrides: Partial<MarketOrderRecord> = {}): MarketOrderRecord {
  return {
    id: 'sub_1', kind: 'suborder', buyerUid: 'owner1', providerId: 'providerA',
    parentOrderId: 'ord_1', idempotencyKey: '', status: 'pagado',
    items: [{ productId: 'p1', providerId: 'providerA', name: 'Croquetas', brand: 'Acme', quantity: 2, unitPriceCop: 40000, lineTotalCop: 80000 }],
    suborderIds: [], couponCode: '', merchandiseSubtotalCop: 80000, discountCop: 0,
    shippingCop: 8900, totalCop: 88900, commissionBps: 0, commissionCop: 0,
    providerPayoutCop: 88900, paymentId: 'pay1', paymentStatus: 'aprobado',
    shippingAddress: '', shippingCity: '', shippingPhone: '', expiresAtIso: '',
    createdAtIso: NOW, updatedAtIso: NOW,
    ...overrides,
  };
}

describe('invoice domain', () => {
  it('formats internal numbering without DIAN claims', () => {
    assert.equal(formatInvoiceNumber(2026, 7), 'ZV-2026-000007');
  });

  it('builds a paid store invoice from a paid suborder with COP totals', () => {
    const built = buildStoreInvoice({ id: 'inv1', sequence: 3, provider: provider(), suborder: suborder(), buyerName: 'Jerlin', nowIso: NOW });
    assert.ok(!('error' in built));
    if ('error' in built) return;
    assert.equal(built.number, 'ZV-2026-000003');
    assert.equal(built.status, 'pagada');
    assert.equal(built.totalCop, 88900);
    assert.equal(built.lines[0].description, 'Croquetas (Acme)');
    const dto = toInvoiceDto(built);
    assert.equal('issuerUid' in dto, false);
    assert.equal('buyerUid' in dto, false);
  });

  it('rejects invoicing unpaid or foreign suborders', () => {
    const unpaid = buildStoreInvoice({ id: 'i', sequence: 1, provider: provider(), suborder: suborder({ status: 'pendiente_pago' }), buyerName: '', nowIso: NOW });
    assert.ok('error' in unpaid);
    const foreign = buildStoreInvoice({ id: 'i', sequence: 1, provider: provider(), suborder: suborder({ providerId: 'providerB' }), buyerName: '', nowIso: NOW });
    assert.ok('error' in foreign);
  });

  it('validates clinic concepts and builds an issued invoice', () => {
    assert.ok('error' in validateInvoiceConcepts([]));
    assert.ok('error' in validateInvoiceConcepts([{ description: 'Consulta', quantity: 0, unitPriceCop: 50000 }]));
    assert.ok('error' in validateInvoiceConcepts([{ description: 'Consulta', quantity: 1, unitPriceCop: -1 }]));
    const built = buildClinicInvoice({
      id: 'inv2', sequence: 1, clinicUid: 'vet1', clinicName: 'Clínica Luna', clinicTaxId: '900999',
      buyerUid: 'owner1', buyerName: 'Jerlin', appointmentId: 'appt1', petName: 'Luna',
      concepts: [{ description: 'Consulta general', quantity: 1, unitPriceCop: 60000 }, { description: 'Vacuna', quantity: 2, unitPriceCop: 25000 }],
      nowIso: NOW,
    });
    assert.ok(!('error' in built));
    if ('error' in built) return;
    assert.equal(built.status, 'emitida');
    assert.equal(built.totalCop, 110000);
  });

  it('annulment requires reason, keeps record, blocks later payment', () => {
    const built = buildClinicInvoice({
      id: 'inv3', sequence: 1, clinicUid: 'vet1', clinicName: 'Clínica', clinicTaxId: '',
      buyerUid: 'owner1', buyerName: '', appointmentId: 'a1', petName: '',
      concepts: [{ description: 'Consulta', quantity: 1, unitPriceCop: 10000 }], nowIso: NOW,
    });
    assert.ok(!('error' in built));
    if ('error' in built) return;
    assert.ok('error' in annulInvoice(built, '  ', NOW));
    const annulled = annulInvoice(built, 'Error de digitación', NOW);
    assert.ok(!('error' in annulled));
    if ('error' in annulled) return;
    assert.equal(annulled.status, 'anulada');
    assert.ok('error' in markInvoicePaid(annulled, NOW));
    const paid = markInvoicePaid(built, NOW);
    assert.ok(!('error' in paid));
  });

  it('summarizes totals excluding annulled from issued and filters by Bogota month', () => {
    const base = buildStoreInvoice({ id: 'a', sequence: 1, provider: provider(), suborder: suborder(), buyerName: '', nowIso: NOW });
    assert.ok(!('error' in base));
    if ('error' in base) return;
    const annulled = { ...base, id: 'b', status: 'anulada' as const };
    const pending = { ...base, id: 'c', status: 'emitida' as const, totalCop: 10000 };
    const summary = summarizeInvoices([base, annulled, pending]);
    assert.equal(summary.paidCop, 88900);
    assert.equal(summary.pendingCop, 10000);
    assert.equal(summary.annulledCop, 88900);
    assert.equal(summary.issuedCop, 98900);
    // 2027-01-01T02:00Z es 2026-12-31 en Bogotá.
    const edge = { ...base, issuedAtIso: '2027-01-01T02:00:00.000Z' };
    assert.equal(filterInvoicesByBogotaMonth([edge], '2026-12').length, 1);
    assert.equal(filterInvoicesByBogotaMonth([edge], '2027-01').length, 0);
  });
});

function token(uid: string): DecodedIdToken {
  return {
    uid, email: `${uid}@zoovio.test`, email_verified: true, aud: 'test', auth_time: 1,
    exp: 999999, firebase: { identities: {}, sign_in_provider: 'password' }, iat: 1, iss: 'test', sub: uid,
  } as DecodedIdToken;
}

async function withServer(handler: (baseUrl: string, store: ReturnType<typeof createMemoryMarketStore>) => Promise<void>) {
  const store = createMemoryMarketStore(true);
  await store.upsertProvider(provider());
  await store.upsertProvider(provider({ id: 'providerB', ownerUid: 'providerB', publicStoreId: 'store_public_b', commercialName: 'Otra Tienda' }));
  await store.upsertOrder(suborder());
  const app = express();
  app.use(express.json());
  app.use('/api/market', createMarketApiRouter({
    store,
    requireSession: async (authHeader) => {
      const match = /^Bearer\s+(.+)$/.exec(authHeader || '');
      if (!match) throw new Error('INVALID_SESSION');
      return token(match[1]);
    },
    isAdminAccount: async () => false,
    resolveClinicInvoiceContext: async (uid, appointmentId) => {
      if (uid !== 'vet1') return null;
      return {
        clinicName: 'Clínica Luna', clinicTaxId: '900999',
        appointment: appointmentId === 'appt1'
          ? { id: 'appt1', ownerId: 'owner1', ownerName: 'Jerlin', petName: 'Luna', clinicName: 'Clínica Luna', clinicOwnerId: 'vet1', status: 'completada' }
          : null,
      };
    },
  }));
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

async function call(baseUrl: string, path: string, uid: string, init: RequestInit = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${uid}`, ...(init.headers || {}) },
  });
  return { status: response.status, body: await response.json().catch(() => ({})) as Record<string, any> };
}

describe('invoice API isolation', () => {
  it('store issues once (idempotent), owner sees it, other store cannot', async () => {
    await withServer(async (baseUrl) => {
      const issued = await call(baseUrl, '/api/market/provider/invoices', 'providerA', {
        method: 'POST', body: JSON.stringify({ suborderId: 'sub_1', buyerName: 'Jerlin' }),
      });
      assert.equal(issued.status, 201);
      assert.equal(issued.body.invoice.status, 'pagada');
      assert.equal('issuerUid' in issued.body.invoice, false);

      const replay = await call(baseUrl, '/api/market/provider/invoices', 'providerA', {
        method: 'POST', body: JSON.stringify({ suborderId: 'sub_1' }),
      });
      assert.equal(replay.status, 200);
      assert.equal(replay.body.invoice.id, issued.body.invoice.id);

      const foreign = await call(baseUrl, '/api/market/provider/invoices', 'providerB', {
        method: 'POST', body: JSON.stringify({ suborderId: 'sub_1' }),
      });
      assert.equal(foreign.status, 409);

      const ownerList = await call(baseUrl, '/api/market/invoices', 'owner1');
      assert.equal(ownerList.body.invoices.length, 1);
      const strangerList = await call(baseUrl, '/api/market/invoices', 'owner2');
      assert.equal(strangerList.body.invoices.length, 0);
      const strangerGet = await call(baseUrl, `/api/market/invoices/${issued.body.invoice.id}`, 'providerB');
      assert.equal(strangerGet.status, 404);
    });
  });

  it('clinic issues from appointment, owner receives, annulment needs issuer and reason', async () => {
    await withServer(async (baseUrl) => {
      const denied = await call(baseUrl, '/api/market/clinic/invoices', 'owner1', {
        method: 'POST', body: JSON.stringify({ appointmentId: 'appt1', concepts: [{ description: 'Consulta', quantity: 1, unitPriceCop: 60000 }] }),
      });
      assert.equal(denied.status, 403);

      const issued = await call(baseUrl, '/api/market/clinic/invoices', 'vet1', {
        method: 'POST', body: JSON.stringify({ appointmentId: 'appt1', concepts: [{ description: 'Consulta', quantity: 1, unitPriceCop: 60000 }] }),
      });
      assert.equal(issued.status, 201);
      assert.equal(issued.body.invoice.issuerType, 'clinica');
      assert.equal(issued.body.invoice.petName, 'Luna');

      const ownerList = await call(baseUrl, '/api/market/invoices', 'owner1');
      assert.equal(ownerList.body.summary.pendingCop, 60000);

      const noReason = await call(baseUrl, `/api/market/invoices/${issued.body.invoice.id}/annul`, 'vet1', {
        method: 'POST', body: JSON.stringify({ reason: '' }),
      });
      assert.equal(noReason.status, 409);
      const buyerAnnul = await call(baseUrl, `/api/market/invoices/${issued.body.invoice.id}/annul`, 'owner1', {
        method: 'POST', body: JSON.stringify({ reason: 'No quiero' }),
      });
      assert.equal(buyerAnnul.status, 404);

      const paid = await call(baseUrl, `/api/market/invoices/${issued.body.invoice.id}/mark-paid`, 'vet1', { method: 'POST', body: '{}' });
      assert.equal(paid.body.invoice.status, 'pagada');
    });
  });
});
