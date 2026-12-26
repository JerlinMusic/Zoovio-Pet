export type ZoovioAiFeature =
  | 'petbot_chat'
  | 'chat_assistant'
  | 'document_analysis'
  | 'intelligence_analyze'
  | 'exam_analysis'
  | 'voice_transcribe'
  | 'market_ai';

export type ZoovioAiOutcome = 'success' | 'fallback' | 'error' | 'quota_blocked';

export interface ZoovioAiAuditEvent {
  timestampIso: string;
  feature: ZoovioAiFeature;
  outcome: ZoovioAiOutcome;
  roleMode: 'owner' | 'vet' | 'store' | 'system';
  durationMs: number;
  usedFallback: boolean;
  errorCode?: string;
}

export interface ZoovioAiFeatureStats {
  requests: number;
  successes: number;
  fallbacks: number;
  errors: number;
  quotaBlocked: number;
}

export interface ZoovioAiCoreSummary {
  dateUtc: string;
  budgetMode: 'zero_cost';
  softDailyLimit: number;
  totalRequests: number;
  remainingSoftQuota: number;
  successCount: number;
  fallbackCount: number;
  errorCount: number;
  quotaBlockedCount: number;
  quotaState: 'normal' | 'warning' | 'limit_reached';
  byFeature: Record<ZoovioAiFeature, ZoovioAiFeatureStats>;
  recentEvents: ZoovioAiAuditEvent[];
}

export interface RecordAiCoreEventInput {
  feature: ZoovioAiFeature;
  outcome: ZoovioAiOutcome;
  roleMode?: 'owner' | 'vet' | 'store' | 'system';
  durationMs?: number;
  usedFallback?: boolean;
  errorCode?: string;
}

const ALL_FEATURES: readonly ZoovioAiFeature[] = [
  'petbot_chat',
  'chat_assistant',
  'document_analysis',
  'intelligence_analyze',
  'exam_analysis',
  'voice_transcribe',
  'market_ai',
] as const;

const MAX_AUDIT_EVENTS = 50;
const DEFAULT_SOFT_DAILY_LIMIT = 250;
const SAFE_ERROR_CODE_RE = /^[A-Z0-9_:-]{1,48}$/;

function createEmptyFeatureStats(): ZoovioAiFeatureStats {
  return {
    requests: 0,
    successes: 0,
    fallbacks: 0,
    errors: 0,
    quotaBlocked: 0,
  };
}

function createInitialByFeature(): Record<ZoovioAiFeature, ZoovioAiFeatureStats> {
  return {
    petbot_chat: createEmptyFeatureStats(),
    chat_assistant: createEmptyFeatureStats(),
    document_analysis: createEmptyFeatureStats(),
    intelligence_analyze: createEmptyFeatureStats(),
    exam_analysis: createEmptyFeatureStats(),
    voice_transcribe: createEmptyFeatureStats(),
    market_ai: createEmptyFeatureStats(),
  };
}

function utcDayKey(now: Date): string {
  return now.toISOString().slice(0, 10);
}

function parseSoftDailyLimit(raw?: number | string): number {
  const num = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(num) || num < 1) return DEFAULT_SOFT_DAILY_LIMIT;
  return Math.min(Math.floor(num), 100_000);
}

function sanitizeErrorCode(raw?: string): string | undefined {
  if (!raw) return undefined;
  const upper = String(raw).trim().toUpperCase().replace(/[^A-Z0-9_:-]/g, '').slice(0, 48);
  return SAFE_ERROR_CODE_RE.test(upper) ? upper : 'INTERNAL_ERROR';
}

export function validateAiTextInput(
  raw: unknown,
  maxLength = 3000
): { ok: true; value: string } | { ok: false; reason: 'empty' | 'invalid_type' | 'too_long' } {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'invalid_type' };
  }
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) {
    return { ok: false, reason: 'empty' };
  }
  if (normalized.length > maxLength) {
    return { ok: false, reason: 'too_long' };
  }
  return { ok: true, value: normalized };
}

export interface ZoovioAiCoreOptions {
  softDailyLimit?: number | string;
  now?: () => Date;
  maxAuditEvents?: number;
}

/**
 * Zoovio AI Core — capa técnica interna de supervisión y control de cuota ($0 COP).
 * Solo almacena metadatos técnicos en memoria (sin PII, sin prompts y sin texto clínico).
 */
