import assert from 'node:assert/strict';
import test from 'node:test';
import { buildOrderTimeline, orderStatusLabel, shipmentStatusLabel } from './orderTracking';
import { collectContextAlerts } from './contextAlerts';
import { helpCategoryForRole } from './pilotResources';

test('seguimiento comercial traduce estados sin jerga interna', () => {
  assert.equal(orderStatusLabel('en_preparacion'), 'En preparación');
  assert.equal(shipmentStatusLabel('en_transito'), 'En tránsito');
  assert.equal(orderStatusLabel('desconocido'), 'En proceso');
});
test('línea de seguimiento marca el paso actual', () => {
  assert.equal(buildOrderTimeline('pagado', ['despachado']).find(s => s.id === 'envio')?.state, 'current');
  assert.equal(buildOrderTimeline('completado', ['entregado']).at(-1)?.state, 'done');
  assert.equal(buildOrderTimeline('cancelado')[0].state, 'alert');
  assert.match(buildOrderTimeline('completado', [], 'solicitada').at(-1)!.label, /revisión/);
});
test('avisos de pedidos solo para propietario con novedad', () => {
  const base = { uid: 'u1', threads: [], appointments: [], today: '2026-12-26' };
  const owner = collectContextAlerts({ ...base, role: 'owner', buyerOrders: [{ id: 'o1', status: 'en_preparacion' }, { id: 'o2', status: 'completado' }] });
  assert.equal(owner.length, 1); assert.equal(owner[0].category, 'pedido');
  assert.equal(collectContextAlerts({ ...base, role: 'vet', clinicOwnerId: 'c', clinicId: 'k', buyerOrders: [{ id: 'o1', status: 'pagado' }] }).length, 0);
});
test('ayuda contextual mapea rol a categoría', () => {
  assert.equal(helpCategoryForRole('vet'), 'zoovio_vet');
  assert.equal(helpCategoryForRole('owner'), 'zoovio_pet');
  assert.equal(helpCategoryForRole('store'), 'primeros_pasos');
});
