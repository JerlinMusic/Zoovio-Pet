import { isJournalEnvelope, isSafeCacheKey, arrayOrEmpty, objectOrEmpty, timestampParts } from './operationalRefinement';
import {
  Timestamp,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  serverTimestamp,
  setDoc,
  updateDoc,
  runTransaction,
  type Firestore,
} from 'firebase/firestore';
import type {
  Appointment,
  AppointmentStatus,
  AuditActionType,
  ChatAttachment,
  ChatAttachmentType,
  ChatHealthStatus,
  ChatMessage,
  ChatMessageType,
  ChatThread,
  Clinic,
  ClinicService,
  DocumentAvailability,
  DocumentType,
  MedicalRecord,
  MedicationDoseLog,
  MedicationPlan,
  MedicationPlanStatus,
  PassportAccessLevel,
  PassportAuditLog,
  Pet,
  PetDocument,
  PetPassport,
  PetSpecies,
  ChatRole,
  QrAccessToken,
  QrPublicVisibility,
  RecordCategory,
  RecordStatus,
  UserProfile,
  VetRegistration,
} from '../types/zoovioPet';

const CLOUD_CACHE_KEY_PREFIX = 'zoovio_cloud_cache_v1_';
const SYNC_OUTBOX_KEY_PREFIX = 'zoovio_sync_outbox_v1_';
export const syncJournalPrefix = (uid: string) => `zoovio_sync_journal_v2_${encodeURIComponent(uid)}:`;

export interface CloudSnapshotCache {
  uid: string;
  cachedAtIso: string;
  userProfile: UserProfile | null;
  vetRegistration: VetRegistration | null;
  pets: Pet[];
  dataByPet: Record<string, { docs: PetDocument[]; records: MedicalRecord[] }>;
  passports: Record<string, PetPassport>;
  qrTokens: QrAccessToken[];
  auditLogs: PassportAuditLog[];
  clinics: Clinic[];
  directoryClinics: Clinic[];
  activeServices: ClinicService[];
  vetOwnedServices: ClinicService[];
  ownerAppointments: Appointment[];
  vetAppointments: Appointment[];
  medPlans: MedicationPlan[];
  doseLogsByPlan: Record<string, MedicationDoseLog[]>;
  ownerThreads: ChatThread[];
  vetThreads: ChatThread[];
  messagesByThread: Record<string, ChatMessage[]>;
  attachmentsByThread: Record<string, ChatAttachment[]>;
}