export function createZoovioAiCore(options: ZoovioAiCoreOptions = {}) {
  const softDailyLimit = parseSoftDailyLimit(options.softDailyLimit);
  const nowFn = options.now ?? (() => new Date());
  const maxEvents = Math.max(5, Math.min(options.maxAuditEvents ?? MAX_AUDIT_EVENTS, 200));

  let activeDateUtc = utcDayKey(nowFn());
  let totalRequests = 0;
  let successCount = 0;
  let fallbackCount = 0;
  let errorCount = 0;
  let quotaBlockedCount = 0;
  let byFeature = createInitialByFeature();
  let recentEvents: ZoovioAiAuditEvent[] = [];

  function ensureCurrentDay(): Date {
    const now = nowFn();
    const key = utcDayKey(now);
    if (key !== activeDateUtc) {
      activeDateUtc = key;
      totalRequests = 0;
      successCount = 0;
      fallbackCount = 0;
      errorCount = 0;
      quotaBlockedCount = 0;
      byFeature = createInitialByFeature();
      recentEvents = [];
    }
    return now;
  }

  function checkQuota(): {
    allowed: boolean;
    remaining: number;
    quotaState: 'normal' | 'warning' | 'limit_reached';
  } {
    ensureCurrentDay();
    const remaining = Math.max(0, softDailyLimit - totalRequests);
    const ratio = totalRequests / softDailyLimit;
    const quotaState =
      remaining === 0 ? 'limit_reached' : ratio >= 0.8 ? 'warning' : 'normal';
    return {
      allowed: remaining > 0,
      remaining,
      quotaState,
    };
  }

  function recordEvent(input: RecordAiCoreEventInput): ZoovioAiAuditEvent {
    const now = ensureCurrentDay();
    const feature = ALL_FEATURES.includes(input.feature) ? input.feature : 'chat_assistant';
    const roleMode = input.roleMode === 'vet' || input.roleMode === 'owner' || input.roleMode === 'store' ? input.roleMode : 'system';
    const durationMs =
      typeof input.durationMs === 'number' && Number.isFinite(input.durationMs) && input.durationMs >= 0
        ? Math.min(Math.round(input.durationMs), 300_000)
        : 0;
    const usedFallback = Boolean(input.usedFallback || input.outcome === 'fallback');
    const errorCode = sanitizeErrorCode(input.errorCode);

    totalRequests += 1;
    const stats = byFeature[feature];
    stats.requests += 1;

    if (input.outcome === 'success') {
      successCount += 1;
      stats.successes += 1;
    } else if (input.outcome === 'fallback') {
      fallbackCount += 1;
      stats.fallbacks += 1;
    } else if (input.outcome === 'quota_blocked') {
      quotaBlockedCount += 1;
      stats.quotaBlocked += 1;
    } else {
      errorCount += 1;
      stats.errors += 1;
    }

    if (usedFallback && input.outcome !== 'fallback') {
      fallbackCount += 1;
      stats.fallbacks += 1;
    }

    const event: ZoovioAiAuditEvent = {
      timestampIso: now.toISOString(),
      feature,
      outcome: input.outcome,
      roleMode,
      durationMs,
      usedFallback,
      ...(errorCode ? { errorCode } : {}),
    };

    recentEvents.unshift(event);
    if (recentEvents.length > maxEvents) {
      recentEvents.length = maxEvents;
    }

    return event;
  }

  function getSummary(): ZoovioAiCoreSummary {
    ensureCurrentDay();
    const { remaining, quotaState } = checkQuota();
    const clonedByFeature = createInitialByFeature();
    for (const feature of ALL_FEATURES) {
      clonedByFeature[feature] = { ...byFeature[feature] };
    }
    return {
      dateUtc: activeDateUtc,
      budgetMode: 'zero_cost',
      softDailyLimit,
      totalRequests,
      remainingSoftQuota: remaining,
      successCount,
      fallbackCount,
      errorCount,
      quotaBlockedCount,
      quotaState,
      byFeature: clonedByFeature,
      recentEvents: recentEvents.map((ev) => ({ ...ev })),
    };
  }

  return {
    checkQuota,
    recordEvent,
    getSummary,
  };
}

export const zoovioAiCore = createZoovioAiCore({
  softDailyLimit:
    typeof process !== 'undefined' ? process.env?.ZOOVIO_AI_DAILY_SOFT_LIMIT : undefined,
});
