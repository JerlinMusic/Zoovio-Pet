// In-memory idempotency for a single owner/pet/destination/draft.
export interface ConsultPrepSendIntent {
  key: string;
  requestId: string;
  confirmed: boolean;
}
export function resolveConsultPrepSendIntent(
  previous: ConsultPrepSendIntent | null, key: string, createId: () => string
): ConsultPrepSendIntent {
  if (previous?.key === key) return previous;
  return { key, requestId: createId(), confirmed: false };
}
export function confirmConsultPrepSendIntent(intent: ConsultPrepSendIntent): ConsultPrepSendIntent {
  return { ...intent, confirmed: true };
}