export type SyncOperation =
  | {
      opId: string;
      createdAtIso: string;
      kind: 'upsert_pet';
      petId: string;
      isUpdate: boolean;
      payload: {
        name: string;
        species: PetSpecies;
        breed: string;
        birthDate: string;
        weightKg: number;
        sex: 'Hembra' | 'Macho';
        microchip: string;
        neutered: boolean;
        photoUrl: string;
        emergencyContact: string;
        notes: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'update_pet_fields';
      petId: string;
      payload: Partial<{
        name: string;
        species: PetSpecies;
        breed: string;
        birthDate: string;
        weightKg: number;
        sex: 'Hembra' | 'Macho';
        microchip: string;
        neutered: boolean;
        photoUrl: string;
        emergencyContact: string;
        notes: string;
      }>;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'upsert_passport';
      petId: string;
      passport: PetPassport;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'upsert_record';
      petId: string;
      recordId: string;
      isUpdate: boolean;
      payload: {
        category: RecordCategory;
        title: string;
        date: string;
        clinicOrVet: string;
        severityOrDose: string;
        nextDueDate: string;
        status: RecordStatus;
        notes: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'delete_record';
      petId: string;
      recordId: string;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'upsert_document';
      petId: string;
      documentId: string;
      isUpdate: boolean;
      payload: {
        title: string;
        docType: DocumentType;
        availability: DocumentAvailability;
        date: string;
        clinicSource: string;
        fileName: string;
        mimeType: string;
        fileDataUrl: string;
        notes: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'delete_document';
      petId: string;
      documentId: string;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'create_appointment';
      appointmentId: string;
      payload: Omit<Appointment, 'id' | 'createdAt' | 'updatedAt'>;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'update_appointment';
      appointmentId: string;
      patch: {
        status: AppointmentStatus;
        requestedDate?: string;
        requestedTime?: string;
        clinicNotes?: string;
        ownerNotes?: string;
        packetId?: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'create_med_plan';
      planId: string;
      payload: Omit<MedicationPlan, 'id' | 'createdAt' | 'updatedAt'>;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'update_med_plan_status';
      planId: string;
      status: MedicationPlanStatus;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'upsert_dose_log';
      planId: string;
      doseLogId: string;
      payload: {
        petId: string;
        doseDate: string;
        slotIndex: number;
        scheduledTime: string;
        taken: boolean;
        administeredAtIso: string;
        notes: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'create_chat_thread';
      threadId: string;
      thread: Omit<ChatThread, 'id' | 'lastMessageAt' | 'createdAt' | 'updatedAt'>;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'send_chat_message';
      threadId: string;
      messageId: string;
      message: {
        ownerId: string;
        clinicOwnerId: string;
        senderId: string;
        senderName: string;
        senderRole: ChatRole;
        messageType: ChatMessageType;
        healthStatus: ChatHealthStatus;
        text: string;
        attachmentPacketId: string;
        attachmentTitle: string;
      };
      attachment?: {
        attachmentId: string;
        attachmentType?: ChatAttachmentType;
        durationSeconds?: number;
        transcription?: string;
        fileName: string;
        mimeType: string;
        fileDataUrl: string;
      };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'create_qr_token';
      tokenId: string;
      payload:
        | {
            tokenId: string;
            petId: string;
            passportCode: string;
            accessLevel: 'publico_limitado';
            recipientLabel: string;
            expiresAtIso: string;
            publicVisibility: QrPublicVisibility;
            petName: string;
            petSpecies: string;
            petPhotoUrl: string;
            physicalTraits: string;
            habitualClinic: string;
            emergencyContactLine: string;
            allergiesSummary: string[];
            createdByName: string;
          }
        | {
            tokenId: string;
            petId: string;
            passportCode: string;
            accessLevel: 'cuidador' | 'veterinario';
            recipientLabel: string;
            expiresAtIso: string;
            publicVisibility?: QrPublicVisibility;
            petName: string;
            petSpecies: string;
            petBreed: string;
            petSex: string;
            petBirthDate: string;
            petWeightLabel: string;
            petPhotoUrl: string;
            physicalTraits: string;
            microchip: string;
            habitualClinic: string;
            emergencyContactLine: string;
            allergiesSummary: string[];
            chronicSummary: string[];
            medicationsSummary: string[];
            vaccinesSummary: string[];
            recentClinicalSummary: string[];
            createdByName: string;
          };
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'revoke_qr_token';
      tokenId: string;
    }
  | {
      opId: string;
      createdAtIso: string;
      kind: 'append_audit_log';
      logId: string;
      payload: {
        petId: string;
        actorName: string;
        action: AuditActionType;
        targetLabel: string;
        details: string;
      };
    };

export type PendingSyncChatMessage = ChatMessage & {
  createdAtIso: string;
  pendingSync: true;
};

interface SerializedTimestampMarker {
  __zoovioTsMs: number;
}

function isTimestampLike(val: unknown): val is { toMillis: () => number } | { seconds: number; nanoseconds?: number } {
  if (!val || typeof val !== 'object') return false;
  const obj = val as Record<string, unknown>;
  if (typeof obj.toMillis === 'function') return true;
  if (typeof obj.seconds === 'number' && Number.isFinite(obj.seconds)) return true;
  return false;
}

export function makeOfflineTimestampStub(ms: number): Timestamp {
  const { ms: safeMs, seconds, nanoseconds } = timestampParts(ms);
  return {
    seconds,
    nanoseconds,
    toDate: () => new Date(safeMs),
    toMillis: () => safeMs,
    isEqual: (other: { toMillis?: () => number }) => other?.toMillis?.() === safeMs,
    valueOf: () => `Timestamp(seconds=${seconds}, nanoseconds=${nanoseconds})`,
  } as unknown as Timestamp;
}

function serializeWithTimestamps(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (isTimestampLike(value)) {
    const ms =
      typeof (value as { toMillis?: () => number }).toMillis === 'function'
        ? (value as { toMillis: () => number }).toMillis()
        : (value as { seconds: number }).seconds * 1000 + ((value as { nanoseconds?: number }).nanoseconds || 0) / 1_000_000;
    return { __zoovioTsMs: ms } satisfies SerializedTimestampMarker;
  }
  if (Array.isArray(value)) {
    return value.map(serializeWithTimestamps);
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === undefined || !isSafeCacheKey(k)) continue;
      out[k] = serializeWithTimestamps(v);
    }
    return out;
  }
  return value;
}

function reviveTimestamps(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Array.isArray(value)) {
    return value.map(reviveTimestamps);
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if (typeof obj.__zoovioTsMs === 'number' && Object.keys(obj).length === 1) {
      return makeOfflineTimestampStub(obj.__zoovioTsMs);
    }
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) {
      if (isSafeCacheKey(k)) out[k] = reviveTimestamps(v);
    }
    return out;
  }
  return value;
}

export function isNetworkOfflineError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const code =
    typeof error === 'object' && error !== null
      ? String((error as { code?: unknown }).code || '').toLowerCase()
      : '';
  const msg =
    error instanceof Error
      ? error.message.toLowerCase()
      : String(error || '').toLowerCase();
  return (
    code === 'unavailable' ||
    code === 'aborted' ||
    code === 'deadline-exceeded' ||
    code === 'auth/network-request-failed' ||
    msg.includes('client is offline') ||
    msg.includes('unavailable') ||
    msg.includes('network') ||
    msg.includes('timeout') ||
    msg.includes('failed to fetch') ||
    msg.includes('offline')
  );
}

