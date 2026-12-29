import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, updateDoc } from 'firebase/firestore';
import { getMetadata, ref, uploadBytes } from 'firebase/storage';

const PROJECT_ID = 'zoovio-vet-rules-ci-test';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const STORAGE_RULES_PATH = path.resolve(process.cwd(), 'storage.rules');

let testEnv: RulesTestEnvironment;

test.before(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: fs.readFileSync(RULES_PATH, 'utf8') },
    storage: { rules: fs.readFileSync(STORAGE_RULES_PATH, 'utf8') },
  });
});

test.after(async () => {
  await testEnv?.cleanup();
});

test.beforeEach(async () => {
  await testEnv.clearFirestore();
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users', 'providerA'), { uid: 'providerA' });
    await setDoc(doc(db, 'users', 'providerB'), { uid: 'providerB' });
    await setDoc(doc(db, 'users', 'owner1'), { uid: 'owner1' });
    await setDoc(doc(db, 'admins', 'admin_emu'), { uid: 'admin_emu' });
    await setDoc(doc(db, 'market_providers', 'providerA'), {
      ownerUid: 'providerA',
      publicStoreId: 'store-pub-a',
      commercialName: 'Tienda A',
      status: 'aprobado',
      nit: '900111',
    });
    await setDoc(doc(db, 'market_providers', 'providerB'), {
      ownerUid: 'providerB',
      publicStoreId: 'store-pub-b',
      commercialName: 'Tienda B',
      status: 'pendiente_revision',
      nit: '900222',
    });
    await setDoc(doc(db, 'market_products', 'prodA'), {
      providerId: 'providerA',
      name: 'Croquetas',
      publicationStatus: 'publicado',
      featured: false,
      priceCop: 10000,
    });
    await setDoc(doc(db, 'market_products', 'prodDraft'), {
      providerId: 'providerA',
      name: 'Borrador',
      publicationStatus: 'borrador',
      featured: false,
      priceCop: 10000,
    });
    await setDoc(doc(db, 'market_public_products', 'prodA'), {
      id: 'prodA',
      publicStoreId: 'store-pub-a',
      name: 'Croquetas',
      description: 'Alimento seco',
      photoUrls: [],
      categoryId: 'alimento',
      subcategory: '',
      brand: 'NutriPatas',
      priceCop: 10000,
      availableStock: 4,
      species: ['perro'],
      publicationStatus: 'publicado',
      featured: false,
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'market_public_products', 'prodDraft'), {
      id: 'prodDraft',
      publicStoreId: 'store-pub-a',
      name: 'Borrador',
      description: 'Borrador',
      photoUrls: [],
      categoryId: 'alimento',
      subcategory: '',
      brand: 'NutriPatas',
      priceCop: 10000,
      availableStock: 2,
      species: ['perro'],
      publicationStatus: 'borrador',
      featured: false,
      createdAtIso: '2026-01-01T00:00:00.000Z',
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'market_inventory', 'prodA'), {
      id: 'prodA',
      providerId: 'providerA',
      productId: 'prodA',
      stock: 4,
      reservedStock: 0,
      updatedAtIso: '2026-01-01T00:00:00.000Z',
    });
    await setDoc(doc(db, 'market_audit_logs', 'log1'), {
      actorUid: 'admin_emu',
      action: 'provider_aprobado',
    });
    await setDoc(doc(db, 'users', 'storeA'), { uid: 'storeA', accountType: 'store' });
    await setDoc(doc(db, 'market_services', 'svcA'), {
      providerId: 'providerA',
      name: 'Baño',
      publicationStatus: 'publicado',
    });
    await setDoc(doc(db, 'market_services', 'svcDraft'), {
      providerId: 'providerA',
      name: 'Borrador servicio',
      publicationStatus: 'borrador',
    });
    await setDoc(doc(db, 'pets', 'pet-secret'), { ownerId: 'owner1', name: 'Luna' });
    await setDoc(doc(db, 'market_carts', 'owner1'), { buyerUid: 'owner1', items: [], couponCode: '' });
    await setDoc(doc(db, 'market_orders', 'ord1'), {
      kind: 'parent',
      buyerUid: 'owner1',
      status: 'pendiente_pago',
      totalCop: 97900,
    });
    await setDoc(doc(db, 'market_orders', 'subA'), {
      kind: 'suborder',
      buyerUid: 'owner1',
      providerId: 'providerA',
      parentOrderId: 'ord1',
      status: 'pagado',
    });
    await setDoc(doc(db, 'market_orders', 'subB'), {
      kind: 'suborder',
      buyerUid: 'owner1',
      providerId: 'providerB',
      parentOrderId: 'ord1',
      status: 'pagado',
    });
    await setDoc(doc(db, 'invoices', 'invA'), {
      issuerUid: 'providerA', buyerUid: 'owner1', issuerType: 'tienda',
      number: 'ZV-2026-000001', totalCop: 97900, status: 'pagada',
    });
    await setDoc(doc(db, 'market_payments', 'pay1'), {
      buyerUid: 'owner1',
      orderId: 'ord1',
      amountCop: 97900,
      status: 'pendiente_configuracion',
    });
    await setDoc(doc(db, 'market_shipments', 'shpA'), {
      buyerUid: 'owner1',
      providerId: 'providerA',
      orderId: 'ord1',
      status: 'pendiente',
    });
    await setDoc(doc(db, 'market_promotions', 'promo1'), {
      code: 'ZOOVIO10',
      providerId: 'providerA',
      active: true,
    });
    await setDoc(doc(db, 'market_subscriptions', 'subsc1'), { buyerUid: 'owner1', productId: 'prodA', status: 'activa' });
    await setDoc(doc(db, 'market_replenishment_reminders', 'rem1'), { buyerUid: 'owner1', status: 'pendiente' });
    await setDoc(doc(db, 'market_rewards', 'owner1'), { buyerUid: 'owner1', points: 40, tier: 'bronce' });
    await setDoc(doc(db, 'market_reward_ledger', 'led1'), { buyerUid: 'owner1', points: 40, kind: 'earn' });
    await setDoc(doc(db, 'market_notifications', 'ntf1'), { buyerUid: 'owner1', title: 'Pedido', kind: 'pedido' });
    await setDoc(doc(db, 'market_shipping_configs', 'providerA'), { providerId: 'providerA', shippingCop: 8900 });
    await setDoc(doc(db, 'market_trust_alerts', 'alt1'), { kind: 'pico_pedidos', status: 'abierta' });
    await setDoc(doc(db, 'market_returns', 'ret1'), { buyerUid: 'owner1', providerId: 'providerA', orderId: 'ord1', status: 'solicitada' });
  });
});

