export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

const allowedOperations = new Set<unknown>(Object.values(OperationType));
const allowedCodes = new Set([
  'aborted', 'already-exists', 'cancelled', 'data-loss', 'deadline-exceeded',
  'failed-precondition', 'internal', 'invalid-argument', 'not-found',
  'out-of-range', 'permission-denied', 'resource-exhausted', 'unauthenticated',
  'unavailable', 'unimplemented', 'unknown',
]);

export interface FirestoreErrorInfo {
  event: 'firestore_operation_failed';
  operationType: OperationType | 'unknown';
  code: string;
}

export function firestoreErrorDiagnostic(error: unknown, operationType: OperationType): FirestoreErrorInfo {
  let code = 'unknown';
  // Read only the Firebase SDK's own code. Don't inspect provider text, stack, or auth metadata.
  if (error && typeof error === 'object') {
    try {
      const candidate: unknown = Object.getOwnPropertyDescriptor(error, 'code')?.value;
      if (typeof candidate === 'string' && candidate.length <= 32) {
        const normalized = candidate.replace(/^firestore\//, '');
        if (allowedCodes.has(normalized)) code = normalized;
      }
    } catch { /* Diagnostics must not prevent the original operation from failing safely. */ }
  }
  return {
    event: 'firestore_operation_failed',
    operationType: allowedOperations.has(operationType) ? operationType : 'unknown',
    code,
  };
}

export function safeFirestoreOperationError({ code }: FirestoreErrorInfo): Error & { code: string } {
  return Object.assign(new Error('No se pudo completar la operación de datos.'), { code });
}
