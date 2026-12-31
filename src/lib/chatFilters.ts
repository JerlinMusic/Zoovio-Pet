import { normalizeSearchText } from './predictiveSearch';
import type {
  Appointment,
  ChatAttachment,
  ChatMessage,
  ChatThread,
  Clinic,
  ChatRole,
} from '../types/zoovioPet';

export type ChatQuickFilter = 'todos' | 'medicos' | 'avisos_citas' | 'pendientes_lectura';
export type ChatArchiveScope = 'activos' | 'archivados';

export interface ThreadReadStateEntry {
  readAtMs: number;
  lastMessageSignature: string;
}

export type ThreadReadStateMap = Record<string, ThreadReadStateEntry>;

const CHAT_READ_STORAGE_PREFIX = 'zoovio_chat_read_v1_';

export function resolveEffectiveChatRole(
  thread: Pick<ChatThread, 'threadContext' | 'ownerId' | 'clinicOwnerId'>,
  viewerRole: ChatRole,
  currentUserUid?: string
): ChatRole {
  if (thread.threadContext === 'adoption' && currentUserUid) {
    if (viewerRole === 'owner' && thread.clinicOwnerId === currentUserUid && thread.ownerId !== currentUserUid) {
      return 'vet';
    }
    if (viewerRole === 'vet' && thread.ownerId === currentUserUid && thread.clinicOwnerId !== currentUserUid) {
      return 'owner';
    }
  }
  return viewerRole;
}

export function isThreadArchivedForRole(
  thread: Pick<ChatThread, 'archivedByOwner' | 'archivedByVet' | 'threadContext' | 'ownerId' | 'clinicOwnerId'>,
  viewerRole: ChatRole,
  currentUserUid?: string
): boolean {
  const effectiveRole = resolveEffectiveChatRole(thread, viewerRole, currentUserUid);
  return effectiveRole === 'vet' ? Boolean(thread.archivedByVet) : Boolean(thread.archivedByOwner);
}

type MessageHead = Pick<ChatThread, 'lastMessage' | 'lastSenderRole' | 'lastMessageAt'>;

function getTimestampMillis(timestamp: ChatThread['lastMessageAt'] | ChatMessage['createdAt']): number {
  if (!timestamp) return 0;
  if (typeof timestamp.toMillis === 'function') {
    const ms = timestamp.toMillis();
    return Number.isFinite(ms) ? ms : 0;
  }
  const { seconds, nanoseconds } = timestamp as { seconds?: number; nanoseconds?: number };
  if (typeof seconds !== 'number' || !Number.isFinite(seconds)) return 0;
  return seconds * 1000 + (typeof nanoseconds === 'number' && Number.isFinite(nanoseconds) ? nanoseconds / 1_000_000 : 0);
}

function getMessageMillisSafe(msg: ChatMessage & { createdAtIso?: string }): number {
  const ms = getTimestampMillis(msg.createdAt);
  if (ms) return ms;
  const parsed = msg.createdAtIso ? Date.parse(msg.createdAtIso) : NaN;
  return Number.isFinite(parsed) ? parsed : 0;
}

function getThreadMessageHead(thread: MessageHead, messages?: ChatMessage[]) {
  const candidate = messages?.at(-1) ?? null;
  const threadMs = getTimestampMillis(thread.lastMessageAt);
  const messageMs = candidate ? getMessageMillisSafe(candidate) : 0;
  // Closed conversations retain cached messages while their thread metadata stays live.
  // Equal and unknown timestamps preserve the message-snapshot preference.
  const lastMsg = candidate && !(messageMs > 0 && threadMs > messageMs) ? candidate : null;
  const metadataSignature = `${threadMs}:${thread.lastSenderRole}:${(thread.lastMessage || '').slice(0, 60)}`;
  const signature = lastMsg
    ? `${lastMsg.id}:${lastMsg.senderRole}:${lastMsg.text.slice(0, 60)}`
    : metadataSignature;
  return { lastMsg, threadMs, messageMs, metadataSignature, signature };
}

export function buildThreadMessageSignature(thread: MessageHead, messages?: ChatMessage[]): string {
  return getThreadMessageHead(thread, messages).signature;
}

// A receipt for one observed update must not acknowledge a newer message,
// even if the tutor sends exactly the same text a second time.
export function sameChatThreadReceiptHead(a: MessageHead, b: MessageHead): boolean {
  return a.lastSenderRole === b.lastSenderRole && a.lastMessage === b.lastMessage
    && getTimestampMillis(a.lastMessageAt) === getTimestampMillis(b.lastMessageAt);
}

