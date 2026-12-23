export type TeleVetRole = 'owner' | 'vet';

export type TeleVetEvolution = 'mejorando' | 'estable' | 'requiere_revision';

export type TeleVetSessionStatus =
  | 'programada'
  | 'en_curso'
  | 'completada'
  | 'requiere_presencial';

export type TeleVetPostOpKey =
  | 'herida'
  | 'apetito'
  | 'dolorControlado'
  | 'medicacionAlDia';

export interface TeleVetPostOpChecks {
  herida: boolean;
  apetito: boolean;
  dolorControlado: boolean;
  medicacionAlDia: boolean;
}

export interface TeleVetFollowUpNote {
  id: string;
  authorRole: TeleVetRole;
  authorLabel: string;
  text: string;
  createdAtIso: string;
}

export interface TeleVetSessionRecord {
  id: string;
  petId: string;
  petName: string;
  clinicId?: string;
  clinicName?: string;
  createdAt: string;
  createdAtIso: string;
  updatedAtIso: string;
  authorRole: TeleVetRole;
  authorLabel: string;
  status: TeleVetSessionStatus;
  meetingUrl: string;
  evolution: TeleVetEvolution;
  postOpChecks: TeleVetPostOpChecks;
  sharedDocumentLabel: string;
  recommendations: string;
  followUpDate?: string;
  acknowledgedByOwner: boolean;
  acknowledgedByVet: boolean;
  followUpNotes: TeleVetFollowUpNote[];
}

export const TELEVET_SHARED_EVENT = 'zoovio-televet-updated';

export const TELEVET_EVOLUTION_LABELS: Record<TeleVetEvolution, string> = {
  mejorando: 'Mejorando',
  estable: 'Estable',
  requiere_revision: 'Requiere revisión presencial',
};

export const TELEVET_STATUS_LABELS: Record<TeleVetSessionStatus, string> = {
  programada: 'Programada',
  en_curso: 'En curso',
  completada: 'Completada',
  requiere_presencial: 'Revisión presencial',
};

export const TELEVET_POSTOP_LABELS: Array<{ key: TeleVetPostOpKey; label: string }> = [
  { key: 'herida', label: 'Herida / incisión revisada sin secreción' },
  { key: 'apetito', label: 'Apetito e hidratación conservados' },
  { key: 'dolorControlado', label: 'Signos de dolor controlados' },
  { key: 'medicacionAlDia', label: 'Medicación administrada según indicación' },
];

export const MAX_TELEVET_SESSIONS = 24;

function sanitizeStorageToken(value: string): string {
  return value.replace(/[^a-zA-Z0-9_-]/g, '_') || 'mascota';
}

export function sharedTeleVetStorageKey(petId: string): string {
  return `zoovio.televet.shared.v2.${sanitizeStorageToken(petId)}`;
}

export function legacyTeleVetStorageKey(scopeKey: string): string {
  return `zoovio.televet.v1.${sanitizeStorageToken(scopeKey)}`;
}

export function isSafeHttpsUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function buildDefaultTeleVetRoomUrl(petId: string): string {
  const safeRoom = petId.replace(/[^a-zA-Z0-9]/g, '').slice(-16) || 'seguimiento';
  return `https://meet.jit.si/ZoovioTeleVet-${safeRoom}`;
}

