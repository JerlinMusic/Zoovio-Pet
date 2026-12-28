import assert from 'node:assert/strict';
import test from 'node:test';
import { createFirebaseAuthStorageAdapter, type NativeSecureStoragePort } from './nativeAuthPersistence.ts';

function createStore() {
  const values = new Map<string, string>();
  const storage: NativeSecureStoragePort = {
    async get({key}) {
      if (!values.has(key)) throw new Error('Item with specified key does not exist');
      return {value: values.get(key)!};
    },
    async set({key,value}) { values.set(key,value); },
    async remove({key}) { values.delete(key); },
  };
  return {storage, values};
}

test('Firebase Auth secure persistence stores and restores the serialized session', async () => {
  const {storage,values}=createStore();
  const adapter=createFirebaseAuthStorageAdapter(storage);
  await adapter.setItem('firebase:authUser:app','{"uid":"owner-1"}');
  assert.equal(await adapter.getItem('firebase:authUser:app'),'{"uid":"owner-1"}');
  assert.equal(values.size,1);
  await adapter.removeItem('firebase:authUser:app');
  assert.equal(await adapter.getItem('firebase:authUser:app'),null);
});

test('Firebase Auth secure persistence treats only a missing key as empty storage', async () => {
  const {storage}=createStore();
  const adapter=createFirebaseAuthStorageAdapter(storage);
  assert.equal(await adapter.getItem('missing'),null);
  const broken: NativeSecureStoragePort = {
    async get() { throw new Error('DECRYPTION_FAILED'); },
    async set() { throw new Error('KEY_INVALIDATED'); },
    async remove() { throw new Error('OS_ERROR'); },
  };
  const strictAdapter=createFirebaseAuthStorageAdapter(broken);
  await assert.rejects(strictAdapter.getItem('auth'),/DECRYPTION_FAILED/);
  await assert.rejects(strictAdapter.setItem('auth','secret'),/KEY_INVALIDATED/);
  await assert.rejects(strictAdapter.removeItem('auth'),/OS_ERROR/);
});
