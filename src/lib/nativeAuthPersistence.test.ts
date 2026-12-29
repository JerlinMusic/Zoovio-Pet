import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createFirebaseAuthPersistence,
  initializeNativeSecureStorage,
  isNativeSecureStorageReady,
  type NativeSecureStoragePort,
} from './nativeAuthPersistence.ts';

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

test('native secure storage must pass a write/read/remove probe before Auth can initialize', async () => {
  assert.equal(isNativeSecureStorageReady(), false);
  const broken: NativeSecureStoragePort = {
    async get() { throw new Error('KEYCHAIN_LOCKED'); },
    async set() { throw new Error('KEYSTORE_INVALIDATED'); },
    async remove() { throw new Error('OS_ERROR'); },
  };
  await assert.rejects(initializeNativeSecureStorage(broken),/KEYSTORE_INVALIDATED/);
  assert.equal(isNativeSecureStorageReady(), false);
  const {storage}=createStore();
  await initializeNativeSecureStorage(storage);
  assert.equal(isNativeSecureStorageReady(), true);
});

test('Firebase Auth persistence stores and restores serialized sessions through secure storage', async () => {
  const {storage,values}=createStore();
  const PersistenceClass=createFirebaseAuthPersistence(storage) as unknown as new () => {
    type: string;
    _isAvailable(): Promise<boolean>;
    _set(key:string,value:Record<string,unknown>|string):Promise<void>;
    _get<T extends Record<string,unknown>|string>(key:string):Promise<T|null>;
    _remove(key:string):Promise<void>;
  };
  const persistence=new PersistenceClass();
  assert.equal(persistence.type,'LOCAL');
  assert.equal(await persistence._isAvailable(),true);
  await persistence._set('firebase:authUser:app',{uid:'owner-1'});
  assert.equal(values.get('firebase:authUser:app'),'{"uid":"owner-1"}');
  assert.deepEqual(await persistence._get('firebase:authUser:app'),{uid:'owner-1'});
  await persistence._remove('firebase:authUser:app');
  assert.equal(await persistence._get('firebase:authUser:app'),null);
});

test('secure persistence propagates decryption and OS failures instead of degrading to memory', async () => {
  const broken: NativeSecureStoragePort = {
    async get() { throw new Error('DECRYPTION_FAILED'); },
    async set() { throw new Error('KEY_INVALIDATED'); },
    async remove() { throw new Error('OS_ERROR'); },
  };
  const PersistenceClass=createFirebaseAuthPersistence(broken) as unknown as new () => {
    _get<T extends Record<string,unknown>|string>(key:string):Promise<T|null>;
    _set(key:string,value:Record<string,unknown>|string):Promise<void>;
    _remove(key:string):Promise<void>;
  };
  const persistence=new PersistenceClass();
  await assert.rejects(persistence._get('auth'),/DECRYPTION_FAILED/);
  await assert.rejects(persistence._set('auth','secret'),/KEY_INVALIDATED/);
  await assert.rejects(persistence._remove('auth'),/OS_ERROR/);
});