test('raw market catalog documents are not readable anonymously or by buyers; only owner provider/admin', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const providerB = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin_emu', { email_verified: true }).firestore();
  const anon = testEnv.unauthenticatedContext().firestore();

  // Public exploration uses the backend DTO API; raw documents contain the
  // owner UID and moderation fields and must not be readable directly.
  await assertFails(getDoc(doc(owner, 'market_products', 'prodA')));
  await assertFails(getDoc(doc(anon, 'market_products', 'prodA')));
  await assertFails(getDoc(doc(anon, 'market_services', 'svcA')));
  await assertFails(getDoc(doc(owner, 'market_services', 'svcA')));
  await assertFails(getDoc(doc(providerB, 'market_products', 'prodA')));
  await assertSucceeds(getDoc(doc(providerA, 'market_products', 'prodA')));
  await assertSucceeds(getDoc(doc(admin, 'market_products', 'prodA')));
  await assertFails(getDoc(doc(anon, 'market_promotions', 'promo1')));
  await assertFails(getDoc(doc(owner, 'market_promotions', 'promo1')));
  await assertFails(getDoc(doc(providerB, 'market_promotions', 'promo1')));
  await assertSucceeds(getDoc(doc(providerA, 'market_promotions', 'promo1')));
  await assertFails(getDoc(doc(anon, 'market_providers', 'providerA')));
  await assertFails(getDoc(doc(owner, 'market_products', 'prodDraft')));
  await assertSucceeds(getDoc(doc(providerA, 'market_products', 'prodDraft')));
  await assertFails(getDoc(doc(providerB, 'market_products', 'prodDraft')));
  await assertFails(getDoc(doc(anon, 'market_inventory', 'prodA')));
  await assertFails(getDoc(doc(owner, 'market_inventory', 'prodA')));
  await assertFails(getDoc(doc(providerB, 'market_inventory', 'prodA')));
  await assertSucceeds(getDoc(doc(providerA, 'market_inventory', 'prodA')));
  await assertSucceeds(getDoc(doc(admin, 'market_inventory', 'prodA')));
  await assertFails(getDoc(doc(providerB, 'market_providers', 'providerA')));
  await assertSucceeds(getDoc(doc(providerA, 'market_providers', 'providerA')));
  await assertSucceeds(getDoc(doc(admin, 'market_providers', 'providerB')));
  await assertFails(getDoc(doc(owner, 'market_audit_logs', 'log1')));
  await assertSucceeds(getDoc(doc(admin, 'market_audit_logs', 'log1')));
});