export async function runFirestoreWriteWithOfflineFallback<T>(
  operation: () => Promise<T>,
  timeoutMs = 6500
): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw Object.assign(new Error('Client is offline'), { code: 'unavailable' });
  }
  let timerId: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      operation(),
      new Promise<T>((_, reject) => {
        timerId = setTimeout(() => {
          reject(
            Object.assign(new Error('Client is offline (network timeout)'), {
              code: 'unavailable',
            })
          );
        }, timeoutMs);
      }),
    ]);
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}

export function createOfflineOperationId(prefix = 'op'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// Discard only the re-fetchable read cache at explicit sign-out; pending writes are separate.
export function clearCloudSnapshot(uid: string): void {
  if (typeof window === 'undefined' || !uid) return;
  try { window.localStorage.removeItem(`${CLOUD_CACHE_KEY_PREFIX}${uid}`); } catch { /* Best effort. */ }
}

export function loadCloudSnapshot(uid: string): CloudSnapshotCache | null {
  if (typeof window === 'undefined' || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${CLOUD_CACHE_KEY_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    const revived = reviveTimestamps(parsed) as Partial<CloudSnapshotCache>;
    if (!revived || revived.uid !== uid || !Array.isArray(revived.pets)) return null;
    return {
      uid,
      cachedAtIso: typeof revived.cachedAtIso === 'string' && Number.isFinite(Date.parse(revived.cachedAtIso)) ? revived.cachedAtIso : new Date().toISOString(),
      userProfile: revived.userProfile ?? null,
      vetRegistration: revived.vetRegistration ?? null,
      pets: revived.pets,
      dataByPet: objectOrEmpty(revived.dataByPet),
      passports: objectOrEmpty(revived.passports),
      qrTokens: arrayOrEmpty(revived.qrTokens),
      auditLogs: arrayOrEmpty(revived.auditLogs),
      clinics: arrayOrEmpty(revived.clinics),
      directoryClinics: arrayOrEmpty(revived.directoryClinics),
      activeServices: arrayOrEmpty(revived.activeServices),
      vetOwnedServices: arrayOrEmpty(revived.vetOwnedServices),
      ownerAppointments: arrayOrEmpty(revived.ownerAppointments),
      vetAppointments: arrayOrEmpty(revived.vetAppointments),
      medPlans: arrayOrEmpty(revived.medPlans),
      doseLogsByPlan: objectOrEmpty(revived.doseLogsByPlan),
      ownerThreads: arrayOrEmpty(revived.ownerThreads),
      vetThreads: arrayOrEmpty(revived.vetThreads),
      messagesByThread: objectOrEmpty(revived.messagesByThread),
      attachmentsByThread: objectOrEmpty(revived.attachmentsByThread),
    };
  } catch {
    return null;
  }
}

function compactSnapshotForQuota(snapshot: CloudSnapshotCache): CloudSnapshotCache {
  const compactDataByPet: CloudSnapshotCache['dataByPet'] = {};
  for (const [petId, bucket] of Object.entries(snapshot.dataByPet || {})) {
    compactDataByPet[petId] = {
      records: bucket.records || [],
      docs: (bucket.docs || []).map((d) =>
        d.fileDataUrl && d.fileDataUrl.length > 32_000
          ? { ...d, fileDataUrl: '' }
          : d
      ),
    };
  }
  const compactPets = (snapshot.pets || []).map((p) =>
    p.photoUrl && p.photoUrl.length > 32_000 ? { ...p, photoUrl: '' } : p
  );
  return {
    ...snapshot,
    pets: compactPets,
    dataByPet: compactDataByPet,
    attachmentsByThread: {},
  };
}

export function saveCloudSnapshot(snapshot: CloudSnapshotCache): void {
  if (typeof window === 'undefined' || !snapshot.uid) return;
  const key = `${CLOUD_CACHE_KEY_PREFIX}${snapshot.uid}`;
  try {
    const serialized = JSON.stringify(serializeWithTimestamps(snapshot));
    window.localStorage.setItem(key, serialized);
  } catch {
    // Fallback if large inline attachments exceed localStorage quota: strip heavy base64 payloads from cache only
    try {
      const compactSnapshot = compactSnapshotForQuota(snapshot);
      window.localStorage.setItem(key, JSON.stringify(serializeWithTimestamps(compactSnapshot)));
    } catch {
      // Never block app execution on localStorage quota exhaustion
    }
  }
}

function loadLegacyOutbox(uid: string): SyncOperation[] {
  if (typeof window === 'undefined' || !uid) return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(`${SYNC_OUTBOX_KEY_PREFIX}${uid}`) || '[]');
    return Array.isArray(parsed) ? parsed.filter(isSyncOperation) : [];
  } catch { return []; }
}

