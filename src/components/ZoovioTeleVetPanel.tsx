import './zoovio-intelligence.css';
import React, { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ClipboardList,
  Copy,
  FileText,
  MessageSquare,
  Send,
  ShieldAlert,
  Trash2,
  Video,
} from 'lucide-react';
import {
  acknowledgeTeleVetSession,
  addTeleVetFollowUpNote,
  buildDefaultTeleVetRoomUrl,
  deleteTeleVetSession,
  formatTeleVetSummaryText,
  isSafeHttpsUrl,
  loadSharedTeleVetSessions,
  saveSharedTeleVetSessions,
  TELEVET_EVOLUTION_LABELS,
  TELEVET_POSTOP_LABELS,
  TELEVET_SHARED_EVENT,
  TELEVET_STATUS_LABELS,
  toggleTeleVetPostOpCheck,
  updateTeleVetSessionStatus,
  upsertTeleVetSession,
  type TeleVetEvolution,
  type TeleVetPostOpChecks,
  type TeleVetRole,
  type TeleVetSessionRecord,
  type TeleVetSessionStatus,
} from '../lib/televetStore';
import type { SharedPacket } from '../types/zoovioPet';

interface ZoovioTeleVetPanelProps {
  role: TeleVetRole;
  petId: string;
  scopeKey: string;
  petName: string;
  clinicId?: string;
  clinicName?: string;
  authorLabel?: string;
  packets?: SharedPacket[];
  onOpenChat?: () => void;
  onBookInPerson?: () => void;
}

type SessionFilter = 'todas' | 'activas' | 'completadas' | 'requiere_presencial';

