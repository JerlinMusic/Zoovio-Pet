import { test } from 'node:test';
import assert from 'node:assert/strict';
import { resolveConsultPrepSendIntent, confirmConsultPrepSendIntent } from './consultPrepSendIntent.ts';

test('consult preparation retry reuses the same packet id', () => {
  let calls = 0;
  const createId = () => 'pkt_' + ++calls;
  const first = resolveConsultPrepSendIntent(null, 'owner/pet/clinic/draft', createId);
  assert.equal(resolveConsultPrepSendIntent(first, first.key, createId), first);
  assert.equal(calls, 1);
});
test('confirmed preparation remains confirmed for unchanged intent', () => {
  const first = resolveConsultPrepSendIntent(null, 'one', () => 'pkt_1');
  const saved = confirmConsultPrepSendIntent(first);
  assert.equal(resolveConsultPrepSendIntent(saved, 'one', () => 'unexpected').confirmed, true);
});
test('new pet, recipient or changed draft requires a different intent', () => {
  const first = confirmConsultPrepSendIntent(resolveConsultPrepSendIntent(null, 'one', () => 'pkt_1'));
  const next = resolveConsultPrepSendIntent(first, 'two', () => 'pkt_2');
  assert.equal(next.requestId, 'pkt_2');
  assert.equal(next.confirmed, false);
});
