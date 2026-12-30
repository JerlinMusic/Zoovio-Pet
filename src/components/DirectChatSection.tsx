import { DocumentPreviewAction } from './DocumentPreviewAction';
import React, { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import './direct-chat-composer.css';
import {
  Archive,
  ArchiveRestore,
  ArrowLeft,
  CalendarClock,
  Camera,
  CheckCheck,
  ChevronDown,
  ChevronUp,
  Clock,
  Download,
  Eye,
  FileText,
  HeartPulse,
  Loader2,
  MessageSquare,
  Mic,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Square,
  Stethoscope,
  WifiOff,
  X,
} from 'lucide-react';
import { isSafeAttachmentDataUrl, processUploadedFile, type ProcessedFileResult } from '../lib/files';
import { findHighlightRanges } from '../lib/predictiveSearch';
import {
  buildThreadMessageSignature,
  filterMessagesByQuickFilter,
  getThreadUnreadCount,
  hasAppointmentNoticeInThread,
  isMedicalDoctorConversation,
  isThreadArchivedForRole,
  loadChatReadState,
  saveChatReadState,
  searchMessagesInThread,
  threadMatchesKeywordQuery,
  type ChatArchiveScope,
  type ChatQuickFilter,
  type ThreadReadStateMap,
} from '../lib/chatFilters';
import {
  buildVoiceNoteFileName,
  blobToAudioDataUrl,
  formatAudioDuration,
  isAudioAttachment,
  isSafeAudioDataUrl,
  mapMicrophoneError,
  MAX_VOICE_NOTE_SECONDS,
  normalizeAudioMimeType,
  pickSupportedAudioMimeType,
  transcribeVoiceNoteAudio,
} from '../lib/voiceNote';
import {
  FIELD_LIMITS,
  type Appointment,
  type ChatAttachment,
  type ChatHealthStatus,
  type ChatMessage,
  type ChatMessageType,
  type ChatThread,
  type Clinic,
  type ChatRole,
  type SharedPacket,
} from '../types/zoovioPet';

type ComposerMode = 'texto' | 'seguimiento' | 'aviso_cita';

type ComposerDraft = {
  healthStatus: Exclude<ChatHealthStatus, ''>;
  selectedApptNoticeId: string;
  attachPacketId: string;
  pendingFile: ProcessedFileResult | null;
  fileError: string;
  messages: Partial<Record<ComposerMode, string>>;
};

export type DirectChatDrafts = Record<string, ComposerDraft>;

interface SharedChatComposer {
  drafts: DirectChatDrafts;
  setDrafts: React.Dispatch<React.SetStateAction<DirectChatDrafts>>;
  sendingRef: React.RefObject<boolean>;
}

interface DirectChatSectionProps {
  demo?: boolean;
  viewerRole: ChatRole;
  currentUserUid?: string;
  isCloudMode: boolean;
  isOnline?: boolean;
  isSyncingOutbox?: boolean;
  pendingCountByThread?: Record<string, number>;
  onTriggerSync?: () => void;
  threads: ChatThread[];
  selectedThreadId: string;
  onSelectThread: (threadId: string) => void;
  messages: ChatMessage[];
  attachments: ChatAttachment[];
  messagesByThread?: Record<string, ChatMessage[]>;
  readStateStorageKey?: string;
  getIdToken?: () => Promise<string | undefined>;
  onTranscribeAttachment?: (threadId: string, attachment: ChatAttachment) => Promise<string>;
  clinics: Clinic[];
  appointments: Appointment[];
  packets: SharedPacket[];
  activePetId: string;
  activePetName: string;
  onStartThreadWithClinic: (clinic: Clinic, petId: string, petName: string) => Promise<string>;
  onSendMessage: (params: {
    thread: ChatThread;
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
    attachmentPacketId?: string;
    attachmentTitle?: string;
    uploadedFile?: ProcessedFileResult;
  }) => Promise<void>;
  onToggleArchiveThread?: (thread: ChatThread, archived: boolean) => Promise<void> | void;
  onMarkThreadRead?: (thread: ChatThread) => Promise<void> | void;
  compactLayout?: boolean;
  openRequestNonce?: number;
  interactionActive?: boolean;
  floating?: boolean;
  sharedComposer?: SharedChatComposer;
}

const HEALTH_STATUS_OPTIONS: { value: Exclude<ChatHealthStatus, ''>; label: string }[] = [
  { value: 'estable', label: 'Estable / evolucionando bien' },
  { value: 'en_observacion', label: 'En observación en casa' },
  { value: 'requiere_atencion', label: 'Requiere valoración pronto' },
];

const MESSAGE_TYPE_LABELS: Record<ChatMessageType, string> = {
  texto: 'Mensaje directo',
  seguimiento: 'Seguimiento clínico',
  aviso_cita: 'Aviso de cita',
  confirmacion_salud: 'Confirmación de salud',
  archivo_adjunto: 'Archivo adjunto',
  nota_voz: 'Nota de voz',
};

const colombiaDay = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', dateStyle: 'short' });
const colombiaChatTime = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', hour: 'numeric', minute: '2-digit' });
const colombiaChatDate = new Intl.DateTimeFormat('es-CO', { timeZone: 'America/Bogota', day: 'numeric', month: 'short' });

function chatThreadMillis(thread: ChatThread) {
  const date = thread.lastMessageAt;
  return typeof date?.toMillis === 'function' ? date.toMillis() : (date?.seconds ?? 0) * 1000;
}

function formatMessageTime(msg: ChatMessage & { createdAtIso?: string }): string {
  if (msg.createdAt && typeof msg.createdAt.toDate === 'function') {
    return new Intl.DateTimeFormat('es-CO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(msg.createdAt.toDate());
  }
  if (msg.createdAtIso) {
    const parsed = new Date(msg.createdAtIso);
    if (!Number.isNaN(parsed.getTime())) {
      return new Intl.DateTimeFormat('es-CO', {
        day: '2-digit',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(parsed);
    }
  }
  return 'Ahora';
}

function formatStagedAttachmentSize(dataUrl: string): string {
  const marker = dataUrl.indexOf(',');
  if (marker < 0 || !dataUrl.slice(0, marker).endsWith(';base64')) return '';
  const length = dataUrl.length - marker - 1;
  if (length === 0 || length % 4 !== 0) return '';
  const padding = dataUrl.endsWith('==') ? 2 : dataUrl.endsWith('=') ? 1 : 0;
  const bytes = length * 3 / 4 - padding;
  const value = bytes < 1024 ? bytes : bytes < 1024 * 1024 ? bytes / 1024 : bytes / (1024 * 1024);
  const unit = bytes < 1024 ? 'B' : bytes < 1024 * 1024 ? 'KB' : 'MB';
  return new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 }).format(value) + ' ' + unit;
}

const QUICK_FILTER_LABELS: Record<ChatQuickFilter, string> = {
  todos: 'Todos',
  medicos: 'Conversaciones con médicos',
  avisos_citas: 'Avisos de citas',
  pendientes_lectura: 'Pendientes de lectura',
};

export function DirectChatSection({
  viewerRole,
  currentUserUid,
  demo = false,
  isCloudMode,
  isOnline = true,
  isSyncingOutbox = false,
  pendingCountByThread = {},
  onTriggerSync,
  threads,
  selectedThreadId,
  onSelectThread,
  messages,
  attachments,
  messagesByThread,
  readStateStorageKey,
  getIdToken,
  onTranscribeAttachment,
  clinics,
  appointments,
  packets,
  activePetId,
  activePetName,
  onStartThreadWithClinic,
  onSendMessage,
  onToggleArchiveThread,
  onMarkThreadRead,
  compactLayout = false,
  openRequestNonce = 0,
  interactionActive = true,
  floating = false,
  sharedComposer,
}: DirectChatSectionProps) {
  const effectiveReadKey = readStateStorageKey || viewerRole;
  const vetInbox = viewerRole === 'vet' && compactLayout;
  const clinicSplitCapable = vetInbox && !floating;
  const selectedArchived = vetInbox && threads.some(thread =>
    thread.id === selectedThreadId && isThreadArchivedForRole(thread, thread.threadType === 'adoption' && currentUserUid ? (thread.adoptionRecipientUid === currentUserUid ? 'vet' : 'owner') : viewerRole));
  const inboxLayout = compactLayout;
  const [showConversation, setShowConversation] = useState(Boolean(openRequestNonce));
  const [newConversationOpen, setNewConversationOpen] = useState(false);
  const inboxOptionsId = useId();
  const threadListId = useId();
  const listHeadingRef = useRef<HTMLHeadingElement>(null);
  const activeInboxRowRef = useRef<HTMLButtonElement>(null);
  const conversationHeadingRef = useRef<HTMLElement>(null);
  const moveInboxFocus = useRef(false);
  const inboxListRef = useRef<HTMLDivElement>(null);
  const inboxSidebarRef = useRef<HTMLElement>(null);
  const inboxConversationRef = useRef<HTMLDivElement>(null);
  const inboxListScroll = useRef(0);
  const inboxMotion = useRef<Animation | null>(null);
  const chatArrival = useRef<{ threadId: string; lastId: string } | null>(null);
  const [threadSearch, setThreadSearch] = useState('');
  const [compactSidebarOpen, setCompactSidebarOpen] = useState(false);
  const [compactChipsOpen, setCompactChipsOpen] = useState(false);
  const [messageSearch, setMessageSearch] = useState('');
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [onlySearchMatches, setOnlySearchMatches] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [archiveScope, setArchiveScope] = useState<ChatArchiveScope>(
    openRequestNonce && selectedArchived ? 'archivados' : 'activos'
  );
  const [archivingThreadId, setArchivingThreadId] = useState('');
  const [quickFilter, setQuickFilter] = useState<ChatQuickFilter>('todos');
  const [showAllInActiveThread, setShowAllInActiveThread] = useState(false);
  const [readStateMap, setReadStateMap] = useState<ThreadReadStateMap>(() =>
    demo ? {} : loadChatReadState(effectiveReadKey)
  );
  const [newClinicId, setNewClinicId] = useState(clinics[0]?.id || '');
  // Drafts are scoped to the account, role and conversation; never persist clinical content to disk.
  const emptyDraft: ComposerDraft = { healthStatus: 'estable',
    selectedApptNoticeId: '', attachPacketId: '', pendingFile: null, fileError: '', messages: {} };
  const selectedThreadForRole = threads.find((thread) => thread.id === selectedThreadId);
  const draftViewerRole = selectedThreadForRole?.threadType === 'adoption' && currentUserUid
    ? (selectedThreadForRole.adoptionRecipientUid === currentUserUid ? 'vet' : 'owner')
    : viewerRole;
  const draftKey = JSON.stringify([effectiveReadKey, draftViewerRole, selectedThreadId]);
  const [localDrafts, setLocalDrafts] = useState<DirectChatDrafts>({});
  const drafts = sharedComposer?.drafts ?? localDrafts;
  const setDrafts = sharedComposer?.setDrafts ?? setLocalDrafts;
  const draft = drafts[draftKey] ?? emptyDraft;
  const { healthStatus, selectedApptNoticeId, attachPacketId, pendingFile, fileError } = draft;
  const [composerTool, setComposerTool] = useState<Exclude<ComposerMode, 'texto'>>();
  const composerMode = composerTool ?? 'texto';
  const text = draft.messages[composerMode] ?? '';
  const toggleComposerTool = (tool: Exclude<ComposerMode, 'texto'>) =>
    setComposerTool(current => current === tool ? undefined : tool);

  // Tools are temporary UI, not part of the saved draft. Reopen in direct message.
  useLayoutEffect(() => {
    setComposerTool(undefined);
  }, [interactionActive, draftKey]);
  const updateDraft = <K extends keyof ComposerDraft>(field: K, value: React.SetStateAction<ComposerDraft[K]>) =>
    setDrafts(prev => {
      const current = prev[draftKey] ?? emptyDraft;
      const next = typeof value === 'function' ? (value as (previous: ComposerDraft[K]) => ComposerDraft[K])(current[field]) : value;
      return { ...prev, [draftKey]: { ...current, [field]: next } };
    });
  const setHealthStatus = (value: ComposerDraft['healthStatus']) => updateDraft('healthStatus', value);
  const setSelectedApptNoticeId = (value: string) => updateDraft('selectedApptNoticeId', value);
  const setAttachPacketId = (value: string) => updateDraft('attachPacketId', value);
  const setPendingFile = (value: React.SetStateAction<ProcessedFileResult | null>) => updateDraft('pendingFile', value);
  const setFileError = (value: string) => updateDraft('fileError', value);
  const setText = (value: string) => updateDraft('messages', current => ({ ...current, [composerMode]: value }));
  const [sendingDraftKey, setSendingDraftKey] = useState<string | null>(null);
  const sending = sendingDraftKey !== null;
  const sendingHere = sendingDraftKey === draftKey;
  const stagedAttachmentSize = pendingFile ? formatStagedAttachmentSize(pendingFile.fileDataUrl) : '';
  const localSendingRef = useRef(false);
  const sendingRef = sharedComposer?.sendingRef ?? localSendingRef;
  const interactionActiveRef = useRef(interactionActive);
  const mediaRequestVersion = useRef(0);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [processingAudio, setProcessingAudio] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [transcribingPending, setTranscribingPending] = useState(false);
  const [pendingTranscriptError, setPendingTranscriptError] = useState('');
  const [transcribingAttachmentIds, setTranscribingAttachmentIds] = useState<
    Record<string, boolean>
  >({});
  const [attachmentTranscriptErrors, setAttachmentTranscriptErrors] = useState<
    Record<string, string>
  >({});

  const floatingHeadingId = useId();
  const chatHeadingId = floating ? floatingHeadingId : compactLayout ? 'inlineDirectChatTitle' : 'directChatTitle';
  const filtersPanelId = useId();
  const quickRepliesId = useId();
  const messageSearchId = useId();
  const messageSearchToggleRef = useRef<HTMLButtonElement>(null);
  const messageSearchInputRef = useRef<HTMLInputElement>(null);
  const restoreSearchFocus = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const cameraDraftKeyRef = useRef<string | null>(null);
  const currentDraftKeyRef = useRef(draftKey);
  useEffect(() => { currentDraftKeyRef.current = draftKey; }, [draftKey]);
  const processingPhotoRef = useRef(false);
  const streamEndRef = useRef<HTMLDivElement | null>(null);
  const messageRefs = useRef<Map<string, HTMLDivElement>>(new Map());
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const recordStartedAtRef = useRef<number>(0);
  const discardRecordingRef = useRef<boolean>(false);
  const unmountedRef = useRef<boolean>(false);
  const pendingTranscriptPromiseRef = useRef<{ key: string; dataUrl: string; task: Promise<string | undefined> } | null>(null);
  const transcriptRequestsRef = useRef<Set<string>>(new Set());
  const [requestedTranscripts, setRequestedTranscripts] = useState<Record<string, string>>({});

  useEffect(() => {
    setReadStateMap(demo ? {} : loadChatReadState(effectiveReadKey));
  }, [demo, effectiveReadKey]);

  useEffect(() => {
    if (clinics.length > 0 && !newClinicId) {
      setNewClinicId(clinics[0].id);
    }
  }, [clinics, newClinicId]);

  const roleForThread = useCallback((thread: ChatThread): ChatRole => {
    if (thread.threadType === 'adoption' && currentUserUid) {
      if (thread.adoptionRecipientUid === currentUserUid) return 'vet';
      if (thread.ownerId === currentUserUid) return 'owner';
    }
    return viewerRole;
  }, [currentUserUid, viewerRole]);

  const activeThreads = useMemo(
    () => threads.filter((t) => !isThreadArchivedForRole(t, roleForThread(t))),
    [threads, roleForThread]
  );

  const archivedThreads = useMemo(
    () => threads.filter((t) => isThreadArchivedForRole(t, roleForThread(t))),
    [threads, roleForThread]
  );

  const scopedThreads = useMemo(
    () => inboxLayout
      ? [...(vetInbox ? (archiveScope === 'archivados' ? archivedThreads : activeThreads) : threads)]
          .sort((a, b) => chatThreadMillis(b) - chatThreadMillis(a))
      : archiveScope === 'archivados' ? archivedThreads : activeThreads,
    [inboxLayout, vetInbox, threads, archiveScope, archivedThreads, activeThreads]
  );

  const activeThread = useMemo(
    () => (!inboxLayout || showConversation) ? scopedThreads.find((t) => t.id === selectedThreadId) || null : null,
    [inboxLayout, showConversation, scopedThreads, selectedThreadId]
  );
  const activeViewerRole = activeThread ? roleForThread(activeThread) : viewerRole;

  useLayoutEffect(() => {
    if (!moveInboxFocus.current || !interactionActive) return;
    moveInboxFocus.current = false;
    const sidebar = inboxSidebarRef.current;
    const conversation = inboxConversationRef.current;
    const split = clinicSplitCapable && Boolean(activeThread) && Boolean(sidebar?.getClientRects().length);
    const target = activeThread ? conversation : sidebar;
    inboxMotion.current?.cancel();
    if (target?.animate && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const from = split ? 'translateX(0)' : activeThread ? 'translateX(14px)' : 'translateX(-14px)';
      inboxMotion.current = target.animate([
        { opacity: split ? .86 : .72, transform: from },
        { opacity: 1, transform: 'translateX(0)' },
      ], { duration: 170, easing: 'cubic-bezier(.2,.75,.25,1)' });
    }
    if (activeThread) conversationHeadingRef.current?.focus({ preventScroll: true });
    else {
      if (inboxListRef.current) inboxListRef.current.scrollTop = inboxListScroll.current;
      if (activeInboxRowRef.current) activeInboxRowRef.current.focus({ preventScroll: true });
      else listHeadingRef.current?.focus({ preventScroll: true });
    }
  }, [activeThread?.id, showConversation, interactionActive, clinicSplitCapable, selectedThreadId]);

  useEffect(() => () => inboxMotion.current?.cancel(), []);

  useEffect(() => {
    setShowAllInActiveThread(false);
    setActiveMatchIndex(0);
  }, [activeThread?.id, quickFilter]);

  useEffect(() => {
    if (!openRequestNonce) return;
    setShowConversation(true);
    setArchiveScope(selectedArchived ? 'archivados' : 'activos');
    setQuickFilter('todos');
    setThreadSearch('');
    setMessageSearchOpen(false);
    setMessageSearch('');
    setOnlySearchMatches(false);
  }, [openRequestNonce, selectedArchived]);

  useEffect(() => {
    setMessageSearchOpen(false);
    setMessageSearch('');
    setOnlySearchMatches(false);
  }, [activeThread?.id]);

  useLayoutEffect(() => {
    if (!interactionActive) return;
    if (messageSearchOpen) messageSearchInputRef.current?.focus({ preventScroll: true });
    else if (restoreSearchFocus.current) {
      restoreSearchFocus.current = false;
      messageSearchToggleRef.current?.focus({ preventScroll: true });
    }
  }, [messageSearchOpen, interactionActive]);

  const closeMessageSearch = () => {
    setMessageSearchOpen(false);
    setMessageSearch('');
    setOnlySearchMatches(false);
    restoreSearchFocus.current = true;
  };

  const getMessagesForThread = useCallback(
    (thr: ChatThread): ChatMessage[] => {
      if (messagesByThread && messagesByThread[thr.id]) {
        return messagesByThread[thr.id];
      }
      return thr.id === selectedThreadId ? messages : [];
    },
    [messagesByThread, selectedThreadId, messages]
  );

  const markThreadAsRead = useCallback(
    (thr: ChatThread) => {
      const thrMsgs = getMessagesForThread(thr);
      const sig = buildThreadMessageSignature(thr, thrMsgs);
      setReadStateMap((prev) => {
        if (prev[thr.id]?.lastMessageSignature === sig) return prev;
        const next: ThreadReadStateMap = {
          ...prev,
          [thr.id]: {
            readAtMs: Date.now(),
            lastMessageSignature: sig,
          },
        };
        if (!demo) saveChatReadState(effectiveReadKey, next);
        return next;
      });
      void onMarkThreadRead?.(thr);
    },
    [getMessagesForThread, effectiveReadKey, onMarkThreadRead, demo]
  );

  const unreadByThread = useMemo(() => {
    const map = new Map<string, number>();
    for (const thr of threads) {
      const thrMsgs = getMessagesForThread(thr);
      map.set(
        thr.id,
        getThreadUnreadCount({
          thread: thr,
          viewerRole: roleForThread(thr),
          threadMessages: thrMsgs,
          readStateMap,
        })
      );
    }
    return map;
  }, [threads, getMessagesForThread, roleForThread, readStateMap]);

  const totalActiveUnread = useMemo(
    () => threads.reduce((total, thread) => {
      const role = roleForThread(thread);
      if (isThreadArchivedForRole(thread, role)) return total;
      return total + getThreadUnreadCount({
        thread,
        viewerRole: role,
        threadMessages: getMessagesForThread(thread),
        readStateMap,
      });
    }, 0),
    [threads, roleForThread, getMessagesForThread, readStateMap]
  );

  const handleToggleArchive = useCallback(
    async (thr: ChatThread, archived: boolean) => {
      if (!onToggleArchiveThread || archivingThreadId) return;
      setArchivingThreadId(thr.id);
      try {
        await onToggleArchiveThread(thr, archived);
        if (inboxLayout) {
          if (vetInbox && activeThread?.id === thr.id) {
            moveInboxFocus.current = true;
            setShowConversation(false);
          }
          return;
        }
        if (archived && archiveScope === 'activos' && activeThread?.id === thr.id) {
          const nextActive = activeThreads.find((t) => t.id !== thr.id);
          if (nextActive) onSelectThread(nextActive.id);
        } else if (!archived && archiveScope === 'archivados' && activeThread?.id === thr.id) {
          const nextArchived = archivedThreads.find((t) => t.id !== thr.id);
          if (nextArchived) onSelectThread(nextArchived.id);
        }
      } finally {
        setArchivingThreadId('');
      }
    },
    [
      onToggleArchiveThread,
      archivingThreadId,
      inboxLayout,
      vetInbox,
      archiveScope,
      activeThread?.id,
      activeThreads,
      archivedThreads,
      onSelectThread,
    ]
  );

  const threadClassification = useMemo(() => {
    const map = new Map<
      string,
      { isMedical: boolean; hasApptNotice: boolean; isPendingRead: boolean; unreadCount: number }
    >();
    for (const thr of scopedThreads) {
      const thrMsgs = getMessagesForThread(thr);
      const unreadCount = unreadByThread.get(thr.id) || 0;
      map.set(thr.id, {
        isMedical: isMedicalDoctorConversation({
          thread: thr,
          threadMessages: thrMsgs,
          clinics,
        }),
        hasApptNotice: hasAppointmentNoticeInThread({
          thread: thr,
          threadMessages: thrMsgs,
          appointments,
        }),
        isPendingRead: unreadCount > 0,
        unreadCount,
      });
    }
    return map;
  }, [scopedThreads, getMessagesForThread, clinics, appointments, unreadByThread]);

  const quickFilterCounts = useMemo(() => {
    let medicos = 0;
    let avisos_citas = 0;
    let pendientes_lectura = 0;
    for (const info of threadClassification.values()) {
      if (info.isMedical) medicos += 1;
      if (info.hasApptNotice) avisos_citas += 1;
      if (info.isPendingRead) pendientes_lectura += 1;
    }
    return {
      todos: scopedThreads.length,
      medicos,
      avisos_citas,
      pendientes_lectura,
    };
  }, [scopedThreads.length, threadClassification]);

  const attachmentsByMessageId = useMemo(() => {
    const map = new Map<string, ChatAttachment>();
    for (const att of attachments) {
      map.set(att.messageId, att);
    }
    return map;
  }, [attachments]);

  const filteredThreads = useMemo(() => {
    return scopedThreads.filter((t) => {
      const info = threadClassification.get(t.id);
      if (quickFilter === 'medicos' && !info?.isMedical) return false;
      if (quickFilter === 'avisos_citas' && !info?.hasApptNotice) return false;
      if (quickFilter === 'pendientes_lectura' && !info?.isPendingRead) return false;
      if (!threadSearch.trim()) return true;
      return threadMatchesKeywordQuery({
        thread: t,
        threadMessages: getMessagesForThread(t),
        attachmentsByMessageId,
        query: threadSearch,
      });
    });
  }, [
    scopedThreads,
    threadSearch,
    quickFilter,
    threadClassification,
    getMessagesForThread,
    attachmentsByMessageId,
  ]);

  const unreadCountHere = activeThread ? (unreadByThread.get(activeThread.id) ?? 0) : 0;
  const baseDisplayedMessages = useMemo(() => {
    if (inboxLayout || quickFilter === 'todos' || showAllInActiveThread) return messages;
    return filterMessagesByQuickFilter(messages, quickFilter, activeViewerRole);
  }, [messages, quickFilter, showAllInActiveThread, activeViewerRole, inboxLayout]);

  const { tokens: searchTokens, matchedMessageIds } = useMemo(
    () => searchMessagesInThread(baseDisplayedMessages, attachmentsByMessageId, messageSearch),
    [baseDisplayedMessages, attachmentsByMessageId, messageSearch]
  );

  const matchedMessageIdSet = useMemo(() => new Set(matchedMessageIds), [matchedMessageIds]);

  const displayedMessages = useMemo(() => {
    if (searchTokens.length > 0 && onlySearchMatches) {
      return baseDisplayedMessages.filter((m) => matchedMessageIdSet.has(m.id));
    }
    return baseDisplayedMessages;
  }, [baseDisplayedMessages, searchTokens.length, onlySearchMatches, matchedMessageIdSet]);

  const focusedMatchMessageId =
    matchedMessageIds.length > 0
      ? matchedMessageIds[Math.min(activeMatchIndex, matchedMessageIds.length - 1)]
      : '';

  useEffect(() => {
    setActiveMatchIndex(0);
  }, [messageSearch, activeThread?.id]);

  useEffect(() => {
    if (searchTokens.length > 0 && focusedMatchMessageId) {
      const targetEl = messageRefs.current.get(focusedMatchMessageId);
      targetEl?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [searchTokens.length, focusedMatchMessageId]);

  const renderHighlightedText = (rawText: string) => {
    if (searchTokens.length === 0 || !rawText) return rawText;
    const ranges = findHighlightRanges(rawText, searchTokens);
    if (ranges.length === 0) return rawText;
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    ranges.forEach((range, idx) => {
      if (range.start > cursor) {
        parts.push(rawText.slice(cursor, range.start));
      }
      parts.push(
        <mark key={`${range.start}-${range.end}-${idx}`} className="chat-search-highlight">
          {rawText.slice(range.start, range.end)}
        </mark>
      );
      cursor = range.end;
    });
    if (cursor < rawText.length) {
      parts.push(rawText.slice(cursor));
    }
    return parts;
  };

  const threadPackets = useMemo(() => {
    if (!activeThread) return [];
    return packets.filter((p) => p.petId === activeThread.petId && p.status !== 'archivado');
  }, [packets, activeThread]);

  const threadAppointments = useMemo(() => {
    if (!activeThread) return [];
    return appointments.filter(
      (a) =>
        a.petId === activeThread.petId &&
        a.clinicId === activeThread.clinicId &&
        a.status !== 'cancelada'
    );
  }, [appointments, activeThread]);

  useEffect(() => {
    if (searchTokens.length > 0) return;
    const stream = streamEndRef.current?.parentElement;
    if (stream?.getClientRects().length) stream.scrollTop = stream.scrollHeight;
  }, [displayedMessages.length, activeThread?.id, searchTokens.length]);

  useEffect(() => {
    if (!activeThread || !interactionActive) { chatArrival.current = null; return; }
    const timeline = messages.filter(message => message.threadId === activeThread.id);
    const mostRecent = timeline.at(-1);
    const previous = chatArrival.current;
    chatArrival.current = mostRecent ? { threadId: activeThread.id, lastId: mostRecent.id } : null;
    if (!previous || previous.threadId !== activeThread.id || previous.lastId === mostRecent?.id ||
      searchTokens.length || document.visibilityState !== 'visible' ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const previousIndex = timeline.findIndex(message => message.id === previous.lastId);
    if (previousIndex < 0) return;
    const incoming = timeline.slice(previousIndex + 1).reverse().find(message => message.senderRole !== activeViewerRole);
    if (!incoming) return;
    const node = messageRefs.current.get(incoming.id);
    // The live log already announces incoming content; decoration does not change unread state.
    if (node?.animate) node.animate([
      { outlineColor: 'var(--accent-text)', outlineWidth: '2px' },
      { outlineColor: 'transparent', outlineWidth: '2px' },
    ], { duration: 1100, easing: 'ease-out' });
  }, [activeThread?.id, interactionActive, messages, searchTokens.length, activeViewerRole]);

  useEffect(() => {
    if (activeViewerRole !== 'vet' || !interactionActive || !activeThread || unreadCountHere <= 0 || searchTokens.length > 0) return;
    const latest = displayedMessages.at(-1);
    // Thread metadata can arrive before the actual messages. Don't acknowledge
    // a hidden conversation or a message the professional cannot see yet.
    if (!latest || latest.threadId !== activeThread.id || latest.senderRole !== 'owner'
      || activeThread.lastSenderRole !== latest.senderRole || activeThread.lastMessage !== latest.text.slice(0, 300)) return;
    const threadTime = chatThreadMillis(activeThread);
    const messageTime = chatThreadMillis({ ...activeThread, lastMessageAt: latest.createdAt });
    if (threadTime && messageTime && threadTime !== messageTime) return;
    let frame = 0;
    const acknowledge = () => {
      window.cancelAnimationFrame(frame);
      if (document.visibilityState !== 'visible') return;
      frame = window.requestAnimationFrame(() => {
        if (document.visibilityState === 'visible' && streamEndRef.current?.getClientRects().length) {
          markThreadAsRead(activeThread);
        }
      });
    };
    acknowledge();
    document.addEventListener('visibilitychange', acknowledge);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener('visibilitychange', acknowledge);
    };
  }, [activeViewerRole, interactionActive, activeThread, unreadCountHere, displayedMessages, searchTokens.length, markThreadAsRead]);

  const stopMediaResources = () => {
    if (recordTimerRef.current) {
      clearInterval(recordTimerRef.current);
      recordTimerRef.current = null;
    }
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        try {
          track.stop();
        } catch {
          // ignore track stop errors
        }
      }
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      discardRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore stop error on unmount
        }
      }
      mediaRecorderRef.current = null;
      stopMediaResources();
    };
  }, []);

  const triggerAttachmentTranscription = useCallback(
    async (threadId: string, att: ChatAttachment) => {
      const key = JSON.stringify([threadId, att.id]);
      if (!isOnline || !onTranscribeAttachment || !isSafeAudioDataUrl(att.fileDataUrl) ||
        att.threadId !== threadId || transcriptRequestsRef.current.has(key)) return;
      transcriptRequestsRef.current.add(key);
      setTranscribingAttachmentIds((prev) => ({ ...prev, [key]: true }));
      setAttachmentTranscriptErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
      try {
        const transcript = await onTranscribeAttachment(threadId, att);
        if (!unmountedRef.current) {
          setRequestedTranscripts((prev) => ({ ...prev, [key]: transcript }));
        }
      } catch (err) {
        if (!unmountedRef.current) {
          setAttachmentTranscriptErrors((prev) => ({
            ...prev,
            [key]: err instanceof Error ? err.message : 'No se pudo transcribir la nota de voz.',
          }));
        }
      } finally {
        transcriptRequestsRef.current.delete(key);
        if (!unmountedRef.current) {
          setTranscribingAttachmentIds((prev) => {
            const next = { ...prev };
            delete next[key];
            return next;
          });
        }
      }
    },
    [isOnline, onTranscribeAttachment]
  );

  const runPendingVoiceTranscription = useCallback(
    (dataUrl: string): Promise<string | undefined> => {
      if (demo || !isSafeAudioDataUrl(dataUrl)) return Promise.resolve(undefined);
      if (!isOnline || (typeof navigator !== 'undefined' && navigator.onLine === false)) {
        setPendingTranscriptError(
          'Sin conexión: se transcribirá automáticamente al enviar o reconectar.'
        );
        return Promise.resolve(undefined);
      }

      setTranscribingPending(true);
      setPendingTranscriptError('');

      let task: Promise<string | undefined> = Promise.resolve(undefined);
      task = (async () => {
        try {
          const idToken = await getIdToken?.();
          const transcript = await transcribeVoiceNoteAudio({
            fileDataUrl: dataUrl,
            idToken,
            language: 'es',
          });
          if (!unmountedRef.current) {
            setPendingFile((prev) =>
              prev && prev.fileDataUrl === dataUrl
                ? { ...prev, transcription: transcript }
                : prev
            );
          }
          return transcript;
        } catch (err) {
          if (!unmountedRef.current) {
            setPendingTranscriptError(
              err instanceof Error ? err.message : 'No se pudo transcribir automáticamente.'
            );
          }
          return undefined;
        } finally {
          if (!unmountedRef.current) {
            setTranscribingPending(false);
          }
          if (pendingTranscriptPromiseRef.current?.task === task) {
            pendingTranscriptPromiseRef.current = null;
          }
        }
      })();

      pendingTranscriptPromiseRef.current = { key: draftKey, dataUrl, task };
      return task;
    },
    [getIdToken, isOnline, draftKey, demo]
  );

  useEffect(() => {
    if (isRecording) {
      discardRecordingRef.current = true;
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore stop error on thread change
        }
      }
      mediaRecorderRef.current = null;
      stopMediaResources();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeThread?.id]);

  const stopVoiceRecording = (discard = false) => {
    discardRecordingRef.current = discard;
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        stopMediaResources();
        setIsRecording(false);
        setRecordingSeconds(0);
      }
    } else {
      stopMediaResources();
      setIsRecording(false);
      setRecordingSeconds(0);
    }
  };

  useLayoutEffect(() => {
    interactionActiveRef.current = interactionActive;
    if (!interactionActive) {
      // Don't leave a recording running or accept a pending permission result while minimized.
      mediaRequestVersion.current += 1;
      cameraDraftKeyRef.current = null;
      stopVoiceRecording(true);
      stopMediaResources();
    }
    // Both media helpers operate only on stable refs and state setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [interactionActive]);

  const startVoiceRecording = async () => {
    if (demo || !interactionActiveRef.current) return;
    if (isRecording || processingAudio || sending) return;
    setFileError('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      typeof navigator.mediaDevices.getUserMedia !== 'function' ||
      typeof MediaRecorder === 'undefined'
    ) {
      setFileError(
        'Tu navegador no es compatible con la grabación de notas de voz. Puedes adjuntar un archivo PDF o imagen.'
      );
      return;
    }

    const request = ++mediaRequestVersion.current;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (unmountedRef.current || !interactionActiveRef.current || request !== mediaRequestVersion.current) {
        for (const track of stream.getTracks()) track.stop();
        return;
      }

      mediaStreamRef.current = stream;
      audioChunksRef.current = [];
      discardRecordingRef.current = false;

      const preferredMime = pickSupportedAudioMimeType();
      let recorder: MediaRecorder;
      try {
        recorder = preferredMime
          ? new MediaRecorder(stream, { mimeType: preferredMime, audioBitsPerSecond: 24000 })
          : new MediaRecorder(stream, { audioBitsPerSecond: 24000 });
      } catch {
        recorder = new MediaRecorder(stream);
      }

      mediaRecorderRef.current = recorder;
      recordStartedAtRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);

      recorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        stopMediaResources();
        if (!unmountedRef.current) {
          setIsRecording(false);
          setRecordingSeconds(0);
          setFileError('Ocurrió un problema durante la grabación de audio.');
        }
      };

      recorder.onstop = () => {
        const shouldDiscard = discardRecordingRef.current;
        const elapsedSec = Math.max(
          1,
          Math.min(
            MAX_VOICE_NOTE_SECONDS,
            Math.round((Date.now() - recordStartedAtRef.current) / 1000)
          )
        );
        const rawMime = recorder.mimeType || preferredMime || 'audio/webm';
        const chunks = [...audioChunksRef.current];
        audioChunksRef.current = [];
        mediaRecorderRef.current = null;
        stopMediaResources();

        if (unmountedRef.current) return;
        setIsRecording(false);
        setRecordingSeconds(0);

        if (shouldDiscard) return;

        const safeMime = normalizeAudioMimeType(rawMime);
        const audioBlob = new Blob(chunks, { type: safeMime });
        setProcessingAudio(true);
        void blobToAudioDataUrl(audioBlob)
          .then((dataUrl) => {
            if (unmountedRef.current) return;
            setPendingTranscriptError('');
            setPendingFile({
              fileName: buildVoiceNoteFileName(safeMime),
              mimeType: safeMime,
              fileDataUrl: dataUrl,
              attachmentType: 'nota_voz',
              durationSeconds: elapsedSec,
              transcription: '',
            });
            if (fileInputRef.current) fileInputRef.current.value = '';
            void runPendingVoiceTranscription(dataUrl);
          })
          .catch((err) => {
            if (!unmountedRef.current) {
              setFileError(
                err instanceof Error ? err.message : 'No se pudo adjuntar la nota de voz.'
              );
            }
          })
          .finally(() => {
            if (!unmountedRef.current) setProcessingAudio(false);
          });
      };

      recorder.start(500);
      recordTimerRef.current = setInterval(() => {
        const secs = Math.floor((Date.now() - recordStartedAtRef.current) / 1000);
        setRecordingSeconds(secs);
        if (secs >= MAX_VOICE_NOTE_SECONDS) {
          stopVoiceRecording(false);
        }
      }, 250);
    } catch (err) {
      if (unmountedRef.current || request !== mediaRequestVersion.current) return;
      stopMediaResources();
      setIsRecording(false);
      setRecordingSeconds(0);
      setFileError(mapMicrophoneError(err));
    }
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (demo) return;
    setFileError('');
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setFileError('El archivo supera 2 MB. Elige un PDF, JPG o PNG más liviano.');
      return;
    }
    try {
      const processed = await processUploadedFile(file);
      setPendingFile({ ...processed, attachmentType: 'archivo', durationSeconds: 0 });
    } catch (err) {
      setFileError(err instanceof Error ? err.message : 'No se pudo procesar el archivo.');
    }
  };

  const openPhotoCapture = () => {
    if (demo || sendingRef.current || isRecording || processingAudio || processingPhotoRef.current) return;
    const input = cameraInputRef.current;
    if (!input) return;
    cameraDraftKeyRef.current = draftKey;
    input.value = '';
    input.click();
  };

  const handleCameraPhoto = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const file = input.files?.[0];
    const targetDraftKey = cameraDraftKeyRef.current;
    cameraDraftKeyRef.current = null;
    input.value = '';
    if (demo || !file || targetDraftKey !== draftKey || processingPhotoRef.current || sendingRef.current ||
      isRecording || processingAudio) return;
    const cameraTypes = new Set(['image/jpeg','image/png','image/webp','image/heic','image/heif']);
    if (!cameraTypes.has(file.type)) {
      setFileError('Elige una foto compatible: JPG, PNG o WebP.');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      setFileError('La foto supera 20 MB. Prueba con una resolución menor.');
      return;
    }
    processingPhotoRef.current = true;
    setProcessingPhoto(true);
    setFileError('');
    try {
      // The same scaler and size limit used for chat attachments re-encode the
      // image as JPEG. No file is uploaded until the user explicitly sends it.
      const processed = await processUploadedFile(file);
      if (unmountedRef.current || currentDraftKeyRef.current !== targetDraftKey) return;
      setPendingFile({
        ...processed, fileName: 'Foto del chat.jpg',
        attachmentType: 'archivo', durationSeconds: 0,
      });
    } catch {
      if (!unmountedRef.current && currentDraftKeyRef.current === targetDraftKey) {
        setFileError('No pudimos abrir esa foto. Intenta de nuevo o adjunta un JPG o PNG.');
      }
    } finally {
      processingPhotoRef.current = false;
      if (!unmountedRef.current) setProcessingPhoto(false);
    }
  };

  const handleComposerSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!interactionActiveRef.current || !activeThread || sendingRef.current || isRecording || processingAudio || processingPhotoRef.current) return;

    const isPendingVoice = pendingFile?.attachmentType === 'nota_voz';
    let finalText = text.trim();
    if (composerMode === 'aviso_cita' && !finalText && selectedApptNoticeId) {
      const appt = threadAppointments.find((a) => a.id === selectedApptNoticeId);
      if (appt) {
        finalText = `Aviso de cita: ${appt.reason} programada para el ${appt.requestedDate} a las ${appt.requestedTime} (${appt.status}).`;
      }
    }
    if (!finalText && pendingFile) {
      finalText = isPendingVoice
        ? `Nota de voz (${formatAudioDuration(pendingFile.durationSeconds || 0)})`
        : `Archivo adjunto: ${pendingFile.fileName}`;
    }
    if (!finalText) return;

    const finalMessageType: ChatMessageType = pendingFile
      ? isPendingVoice
        ? 'nota_voz'
        : 'archivo_adjunto'
      : composerMode;

    const chosenPacket = attachPacketId
      ? threadPackets.find((p) => p.id === attachPacketId)
      : undefined;

    sendingRef.current = true;
    setSendingDraftKey(draftKey);
    setFileError('');
    try {
      let fileToSend = pendingFile ? { ...pendingFile } : undefined;
      if (
        fileToSend?.attachmentType === 'nota_voz' &&
        !fileToSend.transcription &&
        pendingTranscriptPromiseRef.current?.key === draftKey &&
        pendingTranscriptPromiseRef.current.dataUrl === fileToSend.fileDataUrl
      ) {
        const awaitedTranscript = await pendingTranscriptPromiseRef.current.task.catch(
          () => undefined
        );
        if (awaitedTranscript) {
          fileToSend = { ...fileToSend, transcription: awaitedTranscript };
        }
      }

      await onSendMessage({
        thread: activeThread,
        text: finalText.slice(0, FIELD_LIMITS.CHAT_TEXT_MAX),
        messageType: finalMessageType,
        healthStatus: composerMode === 'seguimiento' ? healthStatus : '',
        attachmentPacketId: chosenPacket?.id,
        attachmentTitle: fileToSend
          ? isPendingVoice
            ? `Nota de voz (${formatAudioDuration(fileToSend.durationSeconds || 0)})`
            : fileToSend.fileName
          : chosenPacket
          ? `Ficha: ${chosenPacket.reason}`
          : '',
        uploadedFile: fileToSend,
      });
      if (activeViewerRole !== 'vet') markThreadAsRead(activeThread);
      setDrafts(prev => {
        const current = prev[draftKey];
        if (!current) return prev;
        return { ...prev, [draftKey]: { ...current,
          messages: (current.messages[composerMode] ?? '') === text
            ? { ...current.messages, [composerMode]: '' }
            : current.messages,
          pendingFile: current.pendingFile?.fileDataUrl === pendingFile?.fileDataUrl ? null : current.pendingFile,
          attachPacketId: current.attachPacketId === attachPacketId ? '' : current.attachPacketId,
          selectedApptNoticeId: composerMode === 'aviso_cita' && current.selectedApptNoticeId === selectedApptNoticeId
            ? ''
            : current.selectedApptNoticeId,
        } };
      });
      setPendingTranscriptError('');
      if (fileInputRef.current) fileInputRef.current.value = '';
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      setFileError(
        message.includes('sin conexión') || message.includes('de forma segura')
          ? message
          : message.includes('demasiado grande')
            ? message
            : 'No se pudo enviar el mensaje. Tu borrador sigue disponible; inténtalo de nuevo.'
      );
    } finally {
      sendingRef.current = false;
      setSendingDraftKey(null);
    }
  };

  const renderQuickFilters = (counts: Record<ChatQuickFilter, number>) => (
      <div
        className="chat-quick-filters"
        role="group"
        aria-label="Filtros rápidos de conversaciones"
      >
        {(
          [
            { id: 'todos', label: 'Todos', shortLabel: 'Todos', count: counts.todos },
            { id: 'medicos', label: 'Conversaciones con médicos', shortLabel: 'Médicos', count: counts.medicos },
            { id: 'avisos_citas', label: 'Avisos de citas', shortLabel: 'Citas', count: counts.avisos_citas },
            {
              id: 'pendientes_lectura',
              label: vetInbox ? 'Sin leer' : 'Pendientes de lectura',
              shortLabel: 'Sin leer',
              count: counts.pendientes_lectura,
            },
          ] as const
        ).filter(f => !vetInbox || f.id !== 'medicos').map((f) => (
          <button
            key={f.id}
            type="button"
            className={`chat-quick-filter-btn ${quickFilter === f.id ? 'active' : ''}`}
            aria-pressed={quickFilter === f.id}
            aria-label={`${f.label} ${f.count}`}
            title={f.label}
            onClick={() => { setQuickFilter(f.id); setShowAllInActiveThread(false); }}
          >
            {f.id === 'medicos' ? (
              <Stethoscope size={13} aria-hidden="true" />
            ) : f.id === 'avisos_citas' ? (
              <CalendarClock size={13} aria-hidden="true" />
            ) : f.id === 'pendientes_lectura' ? (
              <Eye size={13} aria-hidden="true" />
            ) : null}
            <span>{compactLayout ? f.shortLabel : f.label}</span>
            <span className="chat-quick-filter-count tabular-nums" aria-hidden="true">{inboxLayout && f.count > 99 ? '99+' : f.count}</span>
          </button>
        ))}
      </div>
  );

  const conversationSearch = (
    <div className="care-input-icon-wrap">
      <Search size={15} className="care-input-icon" aria-hidden="true" />
      <input
        type="search"
        className="pp-input care-input-with-icon"
        onKeyDown={event => {
          if (!inboxLayout || event.key !== 'Escape' || !threadSearch) return;
          event.preventDefault();
          event.stopPropagation();
          setThreadSearch('');
        }}
        aria-label={vetInbox ? 'Buscar por tutor, mascota o mensaje' : 'Buscar conversaciones por mascota, clínica o palabra clave'}
        placeholder={vetInbox ? 'Buscar tutor, mascota o mensaje…' : 'Buscar mascota, clínica o palabra…'}
        value={threadSearch}
        onChange={(e) => setThreadSearch(e.target.value)}
      />
    </div>
  );

  const quickChips =
    activeViewerRole === 'vet'
      ? [
          'Recordatorio: traer carné digital y mantener ayuno de 8 horas si aplica examen.',
          'Seguimiento: ¿cómo toleró las primeras dosis del tratamiento prescrito?',
          'Tu cita queda confirmada en la franja solicitada. Te esperamos en recepción.',
        ]
      : [
          'Confirmo asistencia a la próxima cita.',
          'Adjunto resultados de laboratorio para revisión antes de la consulta.',
          'Seguimiento en casa: ha tomado sus dosis sin novedad y mantiene buen apetito.',
        ];

  return (
    <section
      inert={!interactionActive}
      className={`card direct-chat-shell${activeViewerRole === 'vet' ? ' is-clinic-chat' : ''} ${compactLayout ? 'is-compact' : ''}${floating ? ' is-floating-docked' : ''}${inboxLayout ? ' has-owner-inbox' : ''}${clinicSplitCapable ? ' has-clinic-split' : ''}${activeThread ? ' has-active-conversation' : ''}`}
      aria-labelledby={chatHeadingId}
    >
      <div className="bar">
        <div>
          <h2 id={chatHeadingId} tabIndex={-1}>
            <MessageSquare size={18} aria-hidden="true" />{' '}
            {activeThread?.threadType === 'adoption' ? 'Chat de adopción' : activeViewerRole === 'vet' ? 'Chat con propietarios' : compactLayout ? 'Chat veterinaria' : 'Chat con veterinaria'}
          </h2>
          {!compactLayout ? (
            <p className="muted completeness-meta">
              Mensajes, seguimiento clínico y avisos de citas.
            </p>
          ) : (
            <p className="muted completeness-meta">
              {vetInbox ? 'Abre una conversación para responder directamente al tutor.' : 'Consulta disponibilidad o escribe a tu clínica.'}
            </p>
          )}
        </div>
        {!compactLayout ? (
          <div className="controls">
            <span className="care-status-tag status-confirmada">
              {activeViewerRole === 'vet' ? 'Modo clínica' : 'Modo propietario'}
            </span>
          </div>
        ) : null}
      </div>

      {(() => {
        const totalPendingChat = Object.values(pendingCountByThread).reduce(
          (acc, n) => acc + n,
          0
        );
        if (isCloudMode && !isOnline) {
          return (
            <div className="offline-inline-banner" role="status">
              <WifiOff size={15} aria-hidden="true" />
              <span>
                Sin conexión a internet.{' '}
                {totalPendingChat > 0
                  ? `${totalPendingChat} ${
                      totalPendingChat === 1 ? 'mensaje en cola' : 'mensajes en cola'
                    } en localStorage; se enviarán automáticamente a Firestore al reconectar.`
                  : 'Los mensajes que envíes se encolarán en localStorage y se sincronizarán automáticamente al reconectar.'}
              </span>
            </div>
          );
        }
        if (isCloudMode && isOnline && totalPendingChat > 0) {
          return (
            <div className="offline-inline-banner chat-syncing-banner" role="status">
              <RefreshCw
                size={15}
                className={isSyncingOutbox ? 'petbot-spin' : undefined}
                aria-hidden="true"
              />
              <span>
                {isSyncingOutbox
                  ? `Sincronizando ${totalPendingChat} ${
                      totalPendingChat === 1 ? 'mensaje pendiente' : 'mensajes pendientes'
                    } con Firestore…`
                  : `${totalPendingChat} ${
                      totalPendingChat === 1 ? 'mensaje pendiente' : 'mensajes pendientes'
                    } de sincronización en localStorage.`}
              </span>
              {onTriggerSync ? (
                <button
                  type="button"
                  className="pp-btn alt sync-now-btn"
                  disabled={isSyncingOutbox}
                  onClick={onTriggerSync}
                >
                  {isSyncingOutbox ? 'Sincronizando…' : 'Sincronizar ahora'}
                </button>
              ) : null}
            </div>
          );
        }
        return null;
      })()}

      {compactLayout && !inboxLayout && activeThread ? (
        <button type="button" className="pp-btn alt direct-chat-compact-toggle" aria-controls={filtersPanelId} aria-expanded={compactSidebarOpen} onClick={() => setCompactSidebarOpen((previous) => !previous)}>
          Conversaciones y filtros <ChevronDown size={15} aria-hidden="true" />
        </button>
      ) : null}
      <div className="direct-chat-grid">
        {/* Left pane: Thread list + Start conversation */}
        <aside ref={inboxSidebarRef} id={filtersPanelId} className="direct-chat-sidebar" aria-label="Conversaciones" hidden={inboxLayout ? !clinicSplitCapable && Boolean(activeThread) : compactLayout && Boolean(activeThread) && !compactSidebarOpen}>
          {inboxLayout ? (
            <div className="direct-chat-inbox-toolbar">
              <h3 ref={listHeadingRef} tabIndex={-1} className="direct-chat-inbox-heading">Conversaciones</h3>
              <div className="direct-chat-inbox-search-row">
                {conversationSearch}
                {viewerRole === 'owner' && clinics.length > 0 ? (
                  <button type="button" className="pp-btn alt direct-chat-inbox-tools"
                    aria-label="Nueva conversación" title="Nueva conversación"
                    aria-expanded={newConversationOpen} aria-controls={inboxOptionsId}
                    onClick={() => setNewConversationOpen(open => !open)}>
                    <Plus size={16} aria-hidden="true" />
                  </button>
                ) : null}
              </div>
              {vetInbox ? <div className="direct-chat-inbox-filter-row">
                {renderQuickFilters(quickFilterCounts)}
                  <button type="button" className={`pp-btn alt direct-chat-inbox-archive${archiveScope === 'archivados' ? ' active' : ''}`}
                    aria-pressed={archiveScope === 'archivados'} aria-label="Archivados"
                    aria-controls={threadListId}
                    onClick={() => {
                      setArchiveScope(scope => scope === 'activos' ? 'archivados' : 'activos');
                      setShowConversation(false);
                      setQuickFilter('todos');
                      setThreadSearch('');
                    }}>
                    <Archive size={14} aria-hidden="true" />
                    Archivados
                  </button>
              </div> : renderQuickFilters(quickFilterCounts)}
            </div>
          ) : null}
          <div id={inboxLayout ? inboxOptionsId : undefined}
            className={inboxLayout ? 'direct-chat-inbox-options' : 'direct-chat-sidebar-controls'}
            hidden={inboxLayout && !newConversationOpen}>
          {!inboxLayout ? conversationSearch : null}

          {viewerRole === 'owner' && clinics.length > 0 && (!inboxLayout || newConversationOpen) ? (
            <div className="direct-chat-new-box">
              <span className="direct-chat-panel-label">Nueva conversación</span>
              <select
                className="pp-select"
                aria-label="Seleccionar clínica para iniciar chat"
                value={newClinicId}
                onChange={(e) => setNewClinicId(e.target.value)}
              >
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="pp-btn alt direct-chat-start-btn"
                onClick={async () => {
                  const target = clinics.find((c) => c.id === newClinicId) || clinics[0];
                  if (!target) return;
                  const id = await onStartThreadWithClinic(target, activePetId, activePetName);
                  setArchiveScope('activos');
                  if (id) {
                    if (inboxLayout) moveInboxFocus.current = true;
                    onSelectThread(id);
                    setShowConversation(true);
                    setNewConversationOpen(false);
                    setCompactSidebarOpen(false);
                  }
                }}
              >
                <Plus size={15} aria-hidden="true" />
                Iniciar ({activePetName})
              </button>
            </div>
          ) : null}

          {!inboxLayout ? <div className="direct-chat-filter-stack">
          <div
            className="chat-archive-tabs"
            role="tablist"
            aria-label="Vista de conversaciones activas o archivadas"
          >
            <button
              type="button"
              role="tab"
              aria-selected={archiveScope === 'activos'}
              className={`chat-archive-tab-btn ${archiveScope === 'activos' ? 'active' : ''}`}
              onClick={() => { setArchiveScope('activos'); if (activeThreads[0] && !activeThreads.some((thread) => thread.id === selectedThreadId)) onSelectThread(activeThreads[0].id); }}
            >
              <span>Activos</span>
              <span className="chat-archive-tab-count tabular-nums">{activeThreads.length}</span>
              {totalActiveUnread > 0 ? (
                <span
                  className="chat-unread-count-badge tabular-nums"
                  title={`${totalActiveUnread} ${totalActiveUnread === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}`}
                >
                  {totalActiveUnread}
                </span>
              ) : null}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={archiveScope === 'archivados'}
              className={`chat-archive-tab-btn ${archiveScope === 'archivados' ? 'active' : ''}`}
              onClick={() => { setArchiveScope('archivados'); if (archivedThreads[0] && !archivedThreads.some((thread) => thread.id === selectedThreadId)) onSelectThread(archivedThreads[0].id); }}
            >
              <Archive size={13} aria-hidden="true" />
              <span>Archivados</span>
              <span className="chat-archive-tab-count tabular-nums">{archivedThreads.length}</span>
            </button>
          </div>

          {renderQuickFilters(quickFilterCounts)}

          </div> : null}

          </div>

          <div id={threadListId} ref={inboxListRef} className="direct-chat-thread-list" onScroll={event => {
            if (inboxLayout && event.currentTarget.getClientRects().length) inboxListScroll.current = event.currentTarget.scrollTop;
          }}>
            {filteredThreads.length === 0 ? (
              <div className="chat-thread-empty-note">
                <p className="muted">
                  {threads.length === 0
                    ? vetInbox ? 'Los mensajes que te envíen los tutores aparecerán aquí.' : inboxLayout ? 'Aún no tienes conversaciones.' : 'No hay conversaciones abiertas todavía. Inicia un chat con una clínica arriba o solicita una cita.'
                    : vetInbox && archiveScope === 'activos' && activeThreads.length === 0
                    ? 'No hay conversaciones activas. Puedes revisar las archivadas con el botón Archivados.'
                    : !inboxLayout && archiveScope === 'activos' && activeThreads.length === 0 && archivedThreads.length > 0
                    ? 'Tu vista principal está limpia. Puedes consultar tus hilos antiguos en Archivados sin perder su historial.'
                    : archiveScope === 'archivados' && archivedThreads.length === 0
                    ? 'No tienes conversaciones archivadas. Usa el botón Archivar en hilos antiguos para despejar la lista principal.'
                    : vetInbox && quickFilter === 'pendientes_lectura' ? 'No hay conversaciones sin leer.'
                    : inboxLayout && threadSearch.trim() ? 'No encontramos conversaciones con esa búsqueda.'
                    : `No hay conversaciones que coincidan con «${QUICK_FILTER_LABELS[quickFilter]}».`}
                </p>
                {inboxLayout && viewerRole === 'owner' && !threads.length && clinics.length > 0 && !newConversationOpen ? (
                  <button type="button" className="pp-btn alt" onClick={() => setNewConversationOpen(true)}>
                    <Plus size={15} aria-hidden="true" /> Escribir a una clínica
                  </button>
                ) : null}
                {!inboxLayout && archiveScope === 'activos' && activeThreads.length === 0 && archivedThreads.length > 0 ? (
                  <button
                    type="button"
                    className="pp-btn alt chat-stream-filter-toggle"
                    onClick={() => { setArchiveScope('archivados'); if (archivedThreads[0]) onSelectThread(archivedThreads[0].id); }}
                  >
                    <Archive size={13} aria-hidden="true" />
                    Ver archivados ({archivedThreads.length})
                  </button>
                ) : null}
              </div>
            ) : (
              filteredThreads.map((thr) => {
                const threadViewerRole = roleForThread(thr);
                const selected = activeThread?.id === thr.id;
                const partyLabel =
                  threadViewerRole === 'vet' ? `Tutor: ${thr.ownerName}` : thr.clinicName;
                const pendingCount = pendingCountByThread[thr.id] || 0;
                const info = threadClassification.get(thr.id);
                const unreadCount = info?.unreadCount || 0;
                const isArchived = isThreadArchivedForRole(thr, threadViewerRole);
                const timestamp = inboxLayout ? chatThreadMillis(thr) : 0;
                const lastMessageDate = timestamp > 0 ? new Date(timestamp) : null;
                return (
                  <div
                    key={thr.id}
                    className={`direct-chat-thread-row ${selected ? 'active' : ''} ${
                      unreadCount > 0 ? 'has-unread' : ''
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        if (inboxLayout && activeThread?.id !== thr.id) {
                          moveInboxFocus.current = true;
                          inboxListScroll.current = inboxListRef.current?.scrollTop ?? 0;
                        }
                        onSelectThread(thr.id);
                        setShowConversation(true);
                        setCompactSidebarOpen(false);
                        if (threadViewerRole !== 'vet') markThreadAsRead(thr);
                      }}
                      className="direct-chat-thread-btn"
                      aria-current={vetInbox && selected ? 'true' : undefined}
                      ref={inboxLayout && thr.id === selectedThreadId ? activeInboxRowRef : undefined}
                    >
                      <span className="direct-chat-contact-icon" aria-hidden="true">
                        {threadViewerRole === 'vet' ? <MessageSquare size={17} /> : <Stethoscope size={17} />}
                      </span>
                      {inboxLayout ? (
                        <div className="direct-chat-inbox-copy">
                          <div className="direct-chat-inbox-line">
                            <strong>{partyLabel}</strong>
                            {lastMessageDate ? (
                              <time dateTime={lastMessageDate.toISOString()}>
                                {(colombiaDay.format(lastMessageDate) === colombiaDay.format(new Date())
                                  ? colombiaChatTime : colombiaChatDate).format(lastMessageDate)}
                              </time>
                            ) : null}
                          </div>
                          <div className="direct-chat-inbox-line">
                            <span className="direct-chat-thread-preview">
                              {thr.petName} · {isArchived && !(vetInbox && unreadCount) ? 'Historial archivado'
                                : thr.lastMessage ? (thr.lastSenderRole === threadViewerRole ? 'Tú: ' : '') + thr.lastMessage
                                : 'Aún no hay mensajes'}
                            </span>
                            {unreadCount > 0 ? (
                              <span className="chat-unread-count-badge tabular-nums"
                                aria-label={`${unreadCount} ${unreadCount === 1 ? 'mensaje sin leer' : 'mensajes sin leer'}`}>
                                {unreadCount}
                              </span>
                            ) : pendingCount > 0 ? <Clock size={14} aria-label="Mensajes pendientes de envío" /> : null}
                          </div>
                        </div>
                      ) : <>
                      <div className="direct-chat-thread-top">
                        <strong>
                          {thr.petName} · {partyLabel}
                        </strong>
                        <div className="chat-thread-badges">
                          {unreadCount > 0 ? (
                            <span
                              className="chat-unread-badge"
                              aria-label={`${unreadCount} ${
                                unreadCount === 1 ? 'mensaje sin leer' : 'mensajes sin leer'
                              }`}
                            >
                              <span className="chat-unread-count-badge tabular-nums">
                                {unreadCount}
                              </span>
                              <span>sin leer</span>
                            </span>
                          ) : null}
                          {pendingCount > 0 ? (
                            <span className="chat-thread-pending-pill" title="Mensajes en cola local">
                              <Clock size={11} aria-hidden="true" />
                              {pendingCount} {pendingCount === 1 ? 'pendiente' : 'pendientes'}
                            </span>
                          ) : null}
                        </div>
                      </div>
                      <p className="direct-chat-thread-preview">
                        {thr.lastSenderRole === threadViewerRole ? 'Tú: ' : ''}
                        {thr.lastMessage}
                      </p>
                      </>}
                    </button>
                    {!inboxLayout && onToggleArchiveThread ? (
                      <button
                        type="button"
                        className="chat-thread-archive-btn"
                        disabled={archivingThreadId === thr.id}
                        title={isArchived ? 'Restaurar a activos' : 'Archivar hilo'}
                        aria-label={
                          isArchived
                            ? `Restaurar conversación con ${partyLabel}`
                            : `Archivar conversación con ${partyLabel}`
                        }
                        onClick={() => void handleToggleArchive(thr, !isArchived)}
                      >
                        {isArchived ? (
                          <ArchiveRestore size={15} aria-hidden="true" />
                        ) : (
                          <Archive size={15} aria-hidden="true" />
                        )}
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </aside>

        {/* Right pane: Live message stream + rich composer */}
        <div ref={inboxConversationRef} className="direct-chat-main" hidden={inboxLayout && !clinicSplitCapable && !activeThread}>
          {!activeThread ? (
            <div className="direct-chat-empty">
              <MessageSquare size={28} aria-hidden="true" />
              <p>
                {archiveScope === 'archivados'
                  ? 'Selecciona una conversación archivada para revisar su historial o restaurarla a tu bandeja activa.'
                  : vetInbox ? 'Selecciona una conversación para leer mensajes y responder directamente al tutor.' : 'Selecciona una conversación o inicia un nuevo canal directo para intercambiar mensajes, archivos adjuntos, seguimientos y avisos de citas.'}
              </p>
            </div>
          ) : (
            <>
              <div className={`direct-chat-conversation-tools${inboxLayout && messageSearchOpen ? ' has-message-search' : ''}${!isRecording && !processingAudio && !processingPhoto && !pendingFile && !fileError ? ' can-compact-search' : ''}`}>
                <div className="direct-chat-conv-header">
                  <div className="direct-chat-contact">
                    {inboxLayout ? (
                      <button type="button" className="pp-btn alt direct-chat-inbox-back"
                        aria-label="Volver a conversaciones" title={isRecording ? 'Termina la grabación para volver' : 'Volver a conversaciones'}
                        disabled={isRecording}
                        onClick={() => {
                          moveInboxFocus.current = true;
                          setShowConversation(false);
                        }}>
                        <ArrowLeft size={17} aria-hidden="true" />
                      </button>
                    ) : null}
                    <span className="direct-chat-contact-icon" aria-hidden="true">
                      {activeViewerRole === 'vet' ? <MessageSquare size={20} /> : <Stethoscope size={20} />}
                    </span>
                    <div className="direct-chat-contact-copy">
                      <strong ref={conversationHeadingRef} tabIndex={inboxLayout ? -1 : undefined}
                        title={inboxLayout ? (activeViewerRole === 'vet' ? activeThread.ownerName : activeThread.clinicName) : undefined}>
                        {inboxLayout ? (vetInbox ? activeThread.ownerName : activeThread.clinicName)
                          : `${activeThread.petName} · ${activeViewerRole === 'vet' ? `Tutor: ${activeThread.ownerName}` : activeThread.clinicName}`}
                      </strong>
                      <small className="muted" title={inboxLayout ? activeThread.petName : undefined}>
                        {inboxLayout ? activeThread.petName
                          : isThreadArchivedForRole(activeThread, activeViewerRole)
                          ? 'Hilo archivado · Historial clínico conservado sin eliminación'
                          : 'Chat activo · Los avisos y adjuntos quedan en el historial'}
                      </small>
                    </div>
                  </div>
                  <div className="chat-header-actions">
                    {messages.length > 0 ? (
                      <button
                        ref={messageSearchToggleRef}
                        type="button"
                        className={`pp-btn chat-message-search-toggle ${messageSearchOpen ? '' : 'alt'}`}
                        aria-label="Buscar mensajes"
                        aria-expanded={messageSearchOpen}
                        aria-controls={messageSearchOpen ? messageSearchId : undefined}
                        title={messageSearchOpen ? 'Cerrar búsqueda' : 'Buscar mensajes'}
                        onClick={() => messageSearchOpen ? closeMessageSearch() : setMessageSearchOpen(true)}
                      >
                        <Search size={16} aria-hidden="true" />
                      </button>
                    ) : null}
                    {activeViewerRole !== 'vet' && unreadCountHere > 0 ? (
                      <button
                        type="button"
                        className="pp-btn alt chat-mark-read-btn"
                        aria-label={`Marcar como leído (${unreadByThread.get(activeThread.id)})`}
                        title="Marcar como leído"
                        onClick={() => markThreadAsRead(activeThread)}
                      >
                        <CheckCheck size={14} aria-hidden="true" />
                        <span className="direct-chat-header-detail">Marcar como leído ({unreadByThread.get(activeThread.id)})</span>
                      </button>
                    ) : null}
                    {onToggleArchiveThread ? (
                      <button
                        type="button"
                        className="pp-btn alt chat-mark-read-btn"
                        aria-label={isThreadArchivedForRole(activeThread, activeViewerRole) ? 'Desarchivar' : 'Archivar'}
                        title={isThreadArchivedForRole(activeThread, activeViewerRole) ? 'Desarchivar' : 'Archivar'}
                        disabled={archivingThreadId === activeThread.id}
                        onClick={() =>
                          void handleToggleArchive(
                            activeThread,
                            !isThreadArchivedForRole(activeThread, activeViewerRole)
                          )
                        }
                      >
                        {isThreadArchivedForRole(activeThread, activeViewerRole) ? (
                          <>
                            <ArchiveRestore size={14} aria-hidden="true" />
                            <span className="direct-chat-header-detail">Desarchivar</span>
                          </>
                        ) : (
                          <>
                            <Archive size={14} aria-hidden="true" />
                            <span className="direct-chat-header-detail">Archivar</span>
                          </>
                        )}
                      </button>
                    ) : null}
                  </div>
                </div>

                {isThreadArchivedForRole(activeThread, activeViewerRole) ? (
                  <div className="chat-archived-banner" role="status">
                    <span>
                      {inboxLayout ? 'Historial archivado. Tus mensajes y adjuntos siguen disponibles en esta conversación.' : 'Esta conversación está archivada para limpiar tu vista principal; sus mensajes y adjuntos siguen guardados.'}
                    </span>
                    {!inboxLayout && onToggleArchiveThread ? (
                      <button
                        type="button"
                        className="pp-btn alt chat-stream-filter-toggle"
                        disabled={archivingThreadId === activeThread.id}
                        onClick={() => void handleToggleArchive(activeThread, false)}
                      >
                        <ArchiveRestore size={13} aria-hidden="true" />
                        Mover a activos
                      </button>
                    ) : null}
                  </div>
                ) : null}

                {!inboxLayout && quickFilter !== 'todos' && messages.length > 0 ? (
                  <div className="chat-stream-filter-notice" role="status">
                    <span>
                      {showAllInActiveThread
                        ? `Mostrando el hilo completo (${messages.length} mensajes).`
                        : `Filtro activo (${QUICK_FILTER_LABELS[quickFilter]}): ${displayedMessages.length} de ${messages.length} mensajes.`}
                    </span>
                    <button
                      type="button"
                      className="pp-btn alt chat-stream-filter-toggle"
                      onClick={() => setShowAllInActiveThread((prev) => !prev)}
                    >
                      {showAllInActiveThread ? 'Aplicar filtro' : 'Ver hilo completo'}
                    </button>
                  </div>
                ) : null}

                {messages.length > 0 && messageSearchOpen ? (
                  <div
                    id={messageSearchId}
                    className="chat-thread-search-bar"
                    role="search"
                    aria-label="Buscar mensajes en este hilo"
                    onKeyDown={(event) => {
                      if (event.key !== 'Escape') return;
                      event.preventDefault();
                      event.stopPropagation();
                      closeMessageSearch();
                    }}
                  >
                    <div className="chat-thread-search-row">
                      <div className="care-input-icon-wrap chat-thread-search-input-wrap">
                        <Search size={15} className="care-input-icon" aria-hidden="true" />
                        <input
                          ref={messageSearchInputRef}
                          type="search"
                          className="pp-input care-input-with-icon"
                          aria-label="Buscar mensajes antiguos por palabra clave"
                          placeholder="Buscar en el chat…"
                          value={messageSearch}
                          onChange={(e) => {
                            const value = e.target.value;
                            setMessageSearch(value);
                            if (!value.trim()) setOnlySearchMatches(false);
                          }}
                        />
                      </div>
                      <button
                        type="button"
                        className="pp-btn alt chat-message-search-toggle"
                        aria-label="Cerrar búsqueda de mensajes"
                        title="Cerrar búsqueda"
                        onClick={closeMessageSearch}
                      >
                        <X size={16} aria-hidden="true" />
                      </button>
                    </div>
                    {searchTokens.length > 0 ? (
                      <div className="chat-thread-search-controls">
                        <span className="chat-thread-search-count tabular-nums" role="status">
                          {matchedMessageIds.length === 0
                            ? 'Sin coincidencias'
                            : `${Math.min(activeMatchIndex + 1, matchedMessageIds.length)}/${
                                matchedMessageIds.length
                              } ${
                                matchedMessageIds.length === 1 ? 'coincidencia' : 'coincidencias'
                              }`}
                        </span>
                        {matchedMessageIds.length > 1 ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn alt chat-search-nav-btn"
                              aria-label="Coincidencia anterior"
                              onClick={() =>
                                setActiveMatchIndex((prev) =>
                                  prev <= 0 ? matchedMessageIds.length - 1 : prev - 1
                                )
                              }
                            >
                              <ChevronUp size={14} aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              className="pp-btn alt chat-search-nav-btn"
                              aria-label="Siguiente coincidencia"
                              onClick={() =>
                                setActiveMatchIndex((prev) =>
                                  prev >= matchedMessageIds.length - 1 ? 0 : prev + 1
                                )
                              }
                            >
                              <ChevronDown size={14} aria-hidden="true" />
                            </button>
                          </>
                        ) : null}
                        {matchedMessageIds.length > 0 ? (
                          <button
                            type="button"
                            className={`pp-btn alt chat-stream-filter-toggle ${
                              onlySearchMatches ? 'is-active' : ''
                            }`}
                            aria-pressed={onlySearchMatches}
                            onClick={() => setOnlySearchMatches((prev) => !prev)}
                          >
                            {onlySearchMatches ? 'Ver en contexto' : 'Solo coincidencias'}
                          </button>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : null}

              </div>

              <div className="chat-thread direct-chat-stream" role="log" aria-label="Historial de conversación" aria-live="polite" tabIndex={0}>
                {displayedMessages.length === 0 ? (
                  <p className="muted">
                    {messages.length === 0
                      ? 'Envía el primer mensaje, un archivo adjunto o un aviso de cita para iniciar este historial directo.'
                      : searchTokens.length > 0
                      ? `No se encontraron mensajes que coincidan con «${messageSearch.trim()}».`
                      : `No hay mensajes para «${QUICK_FILTER_LABELS[quickFilter]}» en esta conversación.`}
                  </p>
                ) : (
                  displayedMessages.map((msg) => {
                    const isMine = currentUserUid ? msg.senderId === currentUserUid : msg.senderRole === activeViewerRole;
                    const msgType: ChatMessageType = msg.messageType || 'texto';
                    const isPendingSync = Boolean(
                      (msg as ChatMessage & { pendingSync?: boolean }).pendingSync
                    );
                    const isSearchMatch =
                      searchTokens.length > 0 && matchedMessageIdSet.has(msg.id);
                    const isFocusedMatch =
                      searchTokens.length > 0 && focusedMatchMessageId === msg.id;
                    const att = attachmentsByMessageId.get(msg.id);
                    const transcriptKey = att ? JSON.stringify([att.threadId, att.id]) : '';
                    const availableTranscript = att?.transcription || requestedTranscripts[transcriptKey];
                    const linkedPacket = msg.attachmentPacketId
                      ? packets.find((p) => p.id === msg.attachmentPacketId)
                      : undefined;

                    return (
                      <div
                        key={msg.id}
                        ref={(el) => {
                          if (el) {
                            messageRefs.current.set(msg.id, el);
                          } else {
                            messageRefs.current.delete(msg.id);
                          }
                        }}
                        className={`chat-msg ${isMine ? 'chat-msg-user' : 'chat-msg-model'} ${
                          msgType === 'aviso_cita'
                            ? 'msg-kind-appt'
                            : msgType === 'seguimiento' || msgType === 'confirmacion_salud'
                            ? 'msg-kind-followup'
                            : ''
                        } ${isPendingSync ? 'chat-msg-pending-sync' : ''} ${
                          isSearchMatch ? 'chat-msg-search-match' : ''
                        } ${isFocusedMatch ? 'chat-msg-search-active' : ''}`}
                      >
                        <div className="chat-msg-meta-row">
                          <span className="chat-msg-author">
                            {isMine
                              ? 'Tú'
                              : msg.senderRole === 'vet'
                              ? `${msg.senderName} · Veterinaria`
                              : `${msg.senderName} · Propietario`}
                          </span>
                          <div className="chat-msg-badges-wrap">
                            {isPendingSync ? (
                              <span className="pending-sync-tag" title="Guardado sin conexión">
                                <Clock size={12} aria-hidden="true" />
                                Pendiente de envío
                              </span>
                            ) : null}
                            {msgType !== 'texto' ? (
                              <span className="chat-msg-kind-label">
                                {msgType === 'aviso_cita' ? (
                                  <CalendarClock size={12} aria-hidden="true" />
                                ) : msgType === 'seguimiento' || msgType === 'confirmacion_salud' ? (
                                  <HeartPulse size={12} aria-hidden="true" />
                                ) : msgType === 'nota_voz' ? (
                                  <Mic size={12} aria-hidden="true" />
                                ) : (
                                  <Paperclip size={12} aria-hidden="true" />
                                )}
                                {MESSAGE_TYPE_LABELS[msgType]}
                              </span>
                            ) : null}
                          </div>
                        </div>

                        {msg.healthStatus ? (
                          <p className="chat-health-line">
                            Estado reportado:{' '}
                            <strong>
                              {msg.healthStatus === 'estable'
                                ? 'Estable'
                                : msg.healthStatus === 'en_observacion'
                                ? 'En observación'
                                : 'Requiere atención'}
                            </strong>
                          </p>
                        ) : null}

                        <p className="chat-msg-text">{renderHighlightedText(msg.text)}</p>

                        {att ? (
                          isAudioAttachment(att) ? (
                            <div className="chat-voice-box">
                              <div className="chat-voice-meta">
                                <span className="chat-voice-title">
                                  <Mic size={14} aria-hidden="true" />
                                  Nota de voz
                                  {typeof att.durationSeconds === 'number' &&
                                  att.durationSeconds > 0
                                    ? ` · ${formatAudioDuration(att.durationSeconds)}`
                                    : ''}
                                </span>
                                {isSafeAudioDataUrl(att.fileDataUrl) ? (
                                  <a
                                    href={att.fileDataUrl}
                                    download={att.fileName}
                                    className="chat-att-download"
                                  >
                                    <Download size={14} aria-hidden="true" />
                                    Descargar
                                  </a>
                                ) : null}
                              </div>
                              {isSafeAudioDataUrl(att.fileDataUrl) ? (
                                <audio
                                  controls
                                  preload="metadata"
                                  src={att.fileDataUrl}
                                  className="chat-voice-player"
                                  aria-label={`Reproducir nota de voz ${att.fileName}`}
                                />
                              ) : (
                                <small className="muted">Audio no disponible para reproducción.</small>
                              )}
                              {availableTranscript ? (
                                <details className="chat-voice-transcript-disclosure" open={Boolean(requestedTranscripts[transcriptKey])}>
                                  <summary>
                                    <FileText size={14} aria-hidden="true" />
                                    <span className="chat-transcript-closed-label">Ver transcripción</span>
                                    <span className="chat-transcript-open-label">Ocultar transcripción</span>
                                    <ChevronDown size={13} aria-hidden="true" />
                                  </summary>
                                  <div className="chat-voice-transcript">
                                    <p>{renderHighlightedText(availableTranscript)}</p>
                                    <small>Transcripción automática; comprueba la nota de voz si tienes dudas.</small>
                                  </div>
                                </details>
                              ) : transcribingAttachmentIds[transcriptKey] ? (
                                <div className="chat-voice-transcript is-loading" role="status">
                                  <Loader2
                                    size={13}
                                    className="petbot-spin"
                                    aria-hidden="true"
                                  />
                                  <span>Transcribiendo nota de voz…</span>
                                </div>
                              ) : onTranscribeAttachment && isSafeAudioDataUrl(att.fileDataUrl) ? (
                                <div className="chat-voice-transcript-pending">
                                  {attachmentTranscriptErrors[transcriptKey] || !isOnline ? (
                                    <span role="status">
                                      {attachmentTranscriptErrors[transcriptKey] || 'Sin conexión. Podrás transcribir al reconectar.'}
                                    </span>
                                  ) : null}
                                  <button
                                    type="button"
                                    className="pp-btn alt chat-transcribe-retry-btn"
                                    disabled={!isOnline}
                                    onClick={() =>
                                      void triggerAttachmentTranscription(activeThread.id, att)
                                    }
                                  >
                                    <RotateCcw size={13} aria-hidden="true" />
                                    Transcribir audio
                                  </button>
                                </div>
                              ) : null}
                            </div>
                          ) : (
                            <div className="chat-attachment-box">
                              <FileText size={14} aria-hidden="true" />
                              <span>{att.fileName}</span>
                              {interactionActive && isSafeAttachmentDataUrl(att.fileDataUrl) ? (
                                <DocumentPreviewAction key={activeThread.id + ':' + msg.id} label="Ver adjunto"
                                  className="chat-att-download" source={att} />
                              ) : null}
                              {isSafeAttachmentDataUrl(att.fileDataUrl) ? (
                                <a
                                  href={att.fileDataUrl}
                                  download={att.fileName}
                                  className="chat-att-download"
                                >
                                  <Download size={14} aria-hidden="true" />
                                  Descargar
                                </a>
                              ) : (
                                <small className="muted">Archivo no disponible</small>
                              )}
                            </div>
                          )
                        ) : msg.attachmentTitle ? (
                          <div className="chat-attachment-box">
                            {msgType === 'nota_voz' ? (
                              <Mic size={14} aria-hidden="true" />
                            ) : (
                              <FileText size={14} aria-hidden="true" />
                            )}
                            <span>
                              {msg.attachmentTitle}
                              {linkedPacket ? ` (${linkedPacket.attachedDocumentTitles.length} docs)` : ''}
                            </span>
                          </div>
                        ) : null}
                        <span className="direct-chat-message-time">{formatMessageTime(msg)}</span>
                      </div>
                    );
                  })
                )}
                <div ref={streamEndRef} />
              </div>

              {/* Composer Controls */}
              <form className="direct-chat-composer" onSubmit={(e) => void handleComposerSubmit(e)}>
                <div className="direct-chat-composer-options" data-composer-tool={composerTool}>
                  {!inboxLayout ? <p className="chat-composer-destination">
                    <span>Para: <strong>{(activeViewerRole === 'vet' ? activeThread.ownerName : activeThread.clinicName) || 'Contacto de esta conversación'}</strong></span>
                    <span>Mascota: <strong>{activeThread.petName || 'No indicada'}</strong></span>
                  </p> : null}
                  <div className="direct-chat-mode-row" role="group" aria-label="Herramientas de mensaje">
                    <button
                      type="button"
                      className={`pp-btn ${composerMode === 'seguimiento' ? '' : 'alt'}`}
                      aria-pressed={composerMode === 'seguimiento'}
                      onClick={() => toggleComposerTool('seguimiento')}
                    >
                      <HeartPulse size={15} aria-hidden="true" />
                      Seguimiento
                    </button>
                    <button
                      type="button"
                      className={`pp-btn ${composerMode === 'aviso_cita' ? '' : 'alt'}`}
                      aria-pressed={composerMode === 'aviso_cita'}
                      onClick={() => toggleComposerTool('aviso_cita')}
                    >
                      <CalendarClock size={15} aria-hidden="true" />
                      Aviso de cita
                    </button>
                  </div>

                  {activeViewerRole !== 'vet' && composerMode === 'texto' ? (
                    <div className="care-quick-chat-chips" role="group" aria-label="Mensajes rápidos">
                      {[
                        { label: 'Confirmar cita', value: 'Hola, quiero confirmar la cita programada.' },
                        { label: 'Preparación previa', value: '¿Requiere ayuno o alguna preparación previa?' },
                        { label: 'Avisar retraso', value: 'Hola, podríamos llegar unos minutos tarde.' },
                      ].map((chip) => (
                        <button
                          key={chip.label}
                          type="button"
                          className="care-quick-chat-chip"
                          onClick={() => setText(chip.value)}
                        >
                          {chip.label}
                        </button>
                      ))}
                    </div>
                  ) : null}

                  {composerMode === 'seguimiento' ? (
                    <label className="pp-label direct-chat-follow-up-field">
                      Estado clínico de seguimiento
                      <select
                        className="pp-select"
                        value={healthStatus}
                        onChange={(e) =>
                          setHealthStatus(e.target.value as Exclude<ChatHealthStatus, ''>)
                        }
                      >
                        {HEALTH_STATUS_OPTIONS.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  {composerMode === 'aviso_cita' && threadAppointments.length === 0 ? (
                    <p className="muted direct-chat-notice-hint" role="status">
                      No hay citas para vincular en este chat. Puedes escribir un aviso manual.
                    </p>
                  ) : null}

                  {composerMode === 'aviso_cita' && threadAppointments.length > 0 ? (
                    <label className="pp-label">
                      Vincular cita activa (opcional)
                      <select
                        className="pp-select"
                        value={selectedApptNoticeId}
                        onChange={(e) => {
                          const id = e.target.value;
                          setSelectedApptNoticeId(id);
                          const appt = threadAppointments.find((a) => a.id === id);
                          if (appt && !text.trim()) {
                            setText(
                              `Aviso de cita (${appt.status}): ${appt.reason} el ${appt.requestedDate} a las ${appt.requestedTime}.`
                            );
                          }
                        }}
                      >
                        <option value="">Escribir aviso manual…</option>
                        {threadAppointments.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.requestedDate} {a.requestedTime} · {a.reason} ({a.status})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  {quickChips.length > 0 ? (
                    <button type="button" className="pp-btn alt direct-chat-compact-toggle" aria-controls={quickRepliesId} aria-expanded={compactChipsOpen} onClick={() => setCompactChipsOpen((previous) => !previous)}>
                      Respuestas rápidas <ChevronDown size={15} aria-hidden="true" />
                    </button>
                  ) : null}
                  <div id={quickRepliesId} className="direct-chat-quick-chips" hidden={!compactChipsOpen}>
                    {quickChips.map((chip, idx) => (
                      <button
                        key={idx}
                        type="button"
                        className="pp-btn alt direct-chat-chip-btn"
                        onClick={() => { setText(chip); setCompactChipsOpen(false); }}
                      >
                        {chip}
                      </button>
                    ))}
                  </div>

                  <div className="direct-chat-attach-bar">
                    {demo ? <small className="muted">En la demo, solo mensajes y fichas ficticias.</small> : null}

                    {threadPackets.length > 0 ? (
                      <select
                        className="pp-select"
                        aria-label="Adjuntar ficha médica al mensaje"
                        value={attachPacketId}
                        onChange={(e) => setAttachPacketId(e.target.value)}
                      >
                        <option value="">Opcional: adjuntar ficha clínica…</option>
                        {threadPackets.map((pkt) => (
                          <option key={pkt.id} value={pkt.id}>
                            Ficha: {pkt.reason}
                          </option>
                        ))}
                      </select>
                    ) : null}
                  </div>

                  {isRecording ? (
                    <div className="chat-voice-rec-bar" role="status" aria-live="polite">
                      <div className="chat-voice-rec-info">
                        <span className="recording-pulse-dot" aria-hidden="true" />
                        <Mic size={16} aria-hidden="true" />
                        <span>
                          Grabando nota de voz ·{' '}
                          <strong className="tabular-nums">
                            {formatAudioDuration(recordingSeconds)} /{' '}
                            {formatAudioDuration(MAX_VOICE_NOTE_SECONDS)}
                          </strong>
                        </span>
                      </div>
                      <div className="chat-voice-rec-actions">
                        <button
                          type="button"
                          className="pp-btn"
                          onClick={() => stopVoiceRecording(false)}
                        >
                          <Square size={13} aria-hidden="true" />
                          Detener y adjuntar
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          aria-label="Cancelar grabación"
                          onClick={() => stopVoiceRecording(true)}
                        >
                          <X size={14} aria-hidden="true" />
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : null}

                  {pendingFile ? (
                    <div className="chat-pending-file">
                      <div className="chat-pending-file-body">
                        <span>
                          {pendingFile.attachmentType === 'nota_voz' ? (
                            <Mic size={14} aria-hidden="true" />
                          ) : (
                            <Paperclip size={14} aria-hidden="true" />
                          )}{' '}
                          {pendingFile.attachmentType === 'nota_voz'
                            ? 'Nota de voz lista:'
                            : 'Listo para enviar:'}{' '}
                          <strong className="tabular-nums">
                            {pendingFile.attachmentType === 'nota_voz'
                              ? formatAudioDuration(pendingFile.durationSeconds || 0)
                              : pendingFile.fileName}
                          </strong>
                          {stagedAttachmentSize ? <small className="muted chat-staged-size"> · {stagedAttachmentSize}</small> : null}
                        </span>
                        {!isAudioAttachment(pendingFile) && interactionActive ? (
                          <DocumentPreviewAction label="Ver adjunto" className="chat-att-download" source={pendingFile} />
                        ) : null}
                        {pendingFile.mimeType.startsWith('image/') && isSafeAttachmentDataUrl(pendingFile.fileDataUrl) ? (
                          <img src={pendingFile.fileDataUrl} className="chat-pending-photo-preview" alt="Vista previa de la foto adjunta" />
                        ) : null}
                        {pendingFile.attachmentType === 'nota_voz' &&
                        isSafeAudioDataUrl(pendingFile.fileDataUrl) ? (
                          <>
                            <audio
                              controls
                              preload="metadata"
                              src={pendingFile.fileDataUrl}
                              className="chat-voice-player"
                              aria-label="Vista previa de nota de voz"
                            />
                            {transcribingPending ? (
                              <div className="chat-voice-transcript is-loading" role="status">
                                <Loader2
                                  size={13}
                                  className="petbot-spin"
                                  aria-hidden="true"
                                />
                                <span>Transcribiendo nota de voz automáticamente…</span>
                              </div>
                            ) : pendingFile.transcription ? (
                              <div className="chat-voice-transcript">
                                <strong>Transcripción automática</strong>
                                <p>{pendingFile.transcription}</p>
                              </div>
                            ) : pendingTranscriptError ? (
                              <div className="chat-voice-transcript-pending">
                                <span>{pendingTranscriptError}</span>
                                <button
                                  type="button"
                                  className="pp-btn alt chat-transcribe-retry-btn"
                                  onClick={() =>
                                    void runPendingVoiceTranscription(pendingFile.fileDataUrl)
                                  }
                                >
                                  <RotateCcw size={13} aria-hidden="true" />
                                  Reintentar
                                </button>
                              </div>
                            ) : null}
                          </>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        className="pp-btn alt"
                        aria-label="Quitar archivo adjunto"
                        disabled={sendingHere}
                        onClick={() => {
                          setPendingFile(null);
                          if (fileInputRef.current) fileInputRef.current.value = '';
                        }}
                      >
                        <X size={14} aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}

                  {fileError ? (
                    <p className="wizard-error" role="alert">
                      {fileError}
                    </p>
                  ) : null}

                </div>

                <div className="chat-form direct-chat-send-row">
                  <input
                    type="text"
                    className="pp-input"
                    aria-label="Escribir mensaje directo"
                    maxLength={FIELD_LIMITS.CHAT_TEXT_MAX}
                    placeholder={
                      composerMode === 'seguimiento'
                        ? 'Describe evolución, síntomas o adherencia al tratamiento…'
                        : composerMode === 'aviso_cita'
                        ? 'Escribe recordatorio, confirmación o cambio de cita…'
                        : pendingFile?.attachmentType === 'nota_voz'
                        ? 'Comentario opcional junto a la nota de voz…'
                        : 'Escribe un mensaje directo…'
                    }
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                  />
                  <div className="direct-chat-send-actions">
                    {!demo ? <>
                      <button
                        type="button"
                        className="pp-btn alt direct-chat-file-btn direct-chat-icon-btn"
                        aria-label="Adjuntar PDF o foto"
                        title="Adjuntar PDF o foto"
                        disabled={sending || isRecording || processingAudio || processingPhoto}
                        onClick={() => fileInputRef.current?.click()}
                      >
                        <Paperclip size={18} aria-hidden="true" />
                      </button>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="application/pdf,image/jpeg,image/png"
                        className="pet-photo-input-hidden"
                        hidden
                        tabIndex={-1}
                        aria-label="Adjuntar PDF o foto"
                        disabled={sending || isRecording || processingAudio || processingPhoto}
                        onChange={(e) => void handleFilePick(e)}
                      />

                      {!isRecording ? (
                        <button
                          type="button"
                          className="pp-btn alt direct-chat-voice-btn direct-chat-icon-btn"
                          aria-label={processingAudio ? 'Procesando audio' : 'Grabar nota de voz'}
                          title={processingAudio ? 'Procesando audio' : 'Grabar nota de voz'}
                          aria-pressed="false"
                          disabled={processingAudio || processingPhoto || sending}
                          onClick={() => void startVoiceRecording()}
                        >
                          {processingAudio ? <Loader2 size={18} className="petbot-spin" aria-hidden="true" /> : <Mic size={18} aria-hidden="true" />}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="pp-btn direct-chat-voice-btn direct-chat-icon-btn is-recording"
                          aria-pressed="true"
                          aria-label={`Detener grabación de voz (${formatAudioDuration(recordingSeconds)})`}
                          title="Detener grabación de voz"
                          onClick={() => stopVoiceRecording(false)}
                        >
                          <Square size={18} aria-hidden="true" />
                        </button>
                      )}
                        <button
                          type="button"
                          className="pp-btn alt direct-chat-icon-btn direct-chat-camera-btn"
                          aria-label="Tomar foto"
                          title="Tomar foto"
                          disabled={sending || isRecording || processingAudio || processingPhoto}
                          onClick={openPhotoCapture}
                        >
                          {processingPhoto ? <Loader2 size={18} className="petbot-spin" aria-hidden="true" /> : <Camera size={18} aria-hidden="true" />}
                        </button>
                        <input
                          ref={cameraInputRef}
                          type="file"
                          accept="image/*"
                          capture="environment"
                          hidden
                          tabIndex={-1}
                          data-testid="direct-chat-camera-input"
                          aria-label="Captura de foto para el chat"
                          onChange={event => void handleCameraPhoto(event)}
                        />
                    </> : null}
                    <button
                      type="submit"
                      className="pp-btn"
                      disabled={
                        sending || isRecording || processingAudio || processingPhoto || (!text.trim() && !pendingFile)
                      }
                    >
                      <Send size={15} aria-hidden="true" />
                      {sendingHere ? 'Procesando…' : 'Enviar'}
                    </button>
                  </div>
                </div>
              <span className="chat-send-state" role="status">{sendingHere ? 'Procesando el envío…' : ''}</span>
              </form>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
