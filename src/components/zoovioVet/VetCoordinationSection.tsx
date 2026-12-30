import React from 'react';
import { CalendarCheck2, CheckCircle2, FileText } from 'lucide-react';
import { DirectChatSection } from '../DirectChatSection';
import type { VetWorkspaceSharedProps } from './vetWorkspaceTypes';

export const VetCoordinationSection: React.FC<VetWorkspaceSharedProps> = ({
  appointments,
  packets,
  onMarkPacketReviewed,
  onStatusFeedback,
}) => {
  const pendingFollowUps = appointments.filter(
    (a) => a.status === 'confirmada' || a.status === 'solicitada'
  );

  return (
    <div className="zv-vet-stack">
      <div className="vet-two-col">
        <section className="card" aria-labelledby="zvPacketsTitle">
          <h2 id="zvPacketsTitle">
            <FileText size={18} aria-hidden="true" /> Fichas pre-consulta y paquetes compartidos
          </h2>
          <p className="muted completeness-meta">
            Resúmenes sanitarios enviados por propietarios desde Zoovio Pet antes o después de la consulta.
          </p>
          {packets.length === 0 ? (
            <p className="muted">No hay fichas pre-consulta compartidas actualmente.</p>
          ) : (
            <div className="zv-vet-list">
              {packets.map((pkt) => (
                <article key={pkt.id} className="row">
                  <div>
                    <strong>
                      {pkt.petName} ({pkt.petSpecies}) · {pkt.reason}
                    </strong>
                    <small className="muted">
                      Alergias: {pkt.allergiesSnapshot.join(', ') || 'Ninguna'} · Adjuntos:{' '}
                      {pkt.attachedDocumentTitles.join(', ') || 'Sin adjuntos'} · Estado: {pkt.status}
                    </small>
                    {pkt.summaryNotes ? <p className="muted">{pkt.summaryNotes}</p> : null}
                  </div>
                  <div className="controls">
                    {pkt.status === 'activo' && onMarkPacketReviewed ? (
                      <button
                        type="button"
                        className="pp-btn"
                        onClick={async () => {
                          await onMarkPacketReviewed(pkt);
                          onStatusFeedback(`Ficha de ${pkt.petName} marcada como revisada.`);
                        }}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" /> Marcar revisada
                      </button>
                    ) : (
                      <span className="zv-vet-status-text">{pkt.status}</span>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>

        <section className="card" aria-labelledby="zvFollowTitle">
          <h2 id="zvFollowTitle">
            <CalendarCheck2 size={18} aria-hidden="true" /> Seguimientos activos post-atención
          </h2>
          <p className="muted completeness-meta">
            Citas de control, retiros de puntos y seguimientos programados con los tutores.
          </p>
          {pendingFollowUps.length === 0 ? (
            <p className="muted">Sin seguimientos o citas próximas pendientes.</p>
          ) : (
            <div className="zv-vet-list">
              {pendingFollowUps.slice(0, 6).map((a) => (
                <article key={a.id} className="row">
                  <div>
                    <strong>
                      {a.petName} · {a.reason}
                    </strong>
                    <small className="muted tabular-nums">
                      {a.requestedDate} {a.requestedTime} · Tutor: {a.ownerName} · {a.status}
                    </small>
                  </div>
                  <span className="zv-vet-status-text">{a.status}</span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>

    </div>
  );
};

export function VetMessagesSection({
  workspace,
  openRequestNonce = 0,
  onOpenRequestHandled,
  sharedComposer,
  floating = false,
  interactionActive = true,
}: {
  workspace: VetWorkspaceSharedProps;
  openRequestNonce?: number;
  onOpenRequestHandled?: () => void;
  sharedComposer: NonNullable<React.ComponentProps<typeof DirectChatSection>['sharedComposer']>;
  floating?: boolean;
  interactionActive?: boolean;
}) {
  const {
    demo = false, isOnline, isSyncingOutbox, pendingCountByThread, onTriggerSync, clinics,
    appointments, packets, chatThreads, selectedThreadId, onSelectThread, activeThreadMessages,
    activeThreadAttachments, messagesByThread, readStateStorageKey, getIdToken,
    onTranscribeAttachment, onSendDirectChatMessage, onToggleArchiveChatThread, onMarkChatThreadRead,
  } = workspace;

  React.useEffect(() => {
    if (openRequestNonce) onOpenRequestHandled?.();
  }, [openRequestNonce, onOpenRequestHandled]);

  return (
    <DirectChatSection
      key={readStateStorageKey || 'vet'}
      viewerRole="vet"
      currentUserUid={workspace.userUid}
      compactLayout
      floating={floating}
      interactionActive={interactionActive}
      demo={demo}
      isCloudMode={!demo}
      isOnline={isOnline}
      isSyncingOutbox={isSyncingOutbox}
      pendingCountByThread={pendingCountByThread}
      onTriggerSync={onTriggerSync}
      threads={chatThreads}
      selectedThreadId={selectedThreadId}
      onSelectThread={onSelectThread}
      messages={activeThreadMessages}
      attachments={activeThreadAttachments}
      messagesByThread={messagesByThread}
      readStateStorageKey={readStateStorageKey}
      getIdToken={getIdToken}
      onTranscribeAttachment={onTranscribeAttachment}
      clinics={clinics}
      appointments={appointments}
      packets={packets}
      activePetId=""
      activePetName=""
      onStartThreadWithClinic={async () => ''}
      onSendMessage={onSendDirectChatMessage}
      onToggleArchiveThread={onToggleArchiveChatThread}
      onMarkThreadRead={onMarkChatThreadRead}
      openRequestNonce={openRequestNonce}
      sharedComposer={sharedComposer}
    />
  );
}