export function normalizeTeleVetRecord(
  raw: unknown,
  fallbackPetId: string,
  fallbackPetName = 'Mascota'
): TeleVetSessionRecord | null {
  if (!raw || typeof raw !== 'object') return null;
  const item = raw as Partial<TeleVetSessionRecord>;
  if (!item.id || typeof item.id !== 'string') return null;

  const evolution: TeleVetEvolution =
    item.evolution === 'mejorando' ||
    item.evolution === 'estable' ||
    item.evolution === 'requiere_revision'
      ? item.evolution
      : 'estable';

  const status: TeleVetSessionStatus =
    item.status === 'programada' ||
    item.status === 'en_curso' ||
    item.status === 'completada' ||
    item.status === 'requiere_presencial'
      ? item.status
      : evolution === 'requiere_revision'
        ? 'requiere_presencial'
        : 'programada';

  const authorRole: TeleVetRole = item.authorRole === 'vet' ? 'vet' : 'owner';
  const createdAt =
    typeof item.createdAt === 'string' && /^\d{4}-\d{2}-\d{2}/.test(item.createdAt)
      ? item.createdAt.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const createdAtIso =
    typeof item.createdAtIso === 'string' && item.createdAtIso
      ? item.createdAtIso
      : `${createdAt}T12:00:00.000Z`;
  const updatedAtIso =
    typeof item.updatedAtIso === 'string' && item.updatedAtIso
      ? item.updatedAtIso
      : createdAtIso;

  const rawChecks = item.postOpChecks || ({} as Partial<TeleVetPostOpChecks>);
  const postOpChecks: TeleVetPostOpChecks = {
    herida: Boolean(rawChecks.herida),
    apetito: typeof rawChecks.apetito === 'boolean' ? rawChecks.apetito : true,
    dolorControlado:
      typeof rawChecks.dolorControlado === 'boolean' ? rawChecks.dolorControlado : true,
    medicacionAlDia:
      typeof rawChecks.medicacionAlDia === 'boolean' ? rawChecks.medicacionAlDia : true,
  };

  const followUpNotes: TeleVetFollowUpNote[] = Array.isArray(item.followUpNotes)
    ? item.followUpNotes
        .filter(
          (n): n is TeleVetFollowUpNote =>
            Boolean(n && typeof n === 'object' && typeof n.id === 'string' && typeof n.text === 'string')
        )
        .map((n) => ({
          id: n.id,
          authorRole: n.authorRole === 'vet' ? 'vet' : 'owner',
          authorLabel:
            typeof n.authorLabel === 'string' && n.authorLabel
              ? n.authorLabel
              : n.authorRole === 'vet'
                ? 'Clínica'
                : 'Tutor',
          text: n.text.slice(0, 400),
          createdAtIso:
            typeof n.createdAtIso === 'string' ? n.createdAtIso : updatedAtIso,
        }))
    : [];

  return {
    id: item.id,
    petId: typeof item.petId === 'string' && item.petId ? item.petId : fallbackPetId,
    petName: typeof item.petName === 'string' && item.petName ? item.petName : fallbackPetName,
    clinicId: typeof item.clinicId === 'string' && item.clinicId ? item.clinicId : undefined,
    clinicName:
      typeof item.clinicName === 'string' && item.clinicName ? item.clinicName : undefined,
    createdAt,
    createdAtIso,
    updatedAtIso,
    authorRole,
    authorLabel:
      typeof item.authorLabel === 'string' && item.authorLabel
        ? item.authorLabel
        : authorRole === 'vet'
          ? 'Clínica'
          : 'Tutor',
    status,
    meetingUrl:
      typeof item.meetingUrl === 'string' && isSafeHttpsUrl(item.meetingUrl)
        ? item.meetingUrl
        : buildDefaultTeleVetRoomUrl(fallbackPetId),
    evolution,
    postOpChecks,
    sharedDocumentLabel:
      typeof item.sharedDocumentLabel === 'string' ? item.sharedDocumentLabel.slice(0, 140) : '',
    recommendations:
      typeof item.recommendations === 'string' ? item.recommendations.slice(0, 600) : '',
    followUpDate:
      typeof item.followUpDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(item.followUpDate)
        ? item.followUpDate
        : undefined,
    acknowledgedByOwner:
      typeof item.acknowledgedByOwner === 'boolean'
        ? item.acknowledgedByOwner
        : authorRole === 'owner',
    acknowledgedByVet:
      typeof item.acknowledgedByVet === 'boolean'
        ? item.acknowledgedByVet
        : authorRole === 'vet',
    followUpNotes,
  };
}

