import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  advanceVendorOrderStatus,
  buildOrderNumber,
  buildSafeTelUrl,
  buildSafeWhatsAppUrl,
  computeMarketCartSummary,
  computeProductRating,
  computeVendorMetrics,
  createInitialMarketState,
  DEFAULT_MARKET_PRODUCTS,
  DEFAULT_MARKET_VENDORS,
  filterAndSortMarketProducts,
  FREE_SHIPPING_THRESHOLD_COP,
  getAvailableBrands,
  getAvailableSubcategories,
  getNextOrderStatus,
  getRelatedProducts,
  isProductCompatibleWithPet,
  mapPetBirthToMarketAge,
  mapPetSpeciesToMarket,
  mapPetWeightToMarketSize,
  STANDARD_SHIPPING_FEE_COP,
  validateMarketCoupon,
  type MarketOrder,
} from './zoovioMarket';

const vendorsById = new Map(DEFAULT_MARKET_VENDORS.map((v) => [v.id, v]));
const productsById = new Map(DEFAULT_MARKET_PRODUCTS.map((p) => [p.id, p]));

describe('zoovioMarket domain helpers', () => {
  it('maps pet attributes to marketplace compatibility filters', () => {
    assert.equal(mapPetSpeciesToMarket('Canino'), 'perro');
    assert.equal(mapPetSpeciesToMarket('Gata doméstica'), 'gato');
    assert.equal(mapPetSpeciesToMarket('Conejo enano'), 'pequenos');
    assert.equal(mapPetSpeciesToMarket('Loro amazona'), 'aves');
    assert.equal(mapPetSpeciesToMarket(''), undefined);

    assert.equal(mapPetWeightToMarketSize(5), 'pequeno');
    assert.equal(mapPetWeightToMarketSize(16), 'mediano');
    assert.equal(mapPetWeightToMarketSize(32), 'grande');
    assert.equal(mapPetWeightToMarketSize(0), undefined);

    const currentYear = new Date().getFullYear();
    assert.equal(mapPetBirthToMarketAge(`03/${currentYear}`), 'cachorro');
    assert.equal(mapPetBirthToMarketAge(`03/${currentYear - 4}`), 'adulto');
    assert.equal(mapPetBirthToMarketAge(`03/${currentYear - 10}`), 'senior');
  });

  it('filters products by category, subcategory, species, size, age, brand, highlight and query', () => {
    const baseFilters = {
      query: '',
      category: 'todo' as const,
      subcategory: 'todas',
      species: 'todos' as const,
      size: 'todos' as const,
      age: 'todas' as const,
      brand: 'todas',
      highlight: 'todos' as const,
      sort: 'relevancia' as const,
      onlyFavorites: false,
      favoriteIds: [] as string[],
    };

    const vetOnly = filterAndSortMarketProducts(DEFAULT_MARKET_PRODUCTS, vendorsById, {
      ...baseFilters,
      highlight: 'veterinario_regulado',
    });
    assert.ok(vetOnly.length >= 2);
    assert.ok(vetOnly.every((p) => p.regulatedVetProduct));

    const seniorDogs = filterAndSortMarketProducts(DEFAULT_MARKET_PRODUCTS, vendorsById, {
      ...baseFilters,
      species: 'perro',
      size: 'grande',
      age: 'senior',
      category: 'accesorios',
    });
    assert.ok(seniorDogs.some((p) => p.id === 'mkt-cama-ortopedica'));

    const searchByIngredient = filterAndSortMarketProducts(DEFAULT_MARKET_PRODUCTS, vendorsById, {
      ...baseFilters,
      query: 'clorhexidina',
    });
    assert.equal(searchByIngredient.length, 1);
    assert.equal(searchByIngredient[0].requiresPrescription, true);

    const subcats = getAvailableSubcategories(DEFAULT_MARKET_PRODUCTS, 'alimentacion');
    assert.ok(subcats.includes('Alimento seco'));
    assert.ok(getAvailableBrands(DEFAULT_MARKET_PRODUCTS).includes('Origen Vivo'));
  });

  it('returns compatible related products excluding target item and services', () => {
    const target = productsById.get('mkt-salmon-integral')!;
    const related = getRelatedProducts(target, DEFAULT_MARKET_PRODUCTS, 3);
    assert.equal(related.length, 3);
    assert.ok(related.every((p) => p.id !== target.id && !p.isServiceItem));
    assert.equal(isProductCompatibleWithPet(target, 'perro', 'mediano', 'adulto'), true);
    assert.equal(isProductCompatibleWithPet(target, 'aves', 'pequeno', 'cachorro'), false);
  });

  it('validates coupons and computes multi-vendor cart splits and commissions', () => {
    const nowIso = '2026-12-24T12:00:00.000Z';
    assert.equal(validateMarketCoupon('INVALIDO', 100000, undefined, nowIso).coupon, null);
    assert.match(validateMarketCoupon('ZOOVIO10', 50000, undefined, nowIso).error || '', /80\.000/);

    // Below free shipping threshold -> shipping applies, no coupon
    const smallSummary = computeMarketCartSummary(
      [{ productId: 'mkt-snacks-pollo', quantity: 2 }], // 57,000 COP
      productsById,
      vendorsById,
      'domicilio',
      '',
      nowIso
    );
    assert.equal(smallSummary.subtotalCop, 57000);
    assert.equal(smallSummary.shippingFeeCop, STANDARD_SHIPPING_FEE_COP);
    assert.equal(smallSummary.totalCop, 57000 + STANDARD_SHIPPING_FEE_COP);

    // Multi-vendor order with percent coupon ZOOVIO10
    const multiSummary = computeMarketCartSummary(
      [
        { productId: 'mkt-salmon-integral', quantity: 1 }, // 89,900 @ 8%
        { productId: 'mkt-vet-probiotico', quantity: 1 }, // 68,000 @ 6%
      ],
      productsById,
      vendorsById,
      'domicilio',
      'zoovio10',
      nowIso
    );
    assert.equal(multiSummary.subtotalCop, 157900);
    assert.ok(multiSummary.subtotalCop >= FREE_SHIPPING_THRESHOLD_COP);
    assert.equal(multiSummary.shippingFeeCop, 0);
    assert.equal(multiSummary.discountCop, Math.round(157900 * 0.1));
    assert.equal(multiSummary.vendorSplits.length, 2);
    assert.equal(
      multiSummary.commissionTotalCop + multiSummary.vendorNetTotalCop,
      multiSummary.subtotalCop
    );
    assert.equal(multiSummary.totalCop, multiSummary.subtotalCop - multiSummary.discountCop);

    // Free shipping coupon waives delivery below threshold
    const freeShipSummary = computeMarketCartSummary(
      [{ productId: 'mkt-vet-probiotico', quantity: 1 }], // 68,000 COP
      productsById,
      vendorsById,
      'domicilio',
      'ENVIOGRATIS',
      nowIso
    );
    assert.equal(freeShipSummary.shippingFeeCop, 0);
    assert.equal(freeShipSummary.appliedCoupon?.code, 'ENVIOGRATIS');
  });

  it('advances vendor fulfillment status conservatively until all splits advance', () => {
    assert.equal(getNextOrderStatus('pendiente'), 'confirmado');
    assert.equal(getNextOrderStatus('entregado'), null);

    const order: MarketOrder = {
      id: 'ord-1',
      orderNumber: buildOrderNumber(0, new Date('2026-12-24T12:00:00Z')),
      createdAtIso: '2026-12-24T12:00:00.000Z',
      customerName: 'Ana Pérez',
      customerPhone: '+573001112233',
      deliveryMode: 'domicilio',
      deliveryAddress: 'Calle 80 # 12-34',
      deliveryNotes: '',
      paymentMethod: 'contraentrega',
      items: [],
      vendorSplits: [
        {
          vendorId: 'vendor-huella-natural',
          vendorName: 'Huella Natural Store',
          subtotalCop: 89900,
          commissionRatePercent: 8,
          commissionCop: 7192,
          netPayoutCop: 82708,
          status: 'pendiente',
        },
        {
          vendorId: 'vendor-vet-aliada',
          vendorName: 'Farmacia & Clínica Aliada Verde',
          subtotalCop: 68000,
          commissionRatePercent: 6,
          commissionCop: 4080,
          netPayoutCop: 63920,
          status: 'pendiente',
        },
      ],
      subtotalCop: 157900,
      discountCop: 0,
      shippingFeeCop: 0,
      totalCop: 157900,
      commissionTotalCop: 11272,
      vendorNetTotalCop: 146628,
      status: 'pendiente',
      statusHistory: [{ status: 'pendiente', atIso: '2026-12-24T12:00:00.000Z', note: 'Creado' }],
      simulatedCheckout: true,
    };

    const step1 = advanceVendorOrderStatus(order, 'vendor-huella-natural', '2026-12-24T12:10:00.000Z');
    // Overall remains pendiente because second vendor hasn't confirmed yet.
    assert.equal(step1.status, 'pendiente');
    assert.equal(step1.vendorSplits[0].status, 'confirmado');

    const step2 = advanceVendorOrderStatus(step1, 'vendor-vet-aliada', '2026-12-24T12:20:00.000Z');
    assert.equal(step2.status, 'confirmado');
    assert.equal(step2.statusHistory.length, 2);

    const metrics = computeVendorMetrics(
      'vendor-huella-natural',
      DEFAULT_MARKET_PRODUCTS,
      [step2]
    );
    assert.equal(metrics.grossSalesCop, 89900);
    assert.equal(metrics.platformCommissionCop, 7192);
    assert.equal(metrics.netPayoutCop, 82708);
    assert.equal(metrics.pendingOrdersCount, 1);
  });

  it('computes ratings, initial state, and safe contact links', () => {
    const state = createInitialMarketState();
    assert.ok(state.vendors.length >= 5);
    assert.ok(state.products.length >= 12);

    const rating = computeProductRating('mkt-salmon-integral', state.reviews, 4.0, 0);
    assert.equal(rating.average, 5);
    assert.equal(rating.count, 2);

    assert.equal(buildSafeWhatsAppUrl('+57 310 555 0118', 'Hola')?.startsWith('https://wa.me/573105550118'), true);
    assert.equal(buildSafeWhatsAppUrl('123', 'Hola'), null);
    assert.equal(buildSafeTelUrl('+57 310 555 0118'), 'tel:+573105550118');
    assert.equal(buildSafeTelUrl('abc'), null);
  });
});