function isSyncOperation(item: unknown): item is SyncOperation {
  return isJournalEnvelope(item);
}
export function readSyncOutbox(uid: string): { operations: SyncOperation[]; unreadable: boolean } {
  const ops = new Map<string, SyncOperation>();
  let unreadable = false;
  if (typeof window === 'undefined' || !uid) return { operations: [], unreadable };
  try {
    const storage = window.localStorage;
    const raw = storage.getItem(`${SYNC_OUTBOX_KEY_PREFIX}${uid}`);
    if (raw) {
      try {
        const legacy = JSON.parse(raw);
        if (!Array.isArray(legacy)) unreadable = true;
        else for (const item of legacy) {
          if (isSyncOperation(item)) ops.set(item.opId,item);
          else unreadable = true;
        }
      } catch { unreadable = true; }
    }
    const prefix = syncJournalPrefix(uid);
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(prefix)) continue;
      try {
        const op = JSON.parse(storage.getItem(key) || 'null');
        if (isSyncOperation(op) && key === prefix + encodeURIComponent(op.opId)) ops.set(op.opId, op);
        else unreadable = true;
      } catch { unreadable = true; }
    }
  } catch { unreadable = true; }
  return { operations: [...ops.values()].sort((a,b)=>Date.parse(a.createdAtIso)-Date.parse(b.createdAtIso)), unreadable };
}
export function loadSyncOutbox(uid: string): SyncOperation[] { return readSyncOutbox(uid).operations; }

// Each new operation has its own storage key: independent tabs never replace each other's queue.
export function persistJournalOperation(uid: string, op: SyncOperation): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  const key = syncJournalPrefix(uid) + encodeURIComponent(op.opId);
  try {
    window.localStorage.setItem(key, JSON.stringify(op));
    return true;
  } catch {
    // Reclaim only re-fetchable cache; never evict pending writes or drafts.
    try {
      clearCloudSnapshot(uid);
      window.localStorage.setItem(key, JSON.stringify(op));
      return true;
    } catch { return false; }
  }
}

function acknowledgeJournalOperation(uid: string, op: SyncOperation): void {
  const storage = window.localStorage;
  const key = `${SYNC_OUTBOX_KEY_PREFIX}${uid}`;
  let legacy: unknown;
  try { legacy = JSON.parse(storage.getItem(key) || '[]'); } catch { /* Leave unreadable legacy content untouched for recovery. */ }
  if (Array.isArray(legacy) && legacy.some(item => isSyncOperation(item) && item.opId === op.opId)) {
    storage.setItem(key, JSON.stringify(legacy.filter(item => !isSyncOperation(item) || item.opId !== op.opId)));
  }
  storage.removeItem(syncJournalPrefix(uid) + encodeURIComponent(op.opId));
}

export async function withOutboxFlushLock<T>(uid: string, task: () => Promise<T>): Promise<T> {
  if (typeof navigator !== 'undefined' && navigator.locks) {
    return navigator.locks.request(`zoovio-outbox-flush:${uid}`, task);
  }
  return task();
}

export function saveSyncOutbox(uid: string, ops: SyncOperation[]): boolean {
  if (typeof window === 'undefined' || !uid) return false;
  const outboxKey = `${SYNC_OUTBOX_KEY_PREFIX}${uid}`;
  const serialized = JSON.stringify(ops);
  try {
    window.localStorage.setItem(outboxKey, serialized);
    return true;
  } catch {
    // Outbox is higher priority than the read-only snapshot cache: compact the read cache and retry
    try {
      const existingSnap = loadCloudSnapshot(uid);
      if (existingSnap) {
        const compacted = compactSnapshotForQuota(existingSnap);
        window.localStorage.setItem(
          `${CLOUD_CACHE_KEY_PREFIX}${uid}`,
          JSON.stringify(serializeWithTimestamps(compacted))
        );
      }
      window.localStorage.setItem(outboxKey, serialized);
      return true;
    } catch {
      return false;
    }
  }
}

