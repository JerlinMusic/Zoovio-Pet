import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  FileText,
  HeartPulse,
  MessageSquare,
  Plus,
  Search,
  Send,
  ShieldCheck,
  X,
} from 'lucide-react';
import {
  FIELD_LIMITS,
  type ChatHealthStatus,
  type ChatMessage,
  type ChatMessageType,
  type ChatThread,
  type Clinic,
  type PortalMode,
  type SharedPacket,
} from '../types/zoovioPet';

interface RealTimeChatPanelProps {
  viewerRole: PortalMode;
  threads: ChatThread[];
  selectedThreadId: string | null;
  onSelectThread: (threadId: string) => void;
  messages: ChatMessage[];
  packets: SharedPacket[];
  onViewPacket: (packet: SharedPacket) => void;
  onSendMessage: (params: {
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
    attachmentPacketId?: string;
  }) => Promise<void>;
  sending: boolean;
  clinics?: Clinic[];
  activePetName?: string;
  onStartChatWithClinic?: (clinic: Clinic) => Promise<void>;
  quickTemplates?: string[];
}

const HEALTH_STATUS_META: Record<
  Exclude<ChatHealthStatus, ''>,
  {
    label: string;
    shortDesc: string;
    cardClass: string;
    textClass: string;
    icon: React.ComponentType<{ className?: string }>;
  }
> = {
  estable: {
    label: 'Estable',
    shortDesc: 'Evolución favorable o sin síntomas nuevos',
    cardClass: 'bg-emerald-50 border-emerald-200 text-emerald-950',
    textClass: 'text-emerald-700',
    icon: ShieldCheck,
  },
  en_observacion: {
    label: 'En observación',
    shortDesc: 'Seguimiento en casa o síntomas leves',
    cardClass: 'bg-amber-50 border-amber-200 text-amber-950',
    textClass: 'text-amber-700',
    icon: HeartPulse,
  },
  requiere_atencion: {
    label: 'Requiere atención',
    shortDesc: 'Valoración clínica o revisión prioritaria',
    cardClass: 'bg-red-50 border-red-200 text-red-950',
    textClass: 'text-red-700',
    icon: AlertTriangle,
  },
};

const OWNER_QUICK_REPLIES = [
  'Confirmo que sigue estable y tomando su medicación sin novedad.',
  'Presenta mejoría desde la última indicación, gracias.',
  '¿Podrían confirmarme si necesitamos algún examen antes de la cita?',
];

