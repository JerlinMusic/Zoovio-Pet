/** Account and subscription fences. No patient data or telemetry is stored here. */
export function canApplyScopedUpdate(expectedUid: string, currentUid: string | null | undefined, hydratedUid: string | null, active = true): boolean {
  return active && Boolean(expectedUid) && expectedUid === currentUid && expectedUid === hydratedUid;
}
export function retainScopedBuckets<T>(data: Record<string, T>, allowed: ReadonlySet<string>): Record<string, T> {
  const keys = Object.keys(data);
  if (keys.every(key => allowed.has(key))) return data;
  return Object.fromEntries(keys.filter(key => allowed.has(key)).map(key => [key, data[key]]));
}
export function syncRetryDelay(attempt: number): number {
  return Math.min(30_000, 5_000 * 2 ** Math.max(0, Math.min(3, Math.floor(attempt) - 1)));
}