export function enqueueSyncOperation(
  currentOutbox: SyncOperation[],
  nextOp: SyncOperation
): SyncOperation[] {
  if (currentOutbox.some((op) => op.opId === nextOp.opId)) return currentOutbox;
  // Coalesce pet mutations in-place when a pending offline create exists so parent creation ALWAYS precedes child mutations
  if (nextOp.kind === 'upsert_pet') {
    const existingIdx = currentOutbox.findIndex(
      (op) => op.kind === 'upsert_pet' && op.petId === nextOp.petId
    );
    if (existingIdx !== -1) {
      const prev = currentOutbox[existingIdx] as Extract<SyncOperation, { kind: 'upsert_pet' }>;
      const merged: Extract<SyncOperation, { kind: 'upsert_pet' }> = {
        ...nextOp,
        isUpdate: prev.isUpdate && nextOp.isUpdate,
        payload: { ...prev.payload, ...nextOp.payload },
      };
      return currentOutbox.map((op, i) => (i === existingIdx ? merged : op));
    }
    return [...currentOutbox, nextOp];
  }

  if (nextOp.kind === 'update_pet_fields') {
    const existingUpsertIdx = currentOutbox.findIndex(
      (op) => op.kind === 'upsert_pet' && op.petId === nextOp.petId
    );
    if (existingUpsertIdx !== -1) {
      const prev = currentOutbox[existingUpsertIdx] as Extract<SyncOperation, { kind: 'upsert_pet' }>;
      const merged: Extract<SyncOperation, { kind: 'upsert_pet' }> = {
        ...prev,
        payload: { ...prev.payload, ...nextOp.payload },
      };
      return currentOutbox.map((op, i) => (i === existingUpsertIdx ? merged : op));
    }
    const existingPatchIdx = currentOutbox.findIndex(
      (op) => op.kind === 'update_pet_fields' && op.petId === nextOp.petId
    );
    if (existingPatchIdx !== -1) {
      const prev = currentOutbox[existingPatchIdx] as Extract<
        SyncOperation,
        { kind: 'update_pet_fields' }
      >;
      const merged: Extract<SyncOperation, { kind: 'update_pet_fields' }> = {
        ...nextOp,
        payload: { ...prev.payload, ...nextOp.payload },
      };
      return currentOutbox.map((op, i) => (i === existingPatchIdx ? merged : op));
    }
    return [...currentOutbox, nextOp];
  }

  // Coalesce entity-level mutations safely while preserving chat message ordering
  if (nextOp.kind === 'upsert_passport') {
    const filtered = currentOutbox.filter(
      (op) => !(op.kind === 'upsert_passport' && op.petId === nextOp.petId)
    );
    return [...filtered, nextOp];
  }

  if (nextOp.kind === 'upsert_record') {
    const existingCreate = currentOutbox.find(
      (op) =>
        op.kind === 'upsert_record' &&
        op.petId === nextOp.petId &&
        op.recordId === nextOp.recordId &&
        !op.isUpdate
    );
    const filtered = currentOutbox.filter(
      (op) =>
        !(
          op.kind === 'upsert_record' &&
          op.petId === nextOp.petId &&
          op.recordId === nextOp.recordId
        )
    );
    const mergedOp: SyncOperation = existingCreate
      ? { ...nextOp, isUpdate: false }
      : nextOp;
    return [...filtered, mergedOp];
  }

  if (nextOp.kind === 'delete_record') {
    const createdOffline = currentOutbox.some(
      (op) =>
        op.kind === 'upsert_record' &&
        op.petId === nextOp.petId &&
        op.recordId === nextOp.recordId &&
        !op.isUpdate
    );
    const filtered = currentOutbox.filter(
      (op) =>
        !(
          (op.kind === 'upsert_record' || op.kind === 'delete_record') &&
          op.petId === nextOp.petId &&
          op.recordId === nextOp.recordId
        )
    );
    return createdOffline ? filtered : [...filtered, nextOp];
  }

  if (nextOp.kind === 'upsert_document') {
    const existingCreate = currentOutbox.find(
      (op) =>
        op.kind === 'upsert_document' &&
        op.petId === nextOp.petId &&
        op.documentId === nextOp.documentId &&
        !op.isUpdate
    );
    const filtered = currentOutbox.filter(
      (op) =>
        !(
          op.kind === 'upsert_document' &&
          op.petId === nextOp.petId &&
          op.documentId === nextOp.documentId
        )
    );
    const mergedOp: SyncOperation = existingCreate
      ? { ...nextOp, isUpdate: false }
      : nextOp;
    return [...filtered, mergedOp];
  }

  if (nextOp.kind === 'delete_document') {
    const createdOffline = currentOutbox.some(
      (op) =>
        op.kind === 'upsert_document' &&
        op.petId === nextOp.petId &&
        op.documentId === nextOp.documentId &&
        !op.isUpdate
    );
    const filtered = currentOutbox.filter(
      (op) =>
        !(
          (op.kind === 'upsert_document' || op.kind === 'delete_document') &&
          op.petId === nextOp.petId &&
          op.documentId === nextOp.documentId
        )
    );
    return createdOffline ? filtered : [...filtered, nextOp];
  }

  if (nextOp.kind === 'upsert_dose_log') {
    const filtered = currentOutbox.filter(
      (op) =>
        !(
          op.kind === 'upsert_dose_log' &&
          op.planId === nextOp.planId &&
          op.doseLogId === nextOp.doseLogId
        )
    );
    return [...filtered, nextOp];
  }

  if (nextOp.kind === 'update_med_plan_status') {
    const filtered = currentOutbox.filter(
      (op) => !(op.kind === 'update_med_plan_status' && op.planId === nextOp.planId)
    );
    return [...filtered, nextOp];
  }

  if (nextOp.kind === 'create_chat_thread') {
    const alreadyExists = currentOutbox.some(
      (op) => op.kind === 'create_chat_thread' && op.threadId === nextOp.threadId
    );
    if (alreadyExists) return currentOutbox;
  }

  return [...currentOutbox, nextOp];
}

export function getPendingHistoryItemIds(outbox: SyncOperation[]): Set<string> {
  const ids = new Set<string>();
  for (const op of outbox) {
    if (op.kind === 'upsert_record') ids.add(op.recordId);
    else if (op.kind === 'upsert_document') ids.add(op.documentId);
  }
  return ids;
}

export function getPendingChatCountByThread(
  outbox: SyncOperation[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const op of outbox) {
    if (op.kind === 'send_chat_message') {
      counts[op.threadId] = (counts[op.threadId] || 0) + 1;
    }
  }
  return counts;
}