test('clients cannot write market collections or read clinical pets through market rules', async () => {
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();

  await assertFails(setDoc(doc(providerA, 'market_products', 'hack'), {
    providerId: 'providerB',
    name: 'Hack',
    publicationStatus: 'publicado',
  }));
  await assertFails(setDoc(doc(providerA, 'market_inventory', 'prodA'), { stock: 999, providerId: 'providerA' }));
  await assertFails(getDoc(doc(providerA, 'pets', 'pet-secret')));
  await assertSucceeds(getDoc(doc(owner, 'pets', 'pet-secret')));
});

test('store accounts stay isolated from other stores and from clinical pet records', async () => {
  const storeA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const storeB = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();

  await assertSucceeds(getDoc(doc(storeA, 'market_services', 'svcA')));
  await assertSucceeds(getDoc(doc(storeA, 'market_services', 'svcDraft')));
  await assertFails(getDoc(doc(storeB, 'market_services', 'svcDraft')));
  await assertFails(getDoc(doc(storeA, 'pets', 'pet-secret')));
  await assertFails(getDoc(doc(storeB, 'pets', 'pet-secret')));
  await assertSucceeds(getDoc(doc(owner, 'pets', 'pet-secret')));
  await assertFails(setDoc(doc(storeA, 'market_services', 'svcHack'), {
    providerId: 'providerB',
    name: 'Hack',
    publicationStatus: 'publicado',
  }));
});

test('phase 2 carts, orders, payments and shipments stay isolated by buyer and provider', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin_emu', { email_verified: true }).firestore();

  await assertSucceeds(getDoc(doc(owner, 'market_carts', 'owner1')));
  await assertFails(getDoc(doc(other, 'market_carts', 'owner1')));
  await assertSucceeds(getDoc(doc(owner, 'market_orders', 'ord1')));
  await assertSucceeds(getDoc(doc(providerA, 'market_orders', 'subA')));
  await assertFails(getDoc(doc(providerA, 'market_orders', 'subB')));
  await assertFails(getDoc(doc(other, 'market_orders', 'subA')));
  await assertSucceeds(getDoc(doc(owner, 'market_payments', 'pay1')));
  await assertFails(getDoc(doc(providerA, 'market_payments', 'pay1')));
  await assertSucceeds(getDoc(doc(admin, 'market_payments', 'pay1')));
  await assertSucceeds(getDoc(doc(providerA, 'market_shipments', 'shpA')));
  await assertFails(getDoc(doc(other, 'market_shipments', 'shpA')));
  await assertFails(getDoc(doc(owner, 'market_promotions', 'promo1')));
  await assertFails(setDoc(doc(owner, 'market_carts', 'owner1'), { buyerUid: 'owner1', items: [{ productId: 'prodA', quantity: 99 }] }));
  await assertFails(getDoc(doc(providerA, 'pets', 'pet-secret')));
});

test('phase 3 keeps providers away from clinical pets and buyer carts used by Market AI', async () => {
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  await assertFails(getDoc(doc(providerA, 'pets', 'pet-secret')));
  await assertFails(getDoc(doc(providerA, 'market_carts', 'owner1')));
  await assertFails(getDoc(doc(providerA, 'market_orders', 'ord1')));
  await assertFails(getDoc(doc(owner, 'market_products', 'prodA')));
});

test('phase 4 rewards, subscriptions, logistics and trust alerts stay least privilege', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const other = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin_emu', { email_verified: true }).firestore();

  await assertSucceeds(getDoc(doc(owner, 'market_subscriptions', 'subsc1')));
  await assertFails(getDoc(doc(other, 'market_subscriptions', 'subsc1')));
  await assertSucceeds(getDoc(doc(owner, 'market_rewards', 'owner1')));
  await assertFails(getDoc(doc(other, 'market_rewards', 'owner1')));
  await assertSucceeds(getDoc(doc(owner, 'market_reward_ledger', 'led1')));
  await assertFails(getDoc(doc(providerA, 'market_reward_ledger', 'led1')));
  await assertSucceeds(getDoc(doc(owner, 'market_notifications', 'ntf1')));
  await assertFails(getDoc(doc(other, 'market_notifications', 'ntf1')));
  await assertSucceeds(getDoc(doc(providerA, 'market_shipping_configs', 'providerA')));
  await assertFails(getDoc(doc(other, 'market_shipping_configs', 'providerA')));
  await assertFails(getDoc(doc(owner, 'market_trust_alerts', 'alt1')));
  await assertSucceeds(getDoc(doc(admin, 'market_trust_alerts', 'alt1')));
  await assertSucceeds(getDoc(doc(owner, 'market_returns', 'ret1')));
  await assertFails(getDoc(doc(other, 'market_returns', 'ret1')));
  await assertFails(setDoc(doc(owner, 'market_rewards', 'owner1'), { buyerUid: 'owner1', points: 9999 }));
  await assertFails(getDoc(doc(providerA, 'pets', 'pet-secret')));
});

