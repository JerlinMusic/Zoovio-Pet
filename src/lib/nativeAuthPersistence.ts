export interface NativeSecureStoragePort {
  get(options: { key: string }): Promise<{ value: string }>;
  set(options: { key: string; value: string }): Promise<unknown>;
  remove(options: { key: string }): Promise<unknown>;
}

export interface FirebaseAuthStorageAdapter {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/**
 * Adapts a native Keychain/Keystore plugin to Firebase Auth's AsyncStorage
 * persistence contract. Only a missing key is treated as an empty store;
 * decryption, OS and permission failures propagate and fail closed.
 */
export function createFirebaseAuthStorageAdapter(
  storage: NativeSecureStoragePort,
): FirebaseAuthStorageAdapter {
  return {
    async getItem(key) {
      try {
        return (await storage.get({ key })).value;
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        if (/item with specified key does not exist/i.test(message)) return null;
        throw error;
      }
    },
    async setItem(key, value) {
      await storage.set({ key, value });
    },
    async removeItem(key) {
      await storage.remove({ key });
    },
  };
}