export const ZoovioTeleVetPanel: React.FC<ZoovioTeleVetPanelProps> = ({
  role,
  petId,
  scopeKey,
  petName,
  clinicId,
  clinicName,
  authorLabel,
  packets = [],
  onOpenChat,
  onBookInPerson,
}) => {
  const effectivePetId = petId || scopeKey;
  const resolvedAuthorLabel =
    authorLabel?.trim() || (role === 'vet' ? clinicName || 'Clínica' : 'Tutor');

  const [sessions, setSessions] = useState<TeleVetSessionRecord[]>(() =>
    loadSharedTeleVetSessions(effectivePetId, { petName, legacyScopeKey: scopeKey })
  );
  const [filter, setFilter] = useState<SessionFilter>('todas');
  const [meetingUrl, setMeetingUrl] = useState(() => buildDefaultTeleVetRoomUrl(effectivePetId));
  const [evolution, setEvolution] = useState<TeleVetEvolution>('estable');
  const [followUpDate, setFollowUpDate] = useState('');
  const [sharedDocumentLabel, setSharedDocumentLabel] = useState('');
  const [recommendations, setRecommendations] = useState('');
  const [postOpChecks, setPostOpChecks] = useState<TeleVetPostOpChecks>({
    herida: false,
    apetito: true,
    dolorControlado: true,
    medicacionAlDia: true,
  });
  const [replyDraftById, setReplyDraftById] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    const refresh = () => {
      setSessions(
        loadSharedTeleVetSessions(effectivePetId, { petName, legacyScopeKey: scopeKey })
      );
    };
    refresh();
    setMeetingUrl(buildDefaultTeleVetRoomUrl(effectivePetId));
    setNotice('');
    setError('');

    const onCustomSync = (event: Event) => {
      const detail = (event as CustomEvent<{ petId?: string }>).detail;
      if (!detail?.petId || detail.petId === effectivePetId) {
        refresh();
      }
    };
    const onStorageSync = (event: StorageEvent) => {
      if (!event.key || event.key.includes('zoovio.televet')) {
        refresh();
      }
    };

    window.addEventListener(TELEVET_SHARED_EVENT, onCustomSync);
    window.addEventListener('storage', onStorageSync);
    return () => {
      window.removeEventListener(TELEVET_SHARED_EVENT, onCustomSync);
      window.removeEventListener('storage', onStorageSync);
    };
  }, [effectivePetId, petName, scopeKey]);

  const commitSessions = (next: TeleVetSessionRecord[], message?: string) => {
    setSessions(next);
    saveSharedTeleVetSessions(effectivePetId, next);
    if (message) setNotice(message);
  };

  const unreadCount = useMemo(
    () =>
      sessions.filter((session) =>
        role === 'vet' ? !session.acknowledgedByVet : !session.acknowledgedByOwner
      ).length,
    [sessions, role]
  );

  const visibleSessions = useMemo(() => {
    if (filter === 'todas') return sessions;
    if (filter === 'activas') {
      return sessions.filter((s) => s.status === 'programada' || s.status === 'en_curso');
    }
    return sessions.filter((s) => s.status === filter);
  }, [sessions, filter]);

  const handleSaveSession = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedUrl = meetingUrl.trim();
    if (trimmedUrl && !isSafeHttpsUrl(trimmedUrl)) {
      setError('Usa un enlace seguro que empiece por https:// para la videoconsulta.');
      return;
    }
    setError('');
    const nowIso = new Date().toISOString();
    const initialStatus: TeleVetSessionStatus =
      evolution === 'requiere_revision' ? 'requiere_presencial' : 'programada';
    const record: TeleVetSessionRecord = {
      id: `tv_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      petId: effectivePetId,
      petName,
      clinicId,
      clinicName,
      createdAt: nowIso.slice(0, 10),
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      authorRole: role,
      authorLabel: resolvedAuthorLabel,
      status: initialStatus,
      meetingUrl: trimmedUrl || buildDefaultTeleVetRoomUrl(effectivePetId),
      evolution,
      postOpChecks: { ...postOpChecks },
      sharedDocumentLabel: sharedDocumentLabel.trim(),
      recommendations: recommendations.trim().slice(0, 600),
      followUpDate: followUpDate || undefined,
      acknowledgedByOwner: role === 'owner',
      acknowledgedByVet: role === 'vet',
      followUpNotes: [],
    };
    const next = upsertTeleVetSession(sessions, record);
    commitSessions(
      next,
      'Registro TeleVet guardado y sincronizado entre Tutor y Clínica en este dispositivo.'
    );
    setRecommendations('');
    setFollowUpDate('');
  };

  const handleInlineStatus = (sessionId: string, nextStatus: TeleVetSessionStatus) => {
    const next = updateTeleVetSessionStatus(sessions, sessionId, nextStatus, role);
    commitSessions(next, `Estado actualizado a "${TELEVET_STATUS_LABELS[nextStatus]}".`);
  };

  const handleAcknowledge = (sessionId: string) => {
    const next = acknowledgeTeleVetSession(sessions, sessionId, role);
    commitSessions(next, 'Lectura confirmada en este dispositivo.');
  };

  const handleInlineCheckToggle = (
    sessionId: string,
    key: keyof TeleVetPostOpChecks
  ) => {
    const next = toggleTeleVetPostOpCheck(sessions, sessionId, key);
    commitSessions(next);
  };

  const handleReplySubmit = (sessionId: string) => {
    const draft = (replyDraftById[sessionId] || '').trim();
    if (!draft) return;
    const next = addTeleVetFollowUpNote(sessions, sessionId, {
      authorRole: role,
      authorLabel: resolvedAuthorLabel,
      text: draft,
    });
    setReplyDraftById((prev) => ({ ...prev, [sessionId]: '' }));
    commitSessions(next, 'Nota de seguimiento agregada.');
  };

  const handleDeleteSession = (sessionId: string) => {
    const next = deleteTeleVetSession(sessions, sessionId);
    commitSessions(next, 'Registro TeleVet eliminado de este dispositivo.');
  };

  const handleCopySummary = async (session: TeleVetSessionRecord) => {
    const text = formatTeleVetSummaryText(session);
    try {
      await navigator.clipboard.writeText(text);
      setNotice('Resumen TeleVet copiado al portapapeles.');
    } catch {
      setError('No fue posible copiar el resumen en este navegador.');
    }
  };

  return (
    <section className="card zi-panel zi-televet-panel" aria-labelledby="zoovioTeleVetTitle">
      <div className="zi-header-bar">
        <div>
          <span className="zi-eyebrow">Zoovio TeleVet · Sincronización local Tutor ↔ Clínica</span>
          <h3 id="zoovioTeleVetTitle">
            <Video size={17} aria-hidden="true" /> Teleconsulta y seguimiento · {petName}
          </h3>
        </div>
        <div className="zi-televet-header-actions">
          {unreadCount > 0 ? (
            <span className="zi-confidence-chip is-media tabular-nums">
              {unreadCount} sin confirmar lectura
            </span>
          ) : null}
          {isSafeHttpsUrl(meetingUrl) ? (
            <a
              href={meetingUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="pp-btn"
            >
              <Video size={15} aria-hidden="true" />
              Abrir videoconsulta
            </a>
          ) : null}
        </div>
      </div>

      <p className="zi-disclaimer" role="note">
        El seguimiento remoto acompaña controles, evolución posoperatoria y revisión de documentos{clinicName ? ` con ${clinicName}` : ''}. Las sesiones se comparten en tiempo real entre Tutor y Clínica en este dispositivo (almacenamiento local) y no sustituyen una consulta presencial en urgencias o cuando se requiera examen físico.
      </p>

      <form className="zi-panel" onSubmit={handleSaveSession}>
        <div className="zi-form-grid">
          <label className="pp-label">
            Enlace seguro de videoconsulta (HTTPS)
            <input
              type="url"
              className="pp-input"
              value={meetingUrl}
              onChange={(e) => setMeetingUrl(e.target.value)}
              placeholder="https://meet.jit.si/..."
            />
          </label>
          <label className="pp-label">
            Evaluación de evolución
            <select
              className="pp-select"
              value={evolution}
              onChange={(e) => setEvolution(e.target.value as TeleVetEvolution)}
            >
              <option value="mejorando">Mejorando</option>
              <option value="estable">Estable</option>
              <option value="requiere_revision">Requiere revisión presencial</option>
            </select>
          </label>
          <label className="pp-label">
            Próximo control sugerido
            <input
              type="date"
              className="pp-input"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </label>
          <label className="pp-label">
            Documento o ficha compartida
            {packets.length > 0 ? (
              <select
                className="pp-select"
                value={sharedDocumentLabel}
                onChange={(e) => setSharedDocumentLabel(e.target.value)}
              >
                <option value="">Sin documento adjunto</option>
                {packets.map((pkt) => (
                  <option key={pkt.id} value={`${pkt.reason} (${pkt.clinicName})`}>
                    {pkt.reason} ({pkt.clinicName})
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="text"
                className="pp-input"
                maxLength={140}
                value={sharedDocumentLabel}
                onChange={(e) => setSharedDocumentLabel(e.target.value)}
                placeholder="Ej. Foto de herida o resultado PDF"
              />
            )}
          </label>
        </div>

        <div className="zi-checklist" role="group" aria-label="Seguimiento posoperatorio">
          {TELEVET_POSTOP_LABELS.map((item) => (
            <label key={item.key} className="zi-check-item">
              <input
                type="checkbox"
                checked={postOpChecks[item.key]}
                onChange={(e) =>
                  setPostOpChecks((prev) => ({ ...prev, [item.key]: e.target.checked }))
                }
              />
              {item.label}
            </label>
          ))}
        </div>

        <label className="pp-label">
          {role === 'vet' ? 'Recomendaciones clínicas y próximos pasos' : 'Notas o preguntas para la clínica'}
          <textarea
            className="pp-textarea"
            maxLength={600}
            value={recommendations}
            onChange={(e) => setRecommendations(e.target.value)}
            placeholder="Registra indicaciones de reposo, signos de alarma o dudas para el control…"
          />
        </label>

        {error ? <p className="wizard-error" role="alert">{error}</p> : null}
        {notice ? (
          <p className="quick-summary-status" role="status">
            <CheckCircle2 size={14} aria-hidden="true" /> {notice}
          </p>
        ) : null}

        <div className="zi-action-row">
          <button type="submit" className="pp-btn alt">
            <ClipboardList size={15} aria-hidden="true" />
            Guardar registro TeleVet
          </button>
          {onOpenChat ? (
            <button type="button" className="pp-btn alt" onClick={onOpenChat}>
              <MessageSquare size={15} aria-hidden="true" />
              Ir al chat directo
            </button>
          ) : null}
          {onBookInPerson ? (
            <button type="button" className="pp-btn alt" onClick={onBookInPerson}>
              Agendar cita presencial
            </button>
          ) : null}
        </div>
      </form>

      <div className="zi-panel" role="region" aria-label="Historial compartido de seguimiento TeleVet">
        <div className="zi-chart-toolbar">
          <h4 style={{ margin: 0, fontSize: '0.9rem' }}>
            Sesiones compartidas ({sessions.length})
          </h4>
          <div className="zi-segmented" role="group" aria-label="Filtrar sesiones TeleVet">
            {([
              { id: 'todas', label: 'Todas' },
              { id: 'activas', label: 'Activas' },
              { id: 'completadas', label: 'Completadas' },
              { id: 'requiere_presencial', label: 'Presencial' },
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                className={`zi-seg-btn${filter === tab.id ? ' is-active' : ''}`}
                aria-pressed={filter === tab.id}
                onClick={() => setFilter(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visibleSessions.length === 0 ? (
          <p className="muted" style={{ margin: 0, fontSize: '0.84rem' }}>
            No hay sesiones TeleVet en este filtro. Cada registro guardado aquí se refleja para Tutor y Clínica en este dispositivo.
          </p>
        ) : (
          <div className="zi-alert-list">
            {visibleSessions.map((session) => {
              const needsAck =
                role === 'vet' ? !session.acknowledgedByVet : !session.acknowledgedByOwner;
              const isEscalated =
                session.status === 'requiere_presencial' ||
                session.evolution === 'requiere_revision';

              return (
                <article
                  key={session.id}
                  className={`zi-alert-card zi-televet-card${isEscalated ? ' is-alta' : ''}`}
                >
                  <div className="zi-alert-top">
                    <div className="zi-televet-card-title">
                      <strong>
                        <FileText size={14} aria-hidden="true" /> {session.createdAt} ·{' '}
                        {TELEVET_EVOLUTION_LABELS[session.evolution]}
                      </strong>
                      <small className="muted">
                        Registrado por {session.authorLabel}
                        {session.clinicName ? ` · ${session.clinicName}` : ''}
                        {session.followUpDate ? ` · Control: ${session.followUpDate}` : ''}
                      </small>
                    </div>
                    <div className="zi-tag-row">
                      <span className={`zi-confidence-chip${isEscalated ? ' is-media' : ''}`}>
                        {TELEVET_STATUS_LABELS[session.status]}
                      </span>
                      {session.sharedDocumentLabel ? (
                        <span className="zi-confidence-chip">{session.sharedDocumentLabel}</span>
                      ) : null}
                    </div>
                  </div>

                  <div className="zi-tag-row" aria-label="Estado de lectura">
                    <span className="zi-factor-tag is-met">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Tutor: {session.acknowledgedByOwner ? 'Leído' : 'Pendiente'}
                    </span>
                    <span className="zi-factor-tag is-met">
                      <CheckCircle2 size={12} aria-hidden="true" />
                      Clínica: {session.acknowledgedByVet ? 'Leído' : 'Pendiente'}
                    </span>
                  </div>

                  {session.recommendations ? (
                    <p style={{ margin: 0, fontSize: '0.84rem' }}>{session.recommendations}</p>
                  ) : null}

                  <div className="zi-checklist zi-checklist--compact" role="group" aria-label="Actualizar control posoperatorio">
                    {TELEVET_POSTOP_LABELS.map((item) => (
                      <label key={item.key} className="zi-check-item">
                        <input
                          type="checkbox"
                          checked={session.postOpChecks[item.key]}
                          onChange={() => handleInlineCheckToggle(session.id, item.key)}
                        />
                        {item.label}
                      </label>
                    ))}
                  </div>

                  {/* One-click inline actions */}
                  <div className="zi-inline-actions">
                    {needsAck ? (
                      <button
                        type="button"
                        className="pp-btn"
                        onClick={() => handleAcknowledge(session.id)}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Confirmar lectura
                      </button>
                    ) : null}
                    {session.status !== 'en_curso' && session.status !== 'completada' ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => handleInlineStatus(session.id, 'en_curso')}
                      >
                        <Video size={14} aria-hidden="true" />
                        Iniciar sala
                      </button>
                    ) : null}
                    {session.status !== 'completada' ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => handleInlineStatus(session.id, 'completada')}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        Completar
                      </button>
                    ) : null}
                    {session.status !== 'requiere_presencial' ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => handleInlineStatus(session.id, 'requiere_presencial')}
                      >
                        <ShieldAlert size={14} aria-hidden="true" />
                        Pedir revisión presencial
                      </button>
                    ) : null}
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void handleCopySummary(session)}
                    >
                      <Copy size={14} aria-hidden="true" />
                      Copiar resumen
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt"
                      aria-label={`Eliminar registro TeleVet del ${session.createdAt}`}
                      onClick={() => handleDeleteSession(session.id)}
                    >
                      <Trash2 size={14} aria-hidden="true" />
                      Eliminar
                    </button>
                  </div>

                  {/* Shared inline follow-up notes */}
                  {session.followUpNotes.length > 0 ? (
                    <div className="zi-note-thread" aria-label="Notas de seguimiento">
                      {session.followUpNotes.map((note) => (
                        <div key={note.id} className="zi-note-bubble">
                          <strong>{note.authorLabel}</strong>
                          <span>{note.text}</span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <form
                    className="zi-inline-reply"
                    onSubmit={(e) => {
                      e.preventDefault();
                      handleReplySubmit(session.id);
                    }}
                  >
                    <input
                      type="text"
                      className="pp-input"
                      maxLength={400}
                      value={replyDraftById[session.id] || ''}
                      onChange={(e) =>
                        setReplyDraftById((prev) => ({
                          ...prev,
                          [session.id]: e.target.value,
                        }))
                      }
                      placeholder={
                        role === 'vet'
                          ? 'Responder con indicación rápida…'
                          : 'Agregar actualización para la clínica…'
                      }
                    />
                    <button type="submit" className="pp-btn alt">
                      <Send size={14} aria-hidden="true" />
                      Enviar nota
                    </button>
                  </form>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
};