test('market product images cannot be uploaded directly by clients', async () => {
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true });
  const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xdb]);
  await assertFails(
    uploadBytes(ref(providerA.storage(), 'marketProducts/providerA/prodA/foto.jpg'), bytes, {
      contentType: 'image/jpeg',
    })
  );
  await assertFails(getMetadata(ref(testEnv.unauthenticatedContext().storage(), 'marketProducts/providerA/prodA/foto.jpg')));
});

test('invoices stay isolated between issuer, buyer and third parties', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const providerB = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const anon = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(owner, 'invoices', 'invA')));
  await assertSucceeds(getDoc(doc(providerA, 'invoices', 'invA')));
  await assertFails(getDoc(doc(providerB, 'invoices', 'invA')));
  await assertFails(getDoc(doc(anon, 'invoices', 'invA')));
  await assertFails(setDoc(doc(providerA, 'invoices', 'invA'), { totalCop: 1 }));
  await assertFails(setDoc(doc(owner, 'invoices', 'invFake'), { issuerUid: 'providerA', buyerUid: 'owner1' }));
});

test('market_public_products exposes only published sanitized projections to verified buyers', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const providerB = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin_emu', { email_verified: true }).firestore();
  const anon = testEnv.unauthenticatedContext().firestore();

  await assertSucceeds(getDoc(doc(owner, 'market_public_products', 'prodA')));
  await assertFails(getDoc(doc(owner, 'market_public_products', 'prodDraft')));
  await assertFails(getDoc(doc(anon, 'market_public_products', 'prodA')));
  await assertSucceeds(getDoc(doc(admin, 'market_public_products', 'prodDraft')));

  // Buyers and unauthorized providers cannot publish or alter projections.
  await assertFails(updateDoc(doc(owner, 'market_public_products', 'prodA'), { availableStock: 99 }));
  await assertFails(updateDoc(doc(providerB, 'market_public_products', 'prodA'), { availableStock: 99 }));

  // Private moderation/ownership fields are strictly rejected on public projection.
  await assertFails(setDoc(doc(providerA, 'market_public_products', 'prodA'), {
    id: 'prodA',
    publicStoreId: 'store-pub-a',
    name: 'Croquetas',
    description: 'Alimento seco',
    photoUrls: [],
    categoryId: 'alimento',
    subcategory: '',
    brand: 'NutriPatas',
    priceCop: 10000,
    availableStock: 4,
    species: ['perro'],
    publicationStatus: 'publicado',
    featured: false,
    reviewedByUid: 'admin_emu',
    reviewNotes: 'secreto',
    createdAtIso: '2026-01-01T00:00:00.000Z',
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));

  // Owning approved provider cannot self-feature or change status beyond source market_products.
  await assertFails(updateDoc(doc(providerA, 'market_public_products', 'prodA'), {
    featured: true,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));

  // Valid projection update by owning approved provider succeeds.
  await assertSucceeds(updateDoc(doc(providerA, 'market_public_products', 'prodA'), {
    availableStock: 3,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));
});

test('market_inventory reservedStock can only be modified by the owning approved provider or admin', async () => {
  const owner = testEnv.authenticatedContext('owner1', { email_verified: true }).firestore();
  const providerA = testEnv.authenticatedContext('providerA', { email_verified: true }).firestore();
  const providerB = testEnv.authenticatedContext('providerB', { email_verified: true }).firestore();
  const admin = testEnv.authenticatedContext('admin_emu', { email_verified: true }).firestore();

  // Negative cases: buyers and non-owning providers cannot alter reservedStock or stock.
  await assertFails(updateDoc(doc(owner, 'market_inventory', 'prodA'), {
    reservedStock: 4,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));
  await assertFails(updateDoc(doc(providerB, 'market_inventory', 'prodA'), {
    reservedStock: 2,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));
  await assertFails(updateDoc(doc(owner, 'market_inventory', 'prodA'), {
    stock: 0,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));

  // Positive cases: owning approved provider and admin can update within bounds (reservedStock <= stock).
  await assertSucceeds(updateDoc(doc(providerA, 'market_inventory', 'prodA'), {
    reservedStock: 1,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));
  await assertFails(updateDoc(doc(providerA, 'market_inventory', 'prodA'), {
    reservedStock: 5,
    updatedAtIso: '2026-01-02T00:00:00.000Z',
  }));
  await assertSucceeds(updateDoc(doc(admin, 'market_inventory', 'prodA'), {
    stock: 10,
    reservedStock: 2,
    updatedAtIso: '2026-01-03T00:00:00.000Z',
  }));
});

