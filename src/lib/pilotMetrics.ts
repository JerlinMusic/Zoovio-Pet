import type {
  LegalAcceptanceRecord,
  LegalDocumentVersion,
  PilotAnalyticsEvent,
  PilotFeedbackItem,
  PilotParticipant,
  VetRegistration,
} from '../types/zoovioPet';
import { ZOOVIO_MODULES, type ZoovioModuleId } from '../modules/registry';

export interface PilotModuleUtilizationRow {
  moduleId: ZoovioModuleId;
  moduleName: string;
  eventCount: number;
  uniqueUsersCount: number;
  sharePercent: number;
}

export interface PilotMetricsSummary {
  totalParticipants: number;
  invitedCount: number;
  activeParticipantsCount: number;
  pausedOrRevokedCount: number;
  ownersCount: number;
  vetsCount: number;
  storesCount: number;
  vetApprovedCount: number;
  onboardingCompletedCount: number;
  tourCompletedCount: number;
  activationRatePercent: number;
  onboardingRatePercent: number;
  tourRatePercent: number;
  totalTrackedEvents: number;
  uniqueActiveUsersFromEvents: number;
  multiDayRetainedUsers: number;
  day1RetentionPercent: number;
  day7RetentionPercent: number;
  multiDayRetentionPercent: number;
  totalFeedbackCount: number;
  openFeedbackCount: number;
  resolvedFeedbackCount: number;
  criticalOrHighOpenFeedbackCount: number;
  publishedLegalDocsCount: number;
  legalAcceptancesCount: number;
  moduleUtilization: PilotModuleUtilizationRow[];
}

function safePercent(numerator: number, denominator: number): number {
  if (!denominator || denominator <= 0) return 0;
  return Math.round((numerator / denominator) * 100);
}

function parseUtcDayMs(dayKey: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) return null;
  const ms = Date.parse(`${dayKey}T00:00:00.000Z`);
  return Number.isNaN(ms) ? null : ms;
}

