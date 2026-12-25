import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_MARKET_PRODUCTS, DEFAULT_MARKET_VENDORS, type MarketOrder } from './zoovioMarket';
import {
  buildDefaultNextDueIso,
  buildShoppingAiContextPayload,
  evaluateHealthCompatibility,
  evaluateRepurchaseReminders,
  getPersonalizedMarketRecommendations,
  serializeShoppingContextForPrompt,
  suggestRemindersFromOrders,
  type MarketRepurchaseReminder,
} from './zoovioMarketAi';

const productsById = new Map(DEFAULT_MARKET_PRODUCTS.map((p) => [p.id, p]));

describe('zoovioMarketAi helpers', () => {
  it('flags allergy conflicts against product composition and excludes conflicting items from recommendations', () => {
    const chickenSnacks = productsById.get('mkt-snacks-pollo')!;
    const compat = evaluateHealthCompatibility(chickenSnacks, {
      species: 'Perro',
      allergies: ['Alergia al pollo'],
    });
    assert.equal(compat.level, 'precaucion_alergia');
    assert.ok(compat.warnings.length > 0);

    const recs = getPersonalizedMarketRecommendations({
      products: DEFAULT_MARKET_PRODUCTS,
      health: {
        petName: 'Luna',
        species: 'Perro',
        weightKg: 18,
        birth: `05/${new Date().getFullYear() - 9}`,
        allergies: ['pollo'],
        chronicConditions: ['displasia / dolor articular leve'],
      },
      preferences: ['articulaciones_senior'],
      limit: 5,
    });

    assert.ok(recs.length > 0);
    assert.ok(recs.every((r) => r.product.id !== 'mkt-snacks-pollo'));
    assert.ok(recs.some((r) => r.product.id === 'mkt-cama-ortopedica'));
  });

  it('tracks recurring repurchase reminder urgencies and auto-suggests from past orders', () => {
    const now = new Date('2026-12-24T12:00:00.000Z');
    const reminders: MarketRepurchaseReminder[] = [
      {
        id: 'rem-1',
        productId: 'mkt-salmon-integral',
        productName: 'Concentrado salmón',
        category: 'alimentacion',
        vendorName: 'Huella Natural Store',
        intervalDays: 30,
        lastPurchasedIso: '2026-11-20T12:00:00.000Z',
        nextDueIso: '2026-12-20T12:00:00.000Z', // overdue
        active: true,
      },
      {
        id: 'rem-2',
        productId: 'mkt-shampoo-avena',
        productName: 'Champú de avena',
        category: 'higiene',
        vendorName: 'Bruma Spa',
        intervalDays: 45,
        lastPurchasedIso: '2026-11-12T12:00:00.000Z',
        nextDueIso: '2026-12-28T12:00:00.000Z', // due in 4 days
        active: true,
      },
    ];

    const statuses = evaluateRepurchaseReminders(reminders, now);
    assert.equal(statuses[0].urgency, 'vencida');
    assert.equal(statuses[1].urgency, 'proxima');

    const order: MarketOrder = {
      id: 'ord-test',
      orderNumber: 'ZM-26-1041',
      createdAtIso: '2026-12-01T12:00:00.000Z',
      customerName: 'Ana',
      customerPhone: '+573001112233',
      deliveryMode: 'domicilio',
      deliveryAddress: 'Calle 10',
      deliveryNotes: '',
      paymentMethod: 'contraentrega',
      items: [
        {
          productId: 'mkt-vet-probiotico',
          vendorId: 'vendor-vet-aliada',
          vendorName: 'Farmacia & Clínica Aliada Verde',
          sku: 'CV-VET-011',
          name: 'Suplemento simbiótico digestivo (venta libre)',
          brand: 'BioVet Balance',
          unitPriceCop: 68000,
          quantity: 1,
          lineTotalCop: 68000,
          commissionRatePercent: 6,
          commissionCop: 4080,
          vendorNetCop: 63920,
        },
      ],
      vendorSplits: [],
      subtotalCop: 68000,
      discountCop: 0,
      shippingFeeCop: 0,
      totalCop: 68000,
      commissionTotalCop: 4080,
      vendorNetTotalCop: 63920,
      status: 'entregado',
      statusHistory: [],
      simulatedCheckout: true,
    };

    const suggested = suggestRemindersFromOrders([order], productsById, reminders, 'Luna');
    assert.equal(suggested.length, 1);
    assert.equal(suggested[0].productId, 'mkt-vet-probiotico');
    assert.ok(buildDefaultNextDueIso('2026-12-01T12:00:00.000Z', 30).startsWith('2026-12-31'));
  });

  it('serializes live catalog availability including out-of-stock status for Zoovio Shopping AI', () => {
    const editedProducts = DEFAULT_MARKET_PRODUCTS.map((p, idx) =>
      idx === 0 ? { ...p, stock: 0 } : p
    );
    const ctx = buildShoppingAiContextPayload({
      vendors: DEFAULT_MARKET_VENDORS,
      products: editedProducts,
      preferences: ['digestion'],
      reminders: [],
      favorites: ['mkt-cama-ortopedica'],
    });
    assert.equal(ctx.outOfStockItemsCount, 1);
    assert.equal(ctx.stores.length, DEFAULT_MARKET_VENDORS.length);

    const promptText = serializeShoppingContextForPrompt(ctx);
    assert.match(promptText, /AGOTADO \(0 unidades\)/);
    assert.match(promptText, /Huella Natural Store/);
    assert.match(promptText, /no sustituyen el criterio/i);
  });
});