function mergeSessionLists(
  primary: TeleVetSessionRecord[],
  secondary: TeleVetSessionRecord[]
): TeleVetSessionRecord[] {
  const byId = new Map<string, TeleVetSessionRecord>();
  for (const record of [...primary, ...secondary]) {
    const existing = byId.get(record.id);
    if (!existing || record.updatedAtIso.localeCompare(existing.updatedAtIso) > 0) {
      byId.set(record.id, record);
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => b.updatedAtIso.localeCompare(a.updatedAtIso))
    .slice(0, MAX_TELEVET_SESSIONS);
}

export interface StorageLike {
  length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function loadSharedTeleVetSessions(
  petId: string,
  options?: {
    petName?: string;
    legacyScopeKey?: string;
    storage?: StorageLike;
  }
): TeleVetSessionRecord[] {
  const storage =
    options?.storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!storage || !petId) return [];

  const canonicalKey = sharedTeleVetStorageKey(petId);
  let canonical: TeleVetSessionRecord[] = [];
  try {
    const raw = storage.getItem(canonicalKey);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        canonical = parsed
          .map((item) => normalizeTeleVetRecord(item, petId, options?.petName))
          .filter((r): r is TeleVetSessionRecord => r !== null);
      }
    }
  } catch {
    canonical = [];
  }

  // Pull legacy per-role v1 records saved for this petId so owner and vet immediately share history.
  const petSuffix = `_${sanitizeStorageToken(petId)}`;
  const legacyRecords: TeleVetSessionRecord[] = [];
  const legacyKeys = new Set<string>();
  if (options?.legacyScopeKey) {
    legacyKeys.add(legacyTeleVetStorageKey(options.legacyScopeKey));
  }
  for (let i = 0; i < storage.length; i += 1) {
    const k = storage.key(i);
    if (k && k.startsWith('zoovio.televet.v1.') && k.endsWith(petSuffix)) {
      legacyKeys.add(k);
    }
  }
  for (const key of legacyKeys) {
    try {
      const raw = storage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) continue;
      for (const item of parsed) {
        const normalized = normalizeTeleVetRecord(item, petId, options?.petName);
        if (normalized) legacyRecords.push(normalized);
      }
    } catch {
      // Ignore malformed legacy entries safely
    }
  }

  const merged = mergeSessionLists(canonical, legacyRecords);
  if (legacyRecords.length > 0 && merged.length > 0) {
    try {
      storage.setItem(canonicalKey, JSON.stringify(merged));
    } catch {
      // Ignore quota errors safely
    }
  }
  return merged;
}

export function saveSharedTeleVetSessions(
  petId: string,
  sessions: TeleVetSessionRecord[],
  storage?: StorageLike
): void {
  const target = storage ?? (typeof window !== 'undefined' ? window.localStorage : undefined);
  if (!target || !petId) return;
  const trimmed = sessions.slice(0, MAX_TELEVET_SESSIONS);
  try {
    target.setItem(sharedTeleVetStorageKey(petId), JSON.stringify(trimmed));
  } catch {
    // Ignore quota errors safely
  }
  if (!storage && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(TELEVET_SHARED_EVENT, { detail: { petId } }));
  }
}

export function upsertTeleVetSession(
  sessions: TeleVetSessionRecord[],
  record: TeleVetSessionRecord
): TeleVetSessionRecord[] {
  return mergeSessionLists([record], sessions);
}

export function updateTeleVetSessionStatus(
  sessions: TeleVetSessionRecord[],
  sessionId: string,
  status: TeleVetSessionStatus,
  actorRole: TeleVetRole,
  nowIso = new Date().toISOString()
): TeleVetSessionRecord[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    return {
      ...session,
      status,
      evolution: status === 'requiere_presencial' ? 'requiere_revision' : session.evolution,
      acknowledgedByOwner: actorRole === 'owner' ? true : session.acknowledgedByOwner,
      acknowledgedByVet: actorRole === 'vet' ? true : session.acknowledgedByVet,
      updatedAtIso: nowIso,
    };
  });
}