export function loadChatReadState(storageKeySuffix: string): ThreadReadStateMap {
  if (typeof window === 'undefined' || !window.localStorage) return {};
  try {
    const raw = window.localStorage.getItem(`${CHAT_READ_STORAGE_PREFIX}${storageKeySuffix}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object') return {};
    return parsed as ThreadReadStateMap;
  } catch {
    return {};
  }
}

export function saveChatReadState(storageKeySuffix: string, state: ThreadReadStateMap): void {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(`${CHAT_READ_STORAGE_PREFIX}${storageKeySuffix}`, JSON.stringify(state));
  } catch {
    // ignore storage quota errors on read markers
  }
}

function countTrailingUnreadMessages(
  msgs: ChatMessage[],
  viewerRole: ChatRole,
  entry?: ThreadReadStateEntry
): number {
  if (msgs.length === 0) return 0;
  const lastReadPrefix = entry?.lastMessageSignature
    ? entry.lastMessageSignature.split(':')[0]
    : '';
  let count = 0;
  for (let i = msgs.length - 1; i >= 0; i -= 1) {
    const m = msgs[i];
    if (m.senderRole === viewerRole) break;
    if (lastReadPrefix && m.id === lastReadPrefix) break;
    const ms = getMessageMillisSafe(m as ChatMessage & { createdAtIso?: string });
    if (entry?.readAtMs && ms > 0 && ms <= entry.readAtMs) break;
    count += 1;
  }
  return count;
}

export function getThreadUnreadCount(params: {
  thread: ChatThread;
  viewerRole: ChatRole;
  currentUserUid?: string;
  threadMessages?: ChatMessage[];
  readStateMap: ThreadReadStateMap;
}): number {
  const { thread, viewerRole, currentUserUid, threadMessages, readStateMap } = params;
  const effectiveRole = resolveEffectiveChatRole(thread, viewerRole, currentUserUid);
  const msgs = threadMessages || [];
  const { lastMsg, threadMs, messageMs, metadataSignature, signature } = getThreadMessageHead(thread, msgs);
  const latestSenderRole = lastMsg ? lastMsg.senderRole : thread.lastSenderRole;

  if (!latestSenderRole || latestSenderRole === effectiveRole) {
    return 0;
  }

  const entry = readStateMap[thread.id];
  // A locally read metadata head stays read when the same message later hydrates.
  const matchesReadMetadata = lastMsg && messageMs > 0 && messageMs === threadMs &&
    lastMsg.senderRole === thread.lastSenderRole && lastMsg.text.slice(0, 300) === thread.lastMessage &&
    entry?.lastMessageSignature === metadataSignature;
  if (entry?.lastMessageSignature === signature || matchesReadMetadata) {
    return 0;
  }

  const rawPersisted =
    effectiveRole === 'vet' ? thread.unreadVetCount : thread.unreadOwnerCount;
  const msgDerived = lastMsg ? countTrailingUnreadMessages(msgs, effectiveRole, entry) : 0;

  if (typeof rawPersisted === 'number') {
    if (rawPersisted <= 0) {
      // Handle transient race where message snapshot arrives slightly before thread doc update
      if (lastMsg && ((threadMs > 0 && messageMs > threadMs) || lastMsg.text.slice(0, 300) !== thread.lastMessage)) {
        return Math.max(1, msgDerived);
      }
      return 0;
    }
    return Math.max(rawPersisted, msgDerived);
  }

  return Math.max(1, msgDerived);
}

export function countTotalUnreadForThreads(params: {
  threads: ChatThread[];
  viewerRole: ChatRole;
  currentUserUid?: string;
  messagesByThread?: Record<string, ChatMessage[]>;
  readStateMap: ThreadReadStateMap;
  includeArchived?: boolean;
}): number {
  const {
    threads,
    viewerRole,
    currentUserUid,
    messagesByThread,
    readStateMap,
    includeArchived = false,
  } = params;
  let total = 0;
  for (const thread of threads) {
    if (!includeArchived && isThreadArchivedForRole(thread, viewerRole, currentUserUid)) continue;
    total += getThreadUnreadCount({
      thread,
      viewerRole,
      currentUserUid,
      threadMessages: messagesByThread?.[thread.id],
      readStateMap,
    });
  }
  return total;
}

export function isThreadPendingRead(params: {
  thread: ChatThread;
  viewerRole: ChatRole;
  currentUserUid?: string;
  threadMessages?: ChatMessage[];
  readStateMap: ThreadReadStateMap;
}): boolean {
  return getThreadUnreadCount(params) > 0;
}

export function isMedicalDoctorConversation(params: {
  thread: ChatThread;
  threadMessages?: ChatMessage[];
  clinics: Clinic[];
}): boolean {
  const { thread, threadMessages, clinics } = params;
  const msgs = threadMessages || [];
  if (thread.lastSenderRole === 'vet') return true;
  if (msgs.some((m) => m.senderRole === 'vet')) return true;

  const clinic = clinics.find((c) => c.id === thread.clinicId);
  if (!clinic) return false;
  const hasVetDoctor = Boolean(clinic.vetName && clinic.vetName.trim().length >= 2);
  const specialtyLower = (clinic.specialty || '').toLowerCase();
  const isOnlyGrooming =
    /peluquer|est[eé]tica|ba[ñn]o|grooming/.test(specialtyLower) &&
    !/medicin|cl[ií]nic|veterin|vacun|urgenc|cirug|dermatolog|cardiolog|general/.test(
      specialtyLower
    );
  return hasVetDoctor && !isOnlyGrooming && msgs.length === 0;
}

export function hasAppointmentNoticeInThread(params: {
  thread: ChatThread;
  threadMessages?: ChatMessage[];
  appointments: Appointment[];
}): boolean {
  const { thread, threadMessages, appointments } = params;
  const msgs = threadMessages || [];
  if (msgs.some((m) => m.messageType === 'aviso_cita')) return true;
  if (/aviso de cita|cita (confirmada|reprogramada|solicitada)|recordatorio.*cita/i.test(thread.lastMessage || '')) {
    return true;
  }
  return appointments.some(
    (a) =>
      a.petId === thread.petId &&
      a.clinicId === thread.clinicId &&
      a.status !== 'cancelada'
  );
}

export function filterMessagesByQuickFilter(
  messages: ChatMessage[],
  quickFilter: ChatQuickFilter,
  viewerRole: ChatRole
): ChatMessage[] {
  if (quickFilter === 'medicos') {
    return messages.filter((m) => m.senderRole === 'vet');
  }
  if (quickFilter === 'avisos_citas') {
    return messages.filter((m) => m.messageType === 'aviso_cita');
  }
  if (quickFilter === 'pendientes_lectura') {
    return messages.filter((m) => m.senderRole !== viewerRole);
  }
  return messages;
}

export function tokenizeChatSearchQuery(query: string): string[] {
  const normalized = normalizeSearchText(query);
  if (!normalized) return [];
  return Array.from(new Set(normalized.split(' ').filter(Boolean)));
}

export function buildMessageSearchHaystack(
  msg: ChatMessage,
  attachment?: ChatAttachment
): string {
  return normalizeSearchText(
    [
      msg.text,
      msg.senderName,
      msg.attachmentTitle,
      attachment?.fileName || '',
      attachment?.transcription || '',
    ].join(' ')
  );
}

export function messageMatchesSearchTokens(
  msg: ChatMessage,
  tokens: string[],
  attachment?: ChatAttachment
): boolean {
  if (tokens.length === 0) return true;
  const haystack = buildMessageSearchHaystack(msg, attachment);
  if (!haystack) return false;
  return tokens.every((token) => haystack.includes(token));
}

export function searchMessagesInThread(
  messages: ChatMessage[],
  attachmentsByMessageId: Map<string, ChatAttachment>,
  query: string
): { tokens: string[]; matchedMessageIds: string[] } {
  const tokens = tokenizeChatSearchQuery(query);
  if (tokens.length === 0) {
    return { tokens: [], matchedMessageIds: [] };
  }
  const matchedMessageIds: string[] = [];
  for (const msg of messages) {
    const att = attachmentsByMessageId.get(msg.id);
    if (messageMatchesSearchTokens(msg, tokens, att)) {
      matchedMessageIds.push(msg.id);
    }
  }
  return { tokens, matchedMessageIds };
}

export function threadMatchesKeywordQuery(params: {
  thread: ChatThread;
  threadMessages?: ChatMessage[];
  attachmentsByMessageId?: Map<string, ChatAttachment>;
  query: string;
}): boolean {
  const tokens = tokenizeChatSearchQuery(params.query);
  if (tokens.length === 0) return true;
  const metaHaystack = normalizeSearchText(
    `${params.thread.petName} ${params.thread.clinicName} ${params.thread.ownerName} ${params.thread.lastMessage}`
  );
  if (tokens.every((t) => metaHaystack.includes(t))) {
    return true;
  }
  const msgs = params.threadMessages || [];
  return msgs.some((m) =>
    messageMatchesSearchTokens(m, tokens, params.attachmentsByMessageId?.get(m.id))
  );
}