export function getPendingMessagesForThread(
  outbox: SyncOperation[],
  threadId: string
): {
  messages: PendingSyncChatMessage[];
  attachments: ChatAttachment[];
} {
  const messages: PendingSyncChatMessage[] = [];
  const attachments: ChatAttachment[] = [];

  for (const op of outbox) {
    if (op.kind !== 'send_chat_message' || op.threadId !== threadId) continue;
    messages.push({
      id: op.messageId,
      threadId: op.threadId,
      ownerId: op.message.ownerId,
      clinicOwnerId: op.message.clinicOwnerId,
      senderId: op.message.senderId,
      senderName: op.message.senderName,
      senderRole: op.message.senderRole,
      messageType: op.message.messageType,
      healthStatus: op.message.healthStatus,
      text: op.message.text,
      attachmentPacketId: op.message.attachmentPacketId,
      attachmentTitle: op.message.attachmentTitle,
      createdAtIso: op.createdAtIso,
      pendingSync: true,
    });

    if (op.attachment) {
      const attType: ChatAttachmentType =
        op.attachment.attachmentType ||
        (op.attachment.mimeType?.toLowerCase().startsWith('audio/') ||
        op.attachment.fileDataUrl?.startsWith('data:audio/')
          ? 'nota_voz'
          : 'archivo');
      attachments.push({
        id: op.attachment.attachmentId,
        threadId: op.threadId,
        messageId: op.messageId,
        ownerId: op.message.ownerId,
        clinicOwnerId: op.message.clinicOwnerId,
        senderId: op.message.senderId,
        attachmentType: attType,
        durationSeconds:
          typeof op.attachment.durationSeconds === 'number'
            ? op.attachment.durationSeconds
            : 0,
        transcription: (op.attachment.transcription || '').slice(0, 2000),
        fileName: op.attachment.fileName,
        mimeType: op.attachment.mimeType,
        fileDataUrl: op.attachment.fileDataUrl,
      });
    }
  }

  return { messages, attachments };
}

export function getPendingThreadsFromOutbox(outbox: SyncOperation[]): ChatThread[] {
  const threads: ChatThread[] = [];
  const lastMsgByThread = new Map<
    string,
    { text: string; role: ChatRole }
  >();

  for (const op of outbox) {
    if (op.kind === 'send_chat_message') {
      lastMsgByThread.set(op.threadId, {
        text: op.message.text.slice(0, 300),
        role: op.message.senderRole,
      });
    }
  }

  for (const op of outbox) {
    if (op.kind !== 'create_chat_thread') continue;
    const latest = lastMsgByThread.get(op.threadId);
    threads.push({
      id: op.threadId,
      ...op.thread,
      ...(latest
        ? { lastMessage: latest.text, lastSenderRole: latest.role }
        : {}),
    });
  }

  return threads;
}