export function acknowledgeTeleVetSession(
  sessions: TeleVetSessionRecord[],
  sessionId: string,
  actorRole: TeleVetRole,
  nowIso = new Date().toISOString()
): TeleVetSessionRecord[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    return {
      ...session,
      acknowledgedByOwner: actorRole === 'owner' ? true : session.acknowledgedByOwner,
      acknowledgedByVet: actorRole === 'vet' ? true : session.acknowledgedByVet,
      updatedAtIso: nowIso,
    };
  });
}

export function toggleTeleVetPostOpCheck(
  sessions: TeleVetSessionRecord[],
  sessionId: string,
  checkKey: TeleVetPostOpKey,
  nowIso = new Date().toISOString()
): TeleVetSessionRecord[] {
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    return {
      ...session,
      postOpChecks: {
        ...session.postOpChecks,
        [checkKey]: !session.postOpChecks[checkKey],
      },
      updatedAtIso: nowIso,
    };
  });
}

export function addTeleVetFollowUpNote(
  sessions: TeleVetSessionRecord[],
  sessionId: string,
  note: {
    authorRole: TeleVetRole;
    authorLabel: string;
    text: string;
  },
  nowIso = new Date().toISOString()
): TeleVetSessionRecord[] {
  const cleanText = note.text.trim().slice(0, 400);
  if (!cleanText) return sessions;
  return sessions.map((session) => {
    if (session.id !== sessionId) return session;
    const entry: TeleVetFollowUpNote = {
      id: `tvn_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      authorRole: note.authorRole,
      authorLabel: note.authorLabel.trim() || (note.authorRole === 'vet' ? 'Clínica' : 'Tutor'),
      text: cleanText,
      createdAtIso: nowIso,
    };
    return {
      ...session,
      followUpNotes: [...session.followUpNotes, entry].slice(-20),
      acknowledgedByOwner: note.authorRole === 'owner' ? true : session.acknowledgedByOwner,
      acknowledgedByVet: note.authorRole === 'vet' ? true : session.acknowledgedByVet,
      updatedAtIso: nowIso,
    };
  });
}

export function deleteTeleVetSession(
  sessions: TeleVetSessionRecord[],
  sessionId: string
): TeleVetSessionRecord[] {
  return sessions.filter((session) => session.id !== sessionId);
}

export function formatTeleVetSummaryText(session: TeleVetSessionRecord): string {
  const checks = TELEVET_POSTOP_LABELS.map(
    (item) => `- [${session.postOpChecks[item.key] ? 'x' : ' '}] ${item.label}`
  ).join('\n');
  const notes = session.followUpNotes.length
    ? `\nSeguimiento:\n${session.followUpNotes
        .map((n) => `- ${n.authorLabel}: ${n.text}`)
        .join('\n')}`
    : '';
  return [
    `Zoovio TeleVet · ${session.petName} (${session.createdAt})`,
    `Estado: ${TELEVET_STATUS_LABELS[session.status]}`,
    `Evolución: ${TELEVET_EVOLUTION_LABELS[session.evolution]}`,
    session.clinicName ? `Clínica: ${session.clinicName}` : '',
    session.sharedDocumentLabel ? `Documento: ${session.sharedDocumentLabel}` : '',
    session.followUpDate ? `Próximo control sugerido: ${session.followUpDate}` : '',
    `Sala HTTPS: ${session.meetingUrl}`,
    session.recommendations ? `Recomendaciones: ${session.recommendations}` : '',
    `Control posoperatorio:\n${checks}`,
    notes,
  ]
    .filter(Boolean)
    .join('\n');
}