export function computePilotMetricsSummary(params: {
  participants: PilotParticipant[];
  events: PilotAnalyticsEvent[];
  feedbackItems: PilotFeedbackItem[];
  legalDocuments: LegalDocumentVersion[];
  legalAcceptances: LegalAcceptanceRecord[];
  vetRegistrations: VetRegistration[];
}): PilotMetricsSummary {
  const {
    participants,
    events,
    feedbackItems,
    legalDocuments,
    legalAcceptances,
    vetRegistrations,
  } = params;

  const totalParticipants = participants.length;
  const invitedCount = participants.filter((p) => p.status === 'invitado').length;
  const activeParticipantsCount = participants.filter((p) => p.status === 'activo').length;
  const pausedOrRevokedCount = participants.filter(
    (p) => p.status === 'pausado' || p.status === 'revocado'
  ).length;

  const ownersCount = participants.filter((p) => p.participantType === 'owner').length;
  const vetsCount = participants.filter((p) => p.participantType === 'vet_independent').length;
  const storesCount = participants.filter((p) => p.participantType === 'store').length;
  const vetApprovedCount = vetRegistrations.filter((v) => v.approvalStatus === 'aprobado').length;

  const onboardingCompletedCount = participants.filter((p) => p.onboardingCompleted === true).length;
  const tourCompletedCount = participants.filter((p) => p.tourCompleted === true).length;

  const activationDenominator = participants.filter((p) => p.status !== 'revocado').length;
  const activationRatePercent = safePercent(activeParticipantsCount, activationDenominator);
  const onboardingRatePercent = safePercent(onboardingCompletedCount, activeParticipantsCount || totalParticipants);
  const tourRatePercent = safePercent(tourCompletedCount, activeParticipantsCount || totalParticipants);

  // Event-driven utilization and retention
  const daysByUser = new Map<string, Set<string>>();
  const firstDayMsByUser = new Map<string, number>();
  const eventCountByModule = new Map<string, number>();
  const usersByModule = new Map<string, Set<string>>();

  for (const ev of events) {
    if (!ev.uid) continue;
    const dayKey = ev.dayKey || ev.createdAtIso.slice(0, 10);
    const dayMs = parseUtcDayMs(dayKey);
    if (dayMs !== null) {
      if (!daysByUser.has(ev.uid)) daysByUser.set(ev.uid, new Set());
      daysByUser.get(ev.uid)!.add(dayKey);
      const existingFirst = firstDayMsByUser.get(ev.uid);
      if (existingFirst === undefined || dayMs < existingFirst) {
        firstDayMsByUser.set(ev.uid, dayMs);
      }
    }

    if (ev.moduleId) {
      eventCountByModule.set(ev.moduleId, (eventCountByModule.get(ev.moduleId) || 0) + 1);
      if (!usersByModule.has(ev.moduleId)) usersByModule.set(ev.moduleId, new Set());
      usersByModule.get(ev.moduleId)!.add(ev.uid);
    }
  }

  const uniqueActiveUsersFromEvents = daysByUser.size;
  let multiDayRetainedUsers = 0;
  let day1RetainedUsers = 0;
  let day7RetainedUsers = 0;
  const ONE_DAY_MS = 24 * 60 * 60 * 1000;

  for (const [uid, daySet] of daysByUser.entries()) {
    if (daySet.size >= 2) {
      multiDayRetainedUsers += 1;
    }
    const firstMs = firstDayMsByUser.get(uid);
    if (firstMs === undefined) continue;
    let returnedD1 = false;
    let returnedD7 = false;
    for (const dk of daySet) {
      const ms = parseUtcDayMs(dk);
      if (ms === null) continue;
      const diffDays = Math.round((ms - firstMs) / ONE_DAY_MS);
      if (diffDays >= 1) returnedD1 = true;
      if (diffDays >= 7) returnedD7 = true;
    }
    if (returnedD1) day1RetainedUsers += 1;
    if (returnedD7) day7RetainedUsers += 1;
  }

  const totalTrackedEvents = events.length;
  const moduleUtilization: PilotModuleUtilizationRow[] = ZOOVIO_MODULES.map((mod) => {
    const count = eventCountByModule.get(mod.id) || 0;
    const uniqueUsers = usersByModule.get(mod.id)?.size || 0;
    return {
      moduleId: mod.id,
      moduleName: mod.name,
      eventCount: count,
      uniqueUsersCount: uniqueUsers,
      sharePercent: safePercent(count, totalTrackedEvents),
    };
  });

  const totalFeedbackCount = feedbackItems.length;
  const openFeedbackCount = feedbackItems.filter(
    (f) => f.status === 'nuevo' || f.status === 'en_revision'
  ).length;
  const resolvedFeedbackCount = feedbackItems.filter((f) => f.status === 'resuelto').length;
  const criticalOrHighOpenFeedbackCount = feedbackItems.filter(
    (f) =>
      (f.status === 'nuevo' || f.status === 'en_revision') &&
      (f.severity === 'critica' || f.severity === 'alta')
  ).length;

  const publishedLegalDocsCount = legalDocuments.filter((d) => d.status === 'publicado').length;

  return {
    totalParticipants,
    invitedCount,
    activeParticipantsCount,
    pausedOrRevokedCount,
    ownersCount,
    vetsCount,
    storesCount,
    vetApprovedCount,
    onboardingCompletedCount,
    tourCompletedCount,
    activationRatePercent,
    onboardingRatePercent,
    tourRatePercent,
    totalTrackedEvents,
    uniqueActiveUsersFromEvents,
    multiDayRetainedUsers,
    day1RetentionPercent: safePercent(day1RetainedUsers, uniqueActiveUsersFromEvents),
    day7RetentionPercent: safePercent(day7RetainedUsers, uniqueActiveUsersFromEvents),
    multiDayRetentionPercent: safePercent(multiDayRetainedUsers, uniqueActiveUsersFromEvents),
    totalFeedbackCount,
    openFeedbackCount,
    resolvedFeedbackCount,
    criticalOrHighOpenFeedbackCount,
    publishedLegalDocsCount,
    legalAcceptancesCount: legalAcceptances.length,
    moduleUtilization,
  };
}

export function normalizeInviteCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 24);
}

export function generatePilotInviteCode(role: 'owner' | 'vet_independent' | 'store'): string {
  const prefix = role === 'vet_independent' ? 'ZV-VET' : role === 'store' ? 'ZV-STR' : 'ZV-TUT';
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  for (const byte of bytes) suffix += chars[byte & 31];
  return `${prefix}-${suffix}`;
}