export async function executeSyncOperationToFirestore(
  firestoreDb: Firestore,
  uid: string,
  op: SyncOperation
): Promise<void> {
  const now = serverTimestamp();

  switch (op.kind) {
    case 'upsert_pet': {
      const petRef = doc(firestoreDb, 'pets', op.petId);
      if (op.isUpdate) {
        await updateDoc(petRef, {
          ...op.payload,
          updatedAt: now,
        });
      } else {
        const snap = await getDoc(petRef);
        if (snap.exists()) {
          await updateDoc(petRef, {
            ...op.payload,
            updatedAt: now,
          });
        } else {
          await setDoc(petRef, {
            ...op.payload,
            ownerId: uid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      return;
    }

    case 'update_pet_fields': {
      await updateDoc(doc(firestoreDb, 'pets', op.petId), {
        ...op.payload,
        updatedAt: now,
      });
      return;
    }

    case 'upsert_passport': {
      const passportRef = doc(firestoreDb, 'petPassports', op.petId);
      const existingSnap = await getDoc(passportRef);
      const baseFields = {
        physicalTraits: op.passport.physicalTraits,
        allergies: op.passport.allergies.slice(0, 20),
        noKnownAllergies: Boolean(op.passport.noKnownAllergies),
        chronicConditions: op.passport.chronicConditions.slice(0, 20),
        permanentMedications: op.passport.permanentMedications.slice(0, 20),
        habitualClinicName: op.passport.habitualClinicName,
        habitualClinicPhone: op.passport.habitualClinicPhone,
        emergencyContactName: op.passport.emergencyContactName,
        emergencyContactRelation: op.passport.emergencyContactRelation,
        emergencyContactPhone: op.passport.emergencyContactPhone,
        authorizedContactNote: op.passport.authorizedContactNote,
        ownerDisplayName: op.passport.ownerDisplayName,
        lastModifiedByUid: uid,
        lastModifiedByName: op.passport.lastModifiedByName || 'Tutor Zoovio Pet',
        updatedAt: now,
      };
      if (existingSnap.exists()) {
        await updateDoc(passportRef, baseFields);
      } else {
        await setDoc(passportRef, {
          petId: op.petId,
          ownerId: uid,
          passportCode: op.passport.passportCode,
          ...baseFields,
          createdAt: now,
        });
      }
      return;
    }

    case 'upsert_record': {
      const recRef = doc(firestoreDb, 'pets', op.petId, 'records', op.recordId);
      if (op.isUpdate) {
        await updateDoc(recRef, {
          ...op.payload,
          updatedAt: now,
        });
      } else {
        const snap = await getDoc(recRef);
        if (snap.exists()) {
          await updateDoc(recRef, {
            ...op.payload,
            updatedAt: now,
          });
        } else {
          await setDoc(recRef, {
            ...op.payload,
            petId: op.petId,
            ownerId: uid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      return;
    }

    case 'delete_record': {
      try {
        await deleteDoc(doc(firestoreDb, 'pets', op.petId, 'records', op.recordId));
      } catch (err) {
        if ((err as { code?: string })?.code !== 'not-found') throw err;
      }
      return;
    }

    case 'upsert_document': {
      const docRef = doc(firestoreDb, 'pets', op.petId, 'documents', op.documentId);
      if (op.isUpdate) {
        await updateDoc(docRef, {
          ...op.payload,
          updatedAt: now,
        });
      } else {
        const snap = await getDoc(docRef);
        if (snap.exists()) {
          await updateDoc(docRef, {
            ...op.payload,
            updatedAt: now,
          });
        } else {
          await setDoc(docRef, {
            ...op.payload,
            petId: op.petId,
            ownerId: uid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }
      return;
    }

    case 'delete_document': {
      try {
        await deleteDoc(doc(firestoreDb, 'pets', op.petId, 'documents', op.documentId));
      } catch (err) {
        if ((err as { code?: string })?.code !== 'not-found') throw err;
      }
      return;
    }

    case 'create_appointment': {
      const apptRef = doc(firestoreDb, 'appointments', op.appointmentId);
      const snap = await getDoc(apptRef);
      if (!snap.exists()) {
        await setDoc(apptRef, {
          ...op.payload,
          ownerId: uid,
          status: 'solicitada',
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    case 'update_appointment': {
      await updateDoc(doc(firestoreDb, 'appointments', op.appointmentId), {
        ...op.patch,
        updatedAt: now,
      });
      return;
    }

    case 'create_med_plan': {
      const planRef = doc(firestoreDb, 'medicationPlans', op.planId);
      const snap = await getDoc(planRef);
      if (!snap.exists()) {
        await setDoc(planRef, {
          ...op.payload,
          ownerId: uid,
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    case 'update_med_plan_status': {
      await updateDoc(doc(firestoreDb, 'medicationPlans', op.planId), {
        status: op.status,
        updatedAt: now,
      });
      return;
    }

    case 'upsert_dose_log': {
      const logRef = doc(
        firestoreDb,
        'medicationPlans',
        op.planId,
        'doseLogs',
        op.doseLogId
      );
      const existingSnap = await getDoc(logRef);
      if (existingSnap.exists()) {
        await updateDoc(logRef, {
          taken: op.payload.taken,
          administeredAtIso: op.payload.administeredAtIso,
          notes: op.payload.notes,
          updatedAt: now,
        });
      } else {
        await setDoc(logRef, {
          planId: op.planId,
          ownerId: uid,
          ...op.payload,
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    case 'create_chat_thread': {
      const threadRef = doc(firestoreDb, 'chatThreads', op.threadId);
      const existingSnap = await getDoc(threadRef);
      if (!existingSnap.exists()) {
        await setDoc(threadRef, {
          ...op.thread,
          lastMessageAt: now,
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    case 'send_chat_message': {
      const msgRef = doc(firestoreDb, 'chatThreads', op.threadId, 'messages', op.messageId);
      const threadRef = doc(firestoreDb, 'chatThreads', op.threadId);
      const attRef = op.attachment ? doc(firestoreDb, 'chatThreads', op.threadId, 'attachments', op.attachment.attachmentId) : null;
      try {
        await runTransaction(firestoreDb, async (batch) => {
          const threadSnap = await batch.get(threadRef);
          const currentThreadData = threadSnap.data() || {};
          const isVetSender = op.message.senderRole === 'vet';
          const currentRecipientUnread = Number(isVetSender ? currentThreadData.unreadOwnerCount || 0 : currentThreadData.unreadVetCount || 0);
          const nextRecipientUnread = Math.max(1, Math.min(999, currentRecipientUnread + 1));
          batch.set(msgRef, { threadId: op.threadId, ...op.message, senderId: uid, createdAt: now });
          if (op.attachment && attRef) {
            const attachment = op.attachment;
            const attType: ChatAttachmentType = attachment.attachmentType ||
              (attachment.mimeType?.toLowerCase().startsWith('audio/') || attachment.fileDataUrl?.startsWith('data:audio/') ? 'nota_voz' : 'archivo');
            const durationSeconds = typeof attachment.durationSeconds === 'number' && Number.isFinite(attachment.durationSeconds)
              ? Math.max(0, Math.min(300, Math.round(attachment.durationSeconds))) : 0;
            batch.set(attRef, {
              threadId: op.threadId, messageId: op.messageId, ownerId: op.message.ownerId,
              clinicOwnerId: op.message.clinicOwnerId, senderId: uid, attachmentType: attType, durationSeconds,
              transcription: (attachment.transcription || '').trim().slice(0, 2000),
              fileName: attachment.fileName, mimeType: attachment.mimeType, fileDataUrl: attachment.fileDataUrl, createdAt: now,
            });
          }
          batch.update(threadRef, {
            lastMessage: op.message.text.slice(0, 300), lastSenderRole: op.message.senderRole,
            lastMessageAt: now, updatedAt: now,
            ...(isVetSender
              ? { unreadOwnerCount: nextRecipientUnread, unreadVetCount: 0, archivedByOwner: false }
              : { unreadVetCount: nextRecipientUnread, unreadOwnerCount: 0, archivedByVet: false }),
          });
        });
      } catch (error) {
        // Immutable messages cause an atomic transaction replay to fail if a prior attempt committed.
        // Verify the exact existing message and attachment with server reads before acknowledging.
        const code = (error as { code?: string })?.code;
        if (code !== 'permission-denied' && code !== 'already-exists') throw error;
        try {
          const original = await getDocFromServer(msgRef);
          if (!original.exists() || original.data().senderId !== uid ||
              original.data().text !== op.message.text || original.data().messageType !== op.message.messageType) throw error;
          if (attRef && op.attachment) {
            const attachment = await getDocFromServer(attRef);
            if (!attachment.exists() || attachment.data().messageId !== op.messageId ||
                attachment.data().senderId !== uid || attachment.data().fileDataUrl !== op.attachment.fileDataUrl) throw error;
          }
        } catch { throw error; }
      }
      return;
    }

    case 'create_qr_token': {
      const expiresDate = new Date(op.payload.expiresAtIso);
      if (Number.isNaN(expiresDate.getTime()) || expiresDate.getTime() <= Date.now() + 30_000) {
        return;
      }
      const qrRef = doc(firestoreDb, 'qrAccessTokens', op.tokenId);
      const existingQr = await getDoc(qrRef);
      if (!existingQr.exists()) {
        await setDoc(qrRef, {
          ...op.payload,
          ownerId: uid,
          revoked: false,
          expiresAt: Timestamp.fromDate(expiresDate),
          createdAt: now,
          updatedAt: now,
        });
      }
      return;
    }

    case 'revoke_qr_token': {
      await updateDoc(doc(firestoreDb, 'qrAccessTokens', op.tokenId), {
        revoked: true,
        updatedAt: now,
      });
      return;
    }

    case 'append_audit_log': {
      const logRef = doc(firestoreDb, 'auditLogs', op.logId);
      const existingLog = await getDoc(logRef);
      if (!existingLog.exists()) {
        await setDoc(logRef, {
          ownerId: uid,
          petId: op.payload.petId,
          actorUid: uid,
          actorName: op.payload.actorName,
          action: op.payload.action,
          targetLabel: op.payload.targetLabel,
          details: op.payload.details,
          createdAt: now,
        });
      }
    }
  }
}

export interface FlushOutboxResult {
  syncedCount: number;
  remainingOps: SyncOperation[];
  stoppedOffline: boolean;
  failedError?: string;
}

export async function flushOfflineOutbox(params: {
  uid: string;
  outbox: SyncOperation[];
  executeOp: (op: SyncOperation) => Promise<void>;
  onOpSynced?: (op: SyncOperation, remaining: SyncOperation[]) => void;
  getLatestQueue?: () => SyncOperation[];
  isSessionActive?: () => boolean;
  journal?: boolean;
}): Promise<FlushOutboxResult> {
  let remaining = [...params.outbox];
  let syncedCount = 0;

  for (const op of params.outbox) {
    try {
      if (params.isSessionActive && !params.isSessionActive()) break;
      if (!isSyncOperation(op)) return { syncedCount, remainingOps: remaining, stoppedOffline:false, failedError:'Cambio local no reconocido; conservado para revisión.' };
      await params.executeOp(op);
      remaining = (params.getLatestQueue?.() ?? remaining).filter((item) => item.opId !== op.opId);
      if (params.journal) {
        acknowledgeJournalOperation(params.uid, op);
        remaining = loadSyncOutbox(params.uid);
      } else saveSyncOutbox(params.uid, remaining);
      syncedCount += 1;
      if (!params.isSessionActive || params.isSessionActive()) params.onOpSynced?.(op, remaining);
    } catch (err) {
      remaining = params.getLatestQueue?.() ?? remaining;
      if (isNetworkOfflineError(err)) {
        return {
          syncedCount,
          remainingOps: remaining,
          stoppedOffline: true,
        };
      }
      return {
        syncedCount,
        remainingOps: remaining,
        stoppedOffline: false,
        failedError: err instanceof Error ? err.message : 'Error al sincronizar cambios pendientes.',
      };
    }
  }

  return {
    syncedCount,
    remainingOps: remaining,
    stoppedOffline: false,
  };
}
