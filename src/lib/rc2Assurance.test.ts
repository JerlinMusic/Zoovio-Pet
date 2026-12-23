import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canApplyScopedUpdate, retainScopedBuckets, syncRetryDelay } from './rc2Assurance';
test('session fences reject old identities and disposed subscriptions', () => {
  assert.equal(canApplyScopedUpdate('a', 'a', 'a'), true);
  assert.equal(canApplyScopedUpdate('a', 'b', 'a'), false);
  assert.equal(canApplyScopedUpdate('a', 'a', 'b'), false);
  assert.equal(canApplyScopedUpdate('a', null, 'a'), false);
  assert.equal(canApplyScopedUpdate('a', 'a', 'a', false), false);
});
test('scope pruning preserves stable buckets and removes revoked records', () => {
  const data = { alice: [1], bob: [2] };
  assert.equal(retainScopedBuckets(data, new Set(['alice', 'bob'])), data);
  assert.deepEqual(retainScopedBuckets(data, new Set(['alice'])), { alice: [1] });
  assert.deepEqual(retainScopedBuckets(data, new Set()), {});
});
test('retry delay is bounded', () => {
  assert.deepEqual([1,2,3,4,100].map(syncRetryDelay), [5000,10000,20000,30000,30000]);
});
