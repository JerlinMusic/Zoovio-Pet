import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { publicStoreIdsByProviderId, toBuyerCart, toBuyerOrderBundle, toBuyerQuote } from './buyerDto.ts';
import { isSafePhotoUrl, validatePhotoUrls } from './validation.ts';
import { newMarketId } from './store.ts';
import type { MarketOrderRecord, MarketProviderRecord } from './types.ts';

const provider = {
  id: 'uidOwnerSecret',
  publicStoreId: 'store_public_opaque_1234567890',
} as MarketProviderRecord;
const publicIds = publicStoreIdsByProviderId([provider]);

const suborder: MarketOrderRecord = {
  id: 'mktsub_1', kind: 'suborder', buyerUid: 'buyerUidSecret', providerId: 'uidOwnerSecret',
  parentOrderId: 'mktord_1', idempotencyKey: 'key-secret', status: 'pagado',
  items: [{ productId: 'prod1', providerId: 'uidOwnerSecret', name: 'Croquetas', brand: 'B', quantity: 1, unitPriceCop: 10000, lineTotalCop: 10000 }],
  suborderIds: [], couponCode: '', merchandiseSubtotalCop: 10000, discountCop: 0, shippingCop: 8900,
  totalCop: 18900, commissionBps: 1000, commissionCop: 1000, providerPayoutCop: 9000,
  paymentId: 'pay1', paymentStatus: 'aprobado', shippingAddress: 'Calle 1', shippingCity: 'Bogotá',
  shippingPhone: '3001234567', expiresAtIso: '', createdAtIso: '', updatedAtIso: '',
};

describe('buyer DTO projections', () => {
  it('never expose internal provider UID, buyer UID, idempotency or commission', () => {
    const bundle = toBuyerOrderBundle({ order: { ...suborder, id: 'mktord_1', kind: 'parent', providerId: '' }, suborders: [suborder], shipments: [] }, publicIds);
    const json = JSON.stringify(bundle);
    for (const secret of ['uidOwnerSecret', 'buyerUidSecret', 'key-secret', 'commission', 'providerPayout', 'paymentId']) {
      assert.equal(json.includes(secret), false, secret);
    }
    assert.equal(bundle.suborders[0].providerId, 'store_public_opaque_1234567890');
    assert.equal(bundle.suborders[0].items[0].providerId, 'store_public_opaque_1234567890');
  });

  it('fails closed with empty provider id when the public id is unknown', () => {
    const bundle = toBuyerOrderBundle({ order: suborder, suborders: [suborder], shipments: [] }, new Map());
    assert.equal(bundle.suborders[0].providerId, '');
  });

  it('cart and quote projections omit buyer identity', () => {
    const cart = toBuyerCart({ id: 'buyerUidSecret', buyerUid: 'buyerUidSecret', items: [{ productId: 'prod1', providerId: 'uidOwnerSecret', quantity: 2 }], couponCode: '', updatedAtIso: '' }, publicIds);
    assert.equal(JSON.stringify(cart).includes('buyerUidSecret'), false);
    assert.equal(cart.items[0].providerId, 'store_public_opaque_1234567890');
    const quote = toBuyerQuote({
      buyerUid: 'buyerUidSecret', couponCode: '', couponApplied: false, couponMessage: '',
      providers: [{ providerId: 'uidOwnerSecret', commercialName: 'Tienda', items: suborder.items, subtotalCop: 10000, discountCop: 0, shippingCop: 8900, totalCop: 18900 }],
      merchandiseSubtotalCop: 10000, discountCop: 0, shippingCop: 8900, totalCop: 18900, currency: 'COP',
    }, publicIds);
    assert.equal(JSON.stringify(quote).includes('uidOwnerSecret'), false);
    assert.equal(JSON.stringify(quote).includes('buyerUidSecret'), false);
  });
});

describe('photo url validation', () => {
  it('accepts only own internal media paths', () => {
    assert.equal(isSafePhotoUrl('/api/market/media/uidOwnerSecret/prod1/foto.jpg', ['uidOwnerSecret']), true);
    assert.equal(isSafePhotoUrl('/api/market/media/otherStoreUid/prod1/foto.jpg', ['uidOwnerSecret']), false);
    assert.equal(isSafePhotoUrl('/api/market/media/uidOwnerSecret/prod1/foto.jpg'), false);
  });

  it('rejects credentialed, local and private external urls', () => {
    assert.equal(isSafePhotoUrl('https://cdn.example.com/foto.jpg'), true);
    assert.equal(isSafePhotoUrl('https://user:pass@cdn.example.com/foto.jpg'), false);
    assert.equal(isSafePhotoUrl('https://localhost/foto.jpg'), false);
    assert.equal(isSafePhotoUrl('https://192.168.1.10/foto.jpg'), false);
    assert.equal(isSafePhotoUrl('http://cdn.example.com/foto.jpg'), false);
    assert.equal(validatePhotoUrls(['/api/market/media/other/prod1/f.jpg'], ['uidOwnerSecret']), null);
  });
});

describe('market id generation', () => {
  it('keeps format with a long cryptographic random part and no collisions in sample', () => {
    const ids = new Set(Array.from({ length: 500 }, () => newMarketId('store')));
    assert.equal(ids.size, 500);
    for (const id of ids) assert.match(id, /^store_[a-z0-9]+_[0-9a-f]{24}$/);
  });
});
