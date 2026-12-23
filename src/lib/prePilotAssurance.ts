/** A synchronous, in-memory gate: React's disabled state alone cannot stop two submits
 * in the same event turn. Serializes the critical forms without storing patient data. */
export type CriticalWriteKind = 'pet' | 'document' | 'visit' | 'weight' | 'health-grant';
export interface CriticalWriteGate {
  tryAcquire(kind: CriticalWriteKind): (() => void) | undefined;
  hasPending(): boolean;
}
export function createCriticalWriteGate(): CriticalWriteGate {
  let pending: symbol | undefined;
  return {
    tryAcquire(kind) {
      if (pending) return undefined;
      const token = Symbol(kind);
      pending = token;
      return () => { if (pending === token) pending = undefined; };
    },
    hasPending: () => pending !== undefined,
  };
}
export function shouldProtectPendingWrites(gate: CriticalWriteGate, unsavedOutbox: boolean): boolean {
  return gate.hasPending() || unsavedOutbox;
}
/** Async completions/caches must belong to the currently authenticated account. */
export function isCurrentAccount(expectedUid: string | null | undefined, currentUid: string | null | undefined): boolean {
  return Boolean(expectedUid && currentUid && expectedUid === currentUid);
}
