import { SecureStoragePlugin } from 'capacitor-secure-storage-plugin';
import type { Persistence } from 'firebase/auth';

export interface NativeSecureStoragePort {
  get(options: { key: string }): Promise<{ value: string }>;
  set(options: { key: string; value: string }): Promise<unknown>;
  remove(options: { key: string }): Promise<unknown>;
}

type PersistenceValue = Record<string, unknown> | string;
type StorageListener = (value: PersistenceValue | null) => void;

let nativeSecureStorageReady = false;

/**
 * Probes the actual native Keychain/Keystore before Firebase Auth is imported.
 * The app refuses to initialize native Auth if this probe fails.
 */
export async function initializeNativeSecureStorage(
  storage: NativeSecureStoragePort = SecureStoragePlugin,
): Promise<void> {
  const key = '__zoovio_native_auth_storage_probe__';
  const value = 'zoovio-secure-storage-ready';
  await storage.set({ key, value });
  const result = await storage.get({ key });
  if (result.value !== value) {
    throw new Error('Native secure storage probe returned an unexpected value.');
  }
  await storage.remove({ key });
  nativeSecureStorageReady = true;
}

export function isNativeSecureStorageReady(): boolean {
  return nativeSecureStorageReady;
}

/**
 * Firebase Auth's browser entry point does not export its React Native
 * persistence adapter to Vite/Capacitor. This class follows the SDK's
 * PersistenceInternal contract and delegates the serialized Auth state to
 * native Keychain/Keystore storage. Keep it covered by tests when Firebase
 * SDK versions change.
 */
export function createFirebaseAuthPersistence(
  storage: NativeSecureStoragePort = SecureStoragePlugin,
): Persistence {
  class NativeSecurePersistence {
    static type = 'LOCAL' as const;
    readonly type = 'LOCAL' as const;

    async _isAvailable(): Promise<boolean> {
      return nativeSecureStorageReady;
    }

    async _set(key: string, value: PersistenceValue): Promise<void> {
      await storage.set({ key, value: JSON.stringify(value) });
    }

    async _get<T extends PersistenceValue>(key: string): Promise<T | null> {
      try {
        const result = await storage.get({ key });
        return JSON.parse(result.value) as T;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/item with specified key does not exist/i.test(message)) return null;
        throw error;
      }
    }

    async _remove(key: string): Promise<void> {
      await storage.remove({ key });
    }

    _addListener(_key: string, _listener: StorageListener): void {
      // Keychain/Keystore does not expose cross-window storage events.
    }

    _removeListener(_key: string, _listener: StorageListener): void {
      // Keychain/Keystore does not expose cross-window storage events.
    }
  }

  return NativeSecurePersistence as unknown as Persistence;
}