function formatChatTime(ts?: { toDate?: () => Date } | null): string {
  const date = ts?.toDate?.();
  if (!date) return 'Ahora';
  return new Intl.DateTimeFormat('es-CO', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}

function formatThreadTime(ts?: { toDate?: () => Date } | null): string {
  const date = ts?.toDate?.();
  if (!date) return '';
  const now = new Date();
  const sameDay =
    date.getFullYear() === now.getFullYear() &&
    date.getMonth() === now.getMonth() &&
    date.getDate() === now.getDate();
  if (sameDay) {
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  }
  return new Intl.DateTimeFormat('es-CO', {
    day: '2-digit',
    month: 'short',
  }).format(date);
}

export function RealTimeChatPanel({
  viewerRole,
  threads,
  selectedThreadId,
  onSelectThread,
  messages,
  packets,
  onViewPacket,
  onSendMessage,
  sending,
  clinics = [],
  activePetName,
  onStartChatWithClinic,
  quickTemplates,
}: RealTimeChatPanelProps) {
  const [threadSearch, setThreadSearch] = useState('');
  const [newClinicId, setNewClinicId] = useState('');
  const [chatInput, setChatInput] = useState('');
  const [attachPacketId, setAttachPacketId] = useState('');

  // Health status confirmation composer state
  const [healthComposerOpen, setHealthComposerOpen] = useState(false);
  const [selectedHealthStatus, setSelectedHealthStatus] =
    useState<Exclude<ChatHealthStatus, ''>>('estable');
  const [healthNote, setHealthNote] = useState('');

  const messagesEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (clinics.length > 0 && !newClinicId) {
      setNewClinicId(clinics[0].id);
    }
  }, [clinics, newClinicId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const filteredThreads = useMemo(() => {
    const q = threadSearch.trim().toLowerCase();
    if (!q) return threads;
    return threads.filter(
      (t) =>
        t.petName.toLowerCase().includes(q) ||
        t.clinicName.toLowerCase().includes(q) ||
        t.ownerName.toLowerCase().includes(q) ||
        t.lastMessage.toLowerCase().includes(q)
    );
  }, [threads, threadSearch]);

  const latestHealthConfirmation = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.messageType === 'confirmacion_salud' && m.healthStatus) {
        return m;
      }
    }
    return null;
  }, [messages]);

  const threadPackets = useMemo(() => {
    if (!activeThread) return [];
    return packets.filter((p) => p.petId === activeThread.petId);
  }, [packets, activeThread]);

  // Smooth auto-scroll on new real-time messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, selectedThreadId]);

  const handleSubmitText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !chatInput.trim() || sending) return;
    const text = chatInput.trim();
    const packetId = attachPacketId;
    setChatInput('');
    setAttachPacketId('');
    await onSendMessage({
      text,
      messageType: 'texto',
      healthStatus: '',
      attachmentPacketId: packetId || undefined,
    });
  };

  const handleSubmitHealthStatus = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || sending) return;
    const meta = HEALTH_STATUS_META[selectedHealthStatus];
    const detail =
      healthNote.trim() ||
      (viewerRole === 'vet'
        ? `Confirmación clínica: ${activeThread.petName} se encuentra ${meta.label.toLowerCase()}.`
        : `Confirmación del tutor: ${activeThread.petName} se encuentra ${meta.label.toLowerCase()}.`);
    await onSendMessage({
      text: detail,
      messageType: 'confirmacion_salud',
      healthStatus: selectedHealthStatus,
    });
    setHealthNote('');
    setHealthComposerOpen(false);
  };

  const handleQuickAcknowledgeHealth = async (sourceMsg: ChatMessage) => {
    if (!activeThread || sending || !sourceMsg.healthStatus) return;
    const status = sourceMsg.healthStatus;
    const meta = HEALTH_STATUS_META[status];
    await onSendMessage({
      text:
        viewerRole === 'owner'
          ? `Confirmo el estado de salud de ${activeThread.petName}: ${meta.label}.`
          : `Confirmación recibida por la clínica (${meta.label}) para el seguimiento de ${activeThread.petName}.`,
      messageType: 'confirmacion_salud',
      healthStatus: status,
    });
  };

  const templates = viewerRole === 'vet' ? quickTemplates || [] : OWNER_QUICK_REPLIES;

  return (
    <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 min-h-[600px]">
      {/* Left Pane: Real-time Conversations */}
      <div className="lg:col-span-4 border-b lg:border-b-0 lg:border-r border-slate-200 flex flex-col">
        <div className="p-4 border-b border-slate-100 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-lg font-bold text-slate-900">
              {viewerRole === 'vet'
                ? `Mensajes de familias (${threads.length})`
                : `Conversaciones (${threads.length})`}
            </h3>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={threadSearch}
              onChange={(e) => setThreadSearch(e.target.value)}
              placeholder={
                viewerRole === 'vet'
                  ? 'Buscar mascota o tutor...'
                  : 'Buscar mascota o clínica...'
              }
              aria-label="Buscar conversaciones"
              className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          {viewerRole === 'owner' && onStartChatWithClinic && clinics.length > 0 ? (
            <div className="flex items-center gap-2">
              <select
                aria-label="Elegir clínica para iniciar conversación"
                value={newClinicId}
                onChange={(e) => setNewClinicId(e.target.value)}
                className="flex-1 min-w-0 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800"
              >
                {clinics.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  const target = clinics.find((c) => c.id === newClinicId) || clinics[0];
                  if (target) void onStartChatWithClinic(target);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 min-h-[38px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                Chat{activePetName ? ` · ${activePetName}` : ''}
              </button>
            </div>
          ) : null}
        </div>

        <div className="p-3 space-y-1.5 overflow-y-auto max-h-[300px] lg:max-h-[500px] flex-1">
          {filteredThreads.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-6">
              {threads.length === 0
                ? 'No hay conversaciones activas todavía.'
                : 'No hay conversaciones que coincidan con tu búsqueda.'}
            </p>
          ) : (
            filteredThreads.map((thr) => {
              const selected = thr.id === selectedThreadId;
              const lastRoleLabel =
                thr.lastSenderRole === viewerRole
                  ? 'Tú'
                  : thr.lastSenderRole === 'vet'
                  ? 'Clínica'
                  : 'Tutor';
              return (
                <button
                  key={thr.id}
                  type="button"
                  onClick={() => onSelectThread(thr.id)}
                  className={`w-full text-left p-3 rounded-xl border transition-colors space-y-1 ${
                    selected
                      ? 'bg-teal-50 border-teal-700/40'
                      : 'bg-white border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900 truncate">
                      {thr.petName} ·{' '}
                      {viewerRole === 'vet' ? thr.ownerName : thr.clinicName}
                    </p>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {formatThreadTime(thr.lastMessageAt)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 truncate">
                    <span className="font-medium text-slate-700">{lastRoleLabel}:</span>{' '}
                    {thr.lastMessage}
                  </p>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right Pane: Real-time Message Feed + Health Status Confirmation */}
      <div className="lg:col-span-8 flex flex-col min-h-[540px]">
        {!activeThread ? (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
            <MessageSquare className="w-8 h-8 text-teal-700" />
            <div className="space-y-1">
              <p className="text-sm font-semibold text-slate-900">
                Selecciona o inicia una conversación en tiempo real
              </p>
              <p className="text-xs text-slate-500 max-w-sm">
                Intercambia mensajes directos, comparte fichas médicas y confirma el estado de salud
                de tu mascota al instante.
              </p>
            </div>
          </div>
        ) : (
          <>
            {/* Conversation Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white">
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm sm:text-base font-semibold text-slate-900 truncate">
                  {activeThread.petName} ·{' '}
                  {viewerRole === 'vet'
                    ? `Tutor: ${activeThread.ownerName}`
                    : activeThread.clinicName}
                </p>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  {latestHealthConfirmation?.healthStatus ? (
                    <>
                      <span
                        className={`font-semibold ${
                          HEALTH_STATUS_META[latestHealthConfirmation.healthStatus].textClass
                        }`}
                      >
                        Estado actual:{' '}
                        {HEALTH_STATUS_META[latestHealthConfirmation.healthStatus].label}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="truncate">
                        Confirmado por {latestHealthConfirmation.senderName} (
                        {formatChatTime(latestHealthConfirmation.createdAt)})
                      </span>
                    </>
                  ) : (
                    <span>Canal directo en tiempo real · Sin confirmación de estado reciente</span>
                  )}
                </div>
              </div>

              <button
                type="button"
                onClick={() => setHealthComposerOpen((prev) => !prev)}
                className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  healthComposerOpen
                    ? 'bg-teal-700 text-white border-teal-700'
                    : 'bg-teal-50 text-teal-800 border-teal-700/30 hover:bg-teal-100/70'
                }`}
              >
                <HeartPulse className="w-4 h-4" />
                Confirmar estado de salud
              </button>
            </div>

            {/* Inline Health Status Confirmation Composer */}
            {healthComposerOpen ? (
              <form
                onSubmit={handleSubmitHealthStatus}
                className="p-4 border-b border-slate-200 bg-slate-50 space-y-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-900">
                    Enviar confirmación de estado de salud para {activeThread.petName}
                  </p>
                  <button
                    type="button"
                    onClick={() => setHealthComposerOpen(false)}
                    aria-label="Cerrar confirmación de estado"
                    className="p-1 rounded-lg text-slate-500 hover:bg-slate-200/70"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {(['estable', 'en_observacion', 'requiere_atencion'] as const).map((statusKey) => {
                    const meta = HEALTH_STATUS_META[statusKey];
                    const Icon = meta.icon;
                    const active = selectedHealthStatus === statusKey;
                    return (
                      <button
                        key={statusKey}
                        type="button"
                        onClick={() => setSelectedHealthStatus(statusKey)}
                        className={`text-left p-2.5 rounded-xl border transition-colors ${
                          active
                            ? `${meta.cardClass} ring-2 ring-teal-700/30`
                            : 'bg-white border-slate-200 hover:bg-slate-100/60'
                        }`}
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold">
                          <Icon className={`w-3.5 h-3.5 ${meta.textClass}`} />
                          <span>{meta.label}</span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">
                          {meta.shortDesc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <input
                    type="text"
                    maxLength={FIELD_LIMITS.CHAT_TEXT_MAX}
                    value={healthNote}
                    onChange={(e) => setHealthNote(e.target.value)}
                    placeholder={
                      viewerRole === 'vet'
                        ? 'Observación clínica breve (ej. Piel desinflamada, continuar dieta)...'
                        : 'Cómo lo ves en casa (ej. Sin picazón hoy, buen apetito)...'
                    }
                    className="flex-1 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                  />
                  <button
                    type="submit"
                    disabled={sending}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[42px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap shrink-0"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    Enviar confirmación
                  </button>
                </div>
              </form>
            ) : null}

            {/* Live Messages Stream */}
            <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[380px] bg-slate-50">
              {messages.length === 0 ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Escribe el primer mensaje o envía una confirmación del estado de salud de{' '}
                  {activeThread.petName}.
                </p>
              ) : (
                messages.map((msg) => {
                  const isMine = msg.senderRole === viewerRole;
                  const pkt = msg.attachmentPacketId
                    ? packets.find((p) => p.id === msg.attachmentPacketId)
                    : null;
                  const timeLabel = formatChatTime(msg.createdAt);

                  if (msg.messageType === 'confirmacion_salud' && msg.healthStatus) {
                    const meta = HEALTH_STATUS_META[msg.healthStatus];
                    const Icon = meta.icon;
                    return (
                      <div
                        key={msg.id}
                        className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                      >
                        <span className="text-[11px] text-slate-500 mb-1 px-1 tabular-nums">
                          {isMine
                            ? 'Tú'
                            : msg.senderRole === 'vet'
                            ? `${msg.senderName} · Veterinaria`
                            : `${msg.senderName} · Tutor`}{' '}
                          · {timeLabel}
                        </span>
                        <div
                          className={`max-w-[90%] sm:max-w-[80%] rounded-2xl border p-3.5 space-y-2 ${meta.cardClass}`}
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 text-xs font-semibold">
                              <Icon className={`w-4 h-4 shrink-0 ${meta.textClass}`} />
                              <span>Confirmación de estado de salud · {meta.label}</span>
                            </div>
                          </div>
                          <p className="text-sm leading-relaxed">{msg.text}</p>
                          {!isMine ? (
                            <div className="pt-1">
                              <button
                                type="button"
                                disabled={sending}
                                onClick={() => void handleQuickAcknowledgeHealth(msg)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-60"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5 text-teal-700" />
                                Confirmar recibido
                              </button>
                            </div>
                          ) : null}
                        </div>
                      </div>
                    );
                  }

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                    >
                      <span className="text-[11px] text-slate-500 mb-1 px-1 tabular-nums">
                        {isMine
                          ? 'Tú'
                          : msg.senderRole === 'vet'
                          ? `${msg.senderName} · Veterinaria`
                          : `${msg.senderName} · Tutor`}{' '}
                        · {timeLabel}
                      </span>
                      <div
                        className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                          isMine
                            ? 'bg-teal-700 text-white'
                            : 'bg-white border border-slate-200 text-slate-800'
                        }`}
                      >
                        <p>{msg.text}</p>
                        {msg.attachmentTitle ? (
                          <button
                            type="button"
                            onClick={() => pkt && onViewPacket(pkt)}
                            className={`mt-2 inline-flex items-center gap-1.5 text-xs underline ${
                              isMine ? 'text-teal-100' : 'text-teal-700'
                            }`}
                          >
                            {pkt ? <Eye className="w-3.5 h-3.5" /> : <FileText className="w-3.5 h-3.5" />}
                            {msg.attachmentTitle}
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Composer Bar */}
            <div className="p-3.5 border-t border-slate-200 bg-white space-y-2.5">
              {templates.length > 0 ? (
                <div className="flex items-center gap-2 overflow-x-auto pb-1">
                  {templates.map((tpl, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => setChatInput(tpl)}
                      className="px-3 py-1.5 rounded-lg border border-slate-200 bg-slate-50 text-xs text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      {viewerRole === 'vet' ? `Plantilla ${idx + 1}` : tpl}
                    </button>
                  ))}
                </div>
              ) : null}

              {viewerRole === 'owner' && threadPackets.length > 0 ? (
                <select
                  aria-label="Adjuntar ficha preparada al mensaje"
                  value={attachPacketId}
                  onChange={(e) => setAttachPacketId(e.target.value)}
                  className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-700"
                >
                  <option value="">Enviar solo mensaje de texto</option>
                  {threadPackets.map((p) => (
                    <option key={p.id} value={p.id}>
                      Adjuntar ficha: {p.reason}
                    </option>
                  ))}
                </select>
              ) : null}

              <form onSubmit={handleSubmitText} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={FIELD_LIMITS.CHAT_TEXT_MAX}
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder={
                    viewerRole === 'vet'
                      ? 'Escribe indicaciones de preparación o seguimiento...'
                      : 'Escribe a la clínica o confirma cómo sigue tu mascota...'
                  }
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
                <button
                  type="submit"
                  disabled={sending || !chatInput.trim()}
                  className="min-w-[44px] min-h-[44px] px-4 rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-60 inline-flex items-center justify-center gap-1.5 shrink-0"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
