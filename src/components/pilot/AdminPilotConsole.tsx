import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  CheckCircle2,
  ClipboardCheck,
  FileCheck2,
  FilePlus2,
  Lock,
  MessageSquareWarning,
  PauseCircle,
  PlayCircle,
  Search,
  Send,
  ShieldAlert,
  UserPlus,
  Users,
  XCircle,
} from 'lucide-react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  runTransaction,
} from 'firebase/firestore';
import { normalizePilotEmail, canReplaceEnrollment, canChangeEnrollment } from '../../lib/controlledPilotRc3';
import { formatBoundedAdminOwnerNote, validateAdminDecisionReason } from '../../lib/adminTeam';
import { auth, db } from '../../lib/firebase';
import { sanitizeDocId } from '../../lib/files';
import { computePilotMetricsSummary, generatePilotInviteCode } from '../../lib/pilotMetrics';
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_SEVERITY_LABELS,
  LEGAL_DOC_STATUS_LABELS,
  LEGAL_DOC_TYPE_LABELS,
  validateLegalPublish,
  validateLegalReviewApproval,
} from '../../lib/pilotResources';
import type {
  LegalAcceptanceRecord,
  LegalDocumentStatus,
  LegalDocumentType,
  LegalDocumentVersion,
  PilotAnalyticsEvent,
  PilotFeedbackItem,
  PilotFeedbackStatus,
  PilotParticipant,
  PilotParticipantRole,
  PilotParticipantStatus,
  VetRegistration,
} from '../../types/zoovioPet';

interface AdminPilotConsoleProps {
  adminUid: string;
  adminEmail: string;
  section: 'participants' | 'metrics' | 'legal';
}

const PARTICIPANT_STATUS_LABELS: Record<PilotParticipantStatus, string> = {
  invitado: 'Invitado (código activo)',
  activo: 'Activo',
  pausado: 'Pausado',
  revocado: 'Revocado',
};

const FEEDBACK_STATUS_LABELS: Record<PilotFeedbackStatus, string> = {
  nuevo: 'Nuevo',
  en_revision: 'En revisión',
  resuelto: 'Resuelto',
  descartado: 'Descartado',
};

export const AdminPilotConsole: React.FC<AdminPilotConsoleProps> = ({
  adminUid,
  adminEmail,
  section,
}) => {
  const [participants, setParticipants] = useState<PilotParticipant[]>([]);
  const [feedbackItems, setFeedbackItems] = useState<PilotFeedbackItem[]>([]);
  const [analyticsEvents, setAnalyticsEvents] = useState<PilotAnalyticsEvent[]>([]);
  const [legalDocs, setLegalDocs] = useState<LegalDocumentVersion[]>([]);
  const [legalAcceptances, setLegalAcceptances] = useState<LegalAcceptanceRecord[]>([]);
  const [vetRegistrations, setVetRegistrations] = useState<VetRegistration[]>([]);

  // Cohort create form state
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newClinicName, setNewClinicName] = useState('');
  const [newRole, setNewRole] = useState<PilotParticipantRole>('owner');
  const [newCohortTag, setNewCohortTag] = useState('cohorte-1');
  const [newNotes, setNewNotes] = useState('');
  const [cohortSearch, setCohortSearch] = useState('');
  const [cohortStatusFilter, setCohortStatusFilter] = useState<'all' | PilotParticipantStatus>('all');
  const [cohortBusy, setCohortBusy] = useState(false);
  const cohortLock = useRef(false);
  const feedbackLock = useRef(false);
  const [feedbackNotice, setFeedbackNotice] = useState('');
  const [serverReadNotice, setServerReadNotice] = useState('');
  const [cohortFeedback, setCohortFeedback] = useState('');
  const [participantReasonById, setParticipantReasonById] = useState<Record<string, string>>({});
  const [pendingParticipantConfirm, setPendingParticipantConfirm] = useState<{
    participantId: string;
    status: 'pausado' | 'revocado';
  } | null>(null);

  // Feedback triage state
  const [adminNotesByFeedback, setAdminNotesByFeedback] = useState<Record<string, string>>({});
  const [feedbackBusyId, setFeedbackBusyId] = useState('');
  const [feedbackSearch, setFeedbackSearch] = useState('');
  const [feedbackStatusFilter, setFeedbackStatusFilter] = useState<'all' | PilotFeedbackStatus>('all');
  const [pendingFeedbackDiscardId, setPendingFeedbackDiscardId] = useState<string | null>(null);

  // Legal docs draft/review/publish state
  const [legalDocType, setLegalDocType] = useState<LegalDocumentType>('consentimiento_piloto');
  const [legalVersion, setLegalVersion] = useState('1.0');
  const [legalTitle, setLegalTitle] = useState('');
  const [legalSummary, setLegalSummary] = useState('');
  const [legalBody, setLegalBody] = useState('');
  const [legalRequiresReacceptance, setLegalRequiresReacceptance] = useState(true);
  const [reviewNotesByDoc, setReviewNotesByDoc] = useState<Record<string, string>>({});
  const [legalBusyId, setLegalBusyId] = useState('');
  const [legalFeedback, setLegalFeedback] = useState('');
  const [pendingLegalConfirm, setPendingLegalConfirm] = useState<{
    docId: string;
    action: 'publish' | 'archive';
  } | null>(null);

  useEffect(() => {
    setParticipants([]); setFeedbackItems([]); setAnalyticsEvents([]); setLegalDocs([]); setLegalAcceptances([]); setVetRegistrations([]);
    setServerReadNotice('');
    let active = true;
    const current = () => active && auth.currentUser?.uid === adminUid;
    const unsubs: Array<() => void> = [];

    unsubs.push(
      onSnapshot(
        collection(db, 'pilotParticipants'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setParticipants(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PilotParticipant, 'id'>) }))
              .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'pilotFeedback'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setFeedbackItems(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PilotFeedbackItem, 'id'>) }))
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'pilotAnalyticsEvents'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setAnalyticsEvents(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<PilotAnalyticsEvent, 'id'>) }))
              .sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'legalDocuments'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setLegalDocs(
            snap.docs
              .map((d) => ({ id: d.id, ...(d.data() as Omit<LegalDocumentVersion, 'id'>) }))
              .sort((a, b) => (b.updatedAtIso || '').localeCompare(a.updatedAtIso || ''))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'legalAcceptances'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setLegalAcceptances(
            snap.docs.map((d) => ({
              id: d.id,
              ...(d.data() as Omit<LegalAcceptanceRecord, 'id'>),
            }))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    unsubs.push(
      onSnapshot(
        collection(db, 'vetRegistrations'),
        { includeMetadataChanges: true },
        (snap) => {
          if (!current() || snap.metadata.fromCache || snap.metadata.hasPendingWrites) return;
          setVetRegistrations(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<VetRegistration, 'id'>) }))
          );
        },
        () => { if (current()) setServerReadNotice('Algunos datos de la plataforma no pudieron verificarse con el servidor. Revisa la conexión antes de gestionar accesos.'); }
      )
    );

    return () => {
      active = false;
      unsubs.forEach((u) => u());
    };
  }, [adminUid]);

  const metricsSummary = useMemo(
    () =>
      computePilotMetricsSummary({
        participants,
        events: analyticsEvents,
        feedbackItems,
        legalDocuments: legalDocs,
        legalAcceptances,
        vetRegistrations,
      }),
    [
      participants,
      analyticsEvents,
      feedbackItems,
      legalDocs,
      legalAcceptances,
      vetRegistrations,
    ]
  );

  const filteredParticipants = useMemo(() => {
    const q = cohortSearch.trim().toLocaleLowerCase('es');
    return participants.filter((p) => {
      if (cohortStatusFilter !== 'all' && p.status !== cohortStatusFilter) return false;
      if (!q) return true;
      return (
        p.email.toLocaleLowerCase('es').includes(q) ||
        p.displayName.toLocaleLowerCase('es').includes(q) ||
        (p.clinicName || '').toLocaleLowerCase('es').includes(q) ||
        p.inviteCode.toLocaleLowerCase('es').includes(q) ||
        p.cohortTag.toLocaleLowerCase('es').includes(q)
      );
    });
  }, [participants, cohortSearch, cohortStatusFilter]);

  const filteredFeedbackItems = useMemo(() => {
    const q = feedbackSearch.trim().toLocaleLowerCase('es');
    return feedbackItems.filter((item) => {
      if (feedbackStatusFilter !== 'all' && item.status !== feedbackStatusFilter) return false;
      if (!q) return true;
      return [
        item.title,
        item.description,
        item.authorName,
        item.moduleId,
        FEEDBACK_CATEGORY_LABELS[item.category],
        FEEDBACK_SEVERITY_LABELS[item.severity],
      ]
        .filter(Boolean)
        .some((value) => String(value).toLocaleLowerCase('es').includes(q));
    });
  }, [feedbackItems, feedbackSearch, feedbackStatusFilter]);

  const feedbackCounts = useMemo(() => {
    const counts: Record<'all' | PilotFeedbackStatus, number> = {
      all: feedbackItems.length,
      nuevo: 0,
      en_revision: 0,
      resuelto: 0,
      descartado: 0,
    };
    for (const item of feedbackItems) counts[item.status] += 1;
    return counts;
  }, [feedbackItems]);

  const acceptancesCountByDocId = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const acc of legalAcceptances) {
      counts[acc.docId] = (counts[acc.docId] || 0) + 1;
    }
    return counts;
  }, [legalAcceptances]);

  const handleAddParticipant = async (e: React.FormEvent) => {
    e.preventDefault();
    setCohortFeedback('');
    if (cohortLock.current) return;
    if (!navigator.onLine || auth.currentUser?.uid !== adminUid) { setCohortFeedback('Confirma la conexión y tu sesión administrativa.'); return; }
    const cleanEmail = normalizePilotEmail(newEmail);
    const cleanName = newName.trim();
    if (!cleanEmail || cleanName.length < 2) {
      setCohortFeedback('Ingresa correo electrónico válido y nombre del participante.');
      return;
    }
    if (newRole === 'vet_independent' && newClinicName.trim().length < 2) {
      setCohortFeedback('Indica el nombre comercial de la clínica veterinaria independiente.');
      return;
    }
    if (newRole === 'store' && newClinicName.trim().length < 2) {
      setCohortFeedback('Indica el nombre comercial de la tienda aliada.');
      return;
    }
    if (participants.some((p) => p.email.toLowerCase() === cleanEmail && p.status !== 'revocado')) {
      setCohortFeedback('Ya existe un participante registrado con ese correo en la plataforma.');
      return;
    }

    cohortLock.current = true;
    setCohortBusy(true);
    try {
      const nowIso = new Date().toISOString();
      const participantId = sanitizeDocId('pilot_part');
      const inviteCode = generatePilotInviteCode(newRole);
      const record: Omit<PilotParticipant, 'id'> = {
        email: cleanEmail,
        displayName: cleanName.slice(0, 80),
        clinicName:
          newRole === 'vet_independent' || newRole === 'store'
            ? newClinicName.trim().slice(0, 100)
            : '',
        participantType: newRole,
        status: 'invitado',
        inviteCode,
        cohortTag: (newCohortTag.trim() || 'cohorte-1').slice(0, 40),
        notes: newNotes.trim().slice(0, 300),
        invitedByUid: adminUid,
        onboardingCompleted: false,
        tourCompleted: false,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      await runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        const enrollmentRef = doc(db, 'pilotEnrollment', cleanEmail);
        const enrollment = await tx.get(enrollmentRef);
        const priorId = enrollment.data()?.participantId;
        const prior = typeof priorId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(priorId)
          ? await tx.get(doc(db,'pilotParticipants',priorId)) : null;
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        if (!canReplaceEnrollment(enrollment.exists(), prior?.data()?.status)) throw new Error('EXISTING_ENROLLMENT');
        tx.set(doc(db, 'pilotParticipants', participantId), {
          ...record, createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
        });
        tx.set(enrollmentRef, { participantId });
      });
      setNewEmail('');
      setNewName('');
      setNewClinicName('');
      setNewNotes('');
      setCohortFeedback(`Participante registrado con código de invitación ${inviteCode}.`);
    } catch (error) {
      setCohortFeedback(error instanceof Error && error.message === 'EXISTING_ENROLLMENT' ? 'El correo ya tiene una inscripción vigente o no verificable. Revisa la cohorte.' : 'No se confirmó la invitación. Revisa la cohorte antes de reintentar.');
    } finally {
      cohortLock.current = false;
      setCohortBusy(false);
    }
  };

  const handleUpdateParticipantStatus = async (participant: PilotParticipant, nextStatus: PilotParticipantStatus) => {
    if (cohortLock.current) return;
    const rawReason = participantReasonById[participant.id] ?? '';
    const validatedReason = validateAdminDecisionReason(nextStatus, rawReason);
    if (!validatedReason.ok) {
      setCohortFeedback(validatedReason.error);
      return;
    }
    const email = normalizePilotEmail(participant.email);
    if (!email || !navigator.onLine || auth.currentUser?.uid !== adminUid) {
      setCohortFeedback('Confirma tu conexión y sesión para modificar accesos.'); return;
    }
    cohortLock.current = true;
    setCohortBusy(true);
    setCohortFeedback('');
    try {
      await runTransaction(db, async tx => {
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        const enrollment = await tx.get(doc(db, 'pilotEnrollment', email));
        const participantRef = doc(db, 'pilotParticipants', participant.id);
        const fresh = await tx.get(participantRef);
        if (!fresh.exists() || fresh.data()?.email !== email ||
            !canChangeEnrollment(participant.id, enrollment.data()?.participantId, participant.status, fresh.data()?.status, nextStatus)) {
          throw new Error('STALE_ENROLLMENT');
        }
        if (auth.currentUser?.uid !== adminUid) throw new Error('SESSION_CHANGED');
        const nowIso = new Date().toISOString();
        const freshNotes = typeof fresh.data()?.notes === 'string' ? fresh.data()?.notes : '';
        const auditReason = validatedReason.reason
          ? `${validatedReason.reason} (${adminEmail})`
          : `Actualizado por ${adminEmail}`;
        const updatedNotes = formatBoundedAdminOwnerNote(
          freshNotes,
          PARTICIPANT_STATUS_LABELS[nextStatus],
          auditReason,
          nowIso
        );
        tx.update(participantRef, {
          status: nextStatus,
          notes: updatedNotes,
          updatedAtIso: nowIso,
          activatedAtIso: nextStatus === 'activo' ? fresh.data()?.activatedAtIso || nowIso : fresh.data()?.activatedAtIso || '',
          updatedAt: serverTimestamp(),
        });
      });
      setPendingParticipantConfirm(null);
      setParticipantReasonById((prev) => ({ ...prev, [participant.id]: '' }));
      setCohortFeedback(`Estado de ${participant.displayName} actualizado a «${PARTICIPANT_STATUS_LABELS[nextStatus]}». Sus mascotas e historial clínico permanecen intactos.`);
    } catch (error) {
      setCohortFeedback(error instanceof Error && error.message === 'STALE_ENROLLMENT' ? 'La inscripción cambió o dejó de ser vigente. Revisa la lista actualizada; no se modificó el acceso.' : 'No se confirmó el cambio. Verifica el estado antes de reintentar.');
    } finally { cohortLock.current = false; setCohortBusy(false); }
  };

  const requestParticipantSensitiveDecision = (participant: PilotParticipant, status: 'pausado' | 'revocado') => {
    setCohortFeedback('');
    const check = validateAdminDecisionReason(status, participantReasonById[participant.id] ?? '');
    if (!check.ok) {
      setCohortFeedback(check.error);
      return;
    }
    setPendingParticipantConfirm({ participantId: participant.id, status });
  };

  const handleUpdateFeedbackStatus = async (
    item: PilotFeedbackItem,
    nextStatus: PilotFeedbackStatus
  ) => {
    if (feedbackLock.current) return;
    if (!navigator.onLine || auth.currentUser?.uid !== adminUid) { setFeedbackNotice('Conéctate con una sesión administrativa válida.'); return; }
    feedbackLock.current = true;
    setFeedbackNotice('');
    setFeedbackBusyId(item.id);
    try {
      const notes = (adminNotesByFeedback[item.id] ?? item.adminNotes ?? '').trim().slice(0, 500);
      await updateDoc(doc(db, 'pilotFeedback', item.id), {
        status: nextStatus,
        adminNotes: notes,
        resolvedByUid: nextStatus === 'resuelto' || nextStatus === 'descartado' ? adminUid : '',
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      setPendingFeedbackDiscardId(null);
      setFeedbackNotice(`Reporte «${item.title}» actualizado a estado: ${FEEDBACK_STATUS_LABELS[nextStatus]}.`);
    } catch {
      setFeedbackNotice('No se confirmó la actualización del reporte. Revisa su estado antes de repetirla.');
    } finally {
      feedbackLock.current = false;
      setFeedbackBusyId('');
    }
  };

  const handleCreateLegalDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    setLegalFeedback('');
    if (legalTitle.trim().length < 4 || legalSummary.trim().length < 10 || legalBody.trim().length < 20) {
      setLegalFeedback('Completa título, resumen y contenido completo (mínimo 20 caracteres).');
      return;
    }

    setLegalBusyId('new_draft');
    try {
      const docId = sanitizeDocId(`legal_${legalDocType}`);
      const nowIso = new Date().toISOString();
      await setDoc(doc(db, 'legalDocuments', docId), {
        docType: legalDocType,
        version: (legalVersion.trim() || '1.0').slice(0, 24),
        title: legalTitle.trim().slice(0, 120),
        summary: legalSummary.trim().slice(0, 300),
        bodyMarkdown: legalBody.trim().slice(0, 8000),
        status: 'borrador' as LegalDocumentStatus,
        requiresReacceptance: legalRequiresReacceptance,
        authorUid: adminUid,
        reviewerUid: '',
        reviewerName: '',
        reviewNotes: '',
        reviewedAtIso: '',
        publishedByUid: '',
        publishedAtIso: '',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setLegalTitle('');
      setLegalSummary('');
      setLegalBody('');
      setLegalFeedback('Borrador creado. Envíalo a revisión y apruébalo antes de poder publicarlo.');
    } catch {
      setLegalFeedback('No se pudo guardar el borrador legal.');
    } finally {
      setLegalBusyId('');
    }
  };

  const handleSendLegalToReview = async (legalDoc: LegalDocumentVersion) => {
    setLegalBusyId(legalDoc.id);
    setLegalFeedback('');
    try {
      await updateDoc(doc(db, 'legalDocuments', legalDoc.id), {
        status: 'en_revision',
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      setLegalFeedback(`Documento «${legalDoc.title}» enviado a revisión.`);
    } catch {
      setLegalFeedback('No se pudo enviar el documento a revisión.');
    } finally {
      setLegalBusyId('');
    }
  };

  const handleApproveLegalReview = async (legalDoc: LegalDocumentVersion) => {
    const notes = (reviewNotesByDoc[legalDoc.id] ?? legalDoc.reviewNotes ?? '').trim();
    const validation = validateLegalReviewApproval({
      doc: legalDoc,
      reviewerUid: adminUid,
      reviewNotes: notes,
    });
    if (!validation.ok) {
      setLegalFeedback(validation.error || 'No cumple los requisitos de revisión.');
      return;
    }

    setLegalBusyId(legalDoc.id);
    setLegalFeedback('');
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'legalDocuments', legalDoc.id), {
        status: 'aprobado',
        reviewerUid: adminUid,
        reviewerName: adminEmail,
        reviewNotes: notes.slice(0, 500),
        reviewedAtIso: nowIso,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      setLegalFeedback(`Revisión aprobada para «${legalDoc.title}». Ya está habilitado para publicación.`);
    } catch {
      setLegalFeedback('No se pudo aprobar la revisión del documento legal.');
    } finally {
      setLegalBusyId('');
    }
  };

  const handlePublishLegalDoc = async (legalDoc: LegalDocumentVersion) => {
    const validation = validateLegalPublish(legalDoc);
    if (!validation.ok) {
      setLegalFeedback(validation.error || 'El documento no está aprobado para publicarse.');
      return;
    }

    setLegalBusyId(legalDoc.id);
    setLegalFeedback('');
    try {
      const nowIso = new Date().toISOString();
      await updateDoc(doc(db, 'legalDocuments', legalDoc.id), {
        status: 'publicado',
        publishedByUid: adminUid,
        publishedAtIso: nowIso,
        updatedAtIso: nowIso,
        updatedAt: serverTimestamp(),
      });
      setPendingLegalConfirm(null);
      setLegalFeedback(`Documento «${legalDoc.title}» v${legalDoc.version} publicado como vigente.`);
    } catch {
      setLegalFeedback('No se pudo publicar el documento legal (verifica que esté aprobado).');
    } finally {
      setLegalBusyId('');
    }
  };

  const handleArchiveLegalDoc = async (legalDoc: LegalDocumentVersion) => {
    setLegalBusyId(legalDoc.id);
    setLegalFeedback('');
    try {
      await updateDoc(doc(db, 'legalDocuments', legalDoc.id), {
        status: 'archivado',
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      setPendingLegalConfirm(null);
      setLegalFeedback(`Documento «${legalDoc.title}» archivado.`);
    } catch {
      setLegalFeedback('No se pudo archivar el documento.');
    } finally {
      setLegalBusyId('');
    }
  };

  if (section === 'participants') {
    return (
      <div className="pilot-admin-section">
        {serverReadNotice && <p role="status" className="muted">{serverReadNotice}</p>}
        <section className="card" aria-labelledby="pilotCohortCreateTitle">
          <div className="bar">
            <div>
              <h2 id="pilotCohortCreateTitle">Invitar y gestionar participantes</h2>
              <p className="muted">
                Control de cohorte para propietarios, veterinarias independientes y tiendas aliadas sin habilitar registro abierto público.
              </p>
            </div>
            <span className="pilot-count-tag tabular-nums">
              <Users size={15} aria-hidden="true" />
              {participants.length} registrados
            </span>
          </div>

          <form onSubmit={(e) => void handleAddParticipant(e)} className="pilot-admin-cohort-form">
            <label className="pp-label">
              Perfil en la plataforma
              <select
                id="pilotNewParticipantRole"
                className="pp-select"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as PilotParticipantRole)}
              >
                <option value="owner">Propietario de mascota</option>
                <option value="vet_independent">Veterinaria independiente</option>
                <option value="store">Tienda aliada / Zoovio Market</option>
              </select>
            </label>

            <label className="pp-label">
              Nombre completo o responsable *
              <input
                id="pilotNewParticipantName"
                type="text"
                className="pp-input"
                maxLength={80}
                required
                placeholder="Ej. Carolina Gómez"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
            </label>

            <label className="pp-label">
              Correo electrónico autorizado *
              <input
                id="pilotNewParticipantEmail"
                type="email"
                className="pp-input"
                maxLength={120}
                required
                placeholder="participante@correo.com"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
              />
            </label>

            {newRole === 'vet_independent' || newRole === 'store' ? (
              <label className="pp-label">
                {newRole === 'store' ? 'Nombre comercial de la tienda *' : 'Nombre de la clínica veterinaria *'}
                <input
                  id="pilotNewParticipantClinic"
                  type="text"
                  className="pp-input"
                  maxLength={100}
                  required
                  placeholder={newRole === 'store' ? 'Ej. Pet Shop Huellas' : 'Ej. Clínica Veterinaria Norte'}
                  value={newClinicName}
                  onChange={(e) => setNewClinicName(e.target.value)}
                />
              </label>
            ) : null}

            <label className="pp-label">
              Etiqueta de cohorte
              <input
                type="text"
                className="pp-input"
                maxLength={40}
                value={newCohortTag}
                onChange={(e) => setNewCohortTag(e.target.value)}
              />
            </label>

            <label className="pp-label">
              Notas de seguimiento (opcional)
              <input
                type="text"
                className="pp-input"
                maxLength={300}
                placeholder="Ej. Ciudad, contacto inicial o etapa"
                value={newNotes}
                onChange={(e) => setNewNotes(e.target.value)}
              />
            </label>

            <div className="pilot-admin-form-submit">
              <button
                type="submit"
                id="pilotAddParticipantBtn"
                className="pp-btn"
                disabled={cohortBusy}
              >
                <UserPlus size={15} aria-hidden="true" />
                <span>{cohortBusy ? 'Registrando…' : 'Generar invitación'}</span>
              </button>
            </div>
          </form>

          {cohortFeedback ? (
            <p className="auth-feedback-info" role="status">
              {cohortFeedback}
            </p>
          ) : null}
        </section>

        <section className="card" aria-labelledby="pilotCohortListTitle">
          <div className="bar">
            <h2 id="pilotCohortListTitle">Cohorte de la plataforma</h2>
            <div className="pilot-cohort-filters">
              <div className="pilot-search-input-wrap">
                <Search size={14} aria-hidden="true" />
                <input
                  type="search"
                  className="pp-input"
                  placeholder="Buscar por nombre, correo o código…"
                  value={cohortSearch}
                  onChange={(e) => setCohortSearch(e.target.value)}
                />
              </div>
              <select
                className="pp-select"
                aria-label="Filtrar por estado"
                value={cohortStatusFilter}
                onChange={(e) =>
                  setCohortStatusFilter(e.target.value as 'all' | PilotParticipantStatus)
                }
              >
                <option value="all">Todos los estados</option>
                <option value="invitado">Invitado</option>
                <option value="activo">Activo</option>
                <option value="pausado">Pausado</option>
                <option value="revocado">Revocado</option>
              </select>
            </div>
          </div>

          {filteredParticipants.length === 0 ? (
            <p className="muted">No hay participantes registrados que coincidan con el filtro.</p>
          ) : (
            <div className="pilot-admin-list">
              {filteredParticipants.map((p) => {
                const confirming = pendingParticipantConfirm?.participantId === p.id
                  ? pendingParticipantConfirm.status
                  : null;
                return (
                <article key={p.id} className="pilot-admin-row-card">
                  <div className="pilot-admin-row-head">
                    <div>
                      <strong>{p.displayName}</strong>
                      <p className="muted">
                        {p.email} ·{' '}
                        {p.participantType === 'vet_independent'
                          ? `Veterinaria (${p.clinicName || 'Sin nombre'})`
                          : p.participantType === 'store'
                            ? `Tienda (${p.clinicName || 'Sin nombre'})`
                            : 'Propietario'}{' '}
                        · Cohorte: {p.cohortTag}
                      </p>
                      <p className="muted tabular-nums">
                        Código: <strong>{p.inviteCode}</strong> · Configuración:{' '}
                        {p.onboardingCompleted ? 'Completa' : 'Pendiente'} · Recorrido:{' '}
                        {p.tourCompleted ? 'Completado' : 'Pendiente'}
                      </p>
                      {p.notes ? <p className="muted">Historial administrativo: {p.notes}</p> : null}
                    </div>
                    <span className={`pilot-status-tag status-${p.status}`}>
                      {PARTICIPANT_STATUS_LABELS[p.status]}
                    </span>
                  </div>

                  {p.status !== 'revocado' ? (
                    <label className="pp-label">
                      Motivo administrativo (obligatorio para pausar o revocar)
                      <input
                        type="text"
                        className="pp-input"
                        maxLength={240}
                        placeholder="Ej. Solicitud del usuario, revisión de seguridad o cierre de cuenta"
                        value={participantReasonById[p.id] ?? ''}
                        onChange={(e) =>
                          setParticipantReasonById((prev) => ({ ...prev, [p.id]: e.target.value }))
                        }
                      />
                    </label>
                  ) : null}

                  {confirming ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar cambio de acceso">
                      <p>
                        {confirming === 'revocado'
                          ? `¿Confirmas revocar el acceso de "${p.displayName}"? Esta acción es definitiva. Sus mascotas y expedientes clínicos permanecerán resguardados e intactos.`
                          : `¿Confirmas pausar el acceso de "${p.displayName}"? Podrás reactivarlo más adelante sin afectar sus registros clínicos.`}
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn is-danger"
                          disabled={cohortBusy}
                          onClick={() => void handleUpdateParticipantStatus(p, confirming)}
                        >
                          {confirming === 'revocado' ? <XCircle size={14} aria-hidden="true" /> : <PauseCircle size={14} aria-hidden="true" />}
                          <span>{confirming === 'revocado' ? 'Confirmar revocación' : 'Confirmar pausa'}</span>
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setPendingParticipantConfirm(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="controls">
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={cohortBusy || p.status === 'activo' || p.status === 'revocado'}
                        onClick={() => void handleUpdateParticipantStatus(p, 'activo')}
                      >
                        <PlayCircle size={14} aria-hidden="true" />
                        <span>{p.status === 'pausado' ? 'Reactivar' : 'Marcar activo'}</span>
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={cohortBusy || p.status === 'pausado' || p.status === 'revocado'}
                        onClick={() => requestParticipantSensitiveDecision(p, 'pausado')}
                      >
                        <PauseCircle size={14} aria-hidden="true" />
                        <span>Pausar</span>
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt is-danger"
                        disabled={cohortBusy || p.status === 'revocado'}
                        onClick={() => requestParticipantSensitiveDecision(p, 'revocado')}
                      >
                        <XCircle size={14} aria-hidden="true" />
                        <span>Revocar</span>
                      </button>
                    </div>
                  )}
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  if (section === 'metrics') {
    return (
      <div className="pilot-admin-section">
        <section className="card" aria-labelledby="pilotMetricsTitle">
          {serverReadNotice && <p role="status" className="muted">{serverReadNotice}</p>}
          <div className="bar">
            <div>
              <h2 id="pilotMetricsTitle">Indicadores reales de activación, utilización y retención</h2>
              <p className="muted">
                Métricas calculadas directamente sobre las colecciones reales de la plataforma en Firestore (sin cifras simuladas).
              </p>
            </div>
            <span className="pilot-count-tag tabular-nums">
              <BarChart3 size={15} aria-hidden="true" />
              {metricsSummary.totalTrackedEvents} eventos reales
            </span>
          </div>

          <div className="pilot-kpi-grid">
            <div className="pilot-kpi-card">
              <span className="muted">Activación de cohorte</span>
              <strong className="tabular-nums">{metricsSummary.activationRatePercent}%</strong>
              <small className="muted tabular-nums">
                {metricsSummary.activeParticipantsCount} activos / {metricsSummary.invitedCount} invitados
              </small>
            </div>

            <div className="pilot-kpi-card">
              <span className="muted">Asistente inicial completo</span>
              <strong className="tabular-nums">{metricsSummary.onboardingRatePercent}%</strong>
              <small className="muted tabular-nums">
                {metricsSummary.onboardingCompletedCount} completados · {metricsSummary.tourRatePercent}% recorrido guiado
              </small>
            </div>

            <div className="pilot-kpi-card">
              <span className="muted">Retención multi-día / D1 / D7</span>
              <strong className="tabular-nums">{metricsSummary.multiDayRetentionPercent}%</strong>
              <small className="muted tabular-nums">
                D1: {metricsSummary.day1RetentionPercent}% · D7: {metricsSummary.day7RetentionPercent}% ({metricsSummary.uniqueActiveUsersFromEvents} usuarios con actividad)
              </small>
            </div>

            <div className="pilot-kpi-card">
              <span className="muted">Feedback y legal</span>
              <strong className="tabular-nums">
                {metricsSummary.openFeedbackCount} abiertos / {metricsSummary.resolvedFeedbackCount} resueltos
              </strong>
              <small className="muted tabular-nums">
                {metricsSummary.criticalOrHighOpenFeedbackCount} alta/crítica · {metricsSummary.legalAcceptancesCount} aceptaciones legales
              </small>
            </div>
          </div>

          <div className="pilot-module-usage-panel">
            <h3>Utilización por módulo (6 módulos)</h3>
            {metricsSummary.totalTrackedEvents === 0 ? (
              <p className="muted">
                Sin eventos registrados aún. Los indicadores se actualizarán conforme los participantes autenticados naveguen y completen flujos en los módulos.
              </p>
            ) : (
              <div className="pilot-module-usage-list">
                {metricsSummary.moduleUtilization.map((row) => (
                  <div key={row.moduleId} className="pilot-module-usage-row">
                    <div className="pilot-module-usage-meta">
                      <strong>{row.moduleName}</strong>
                      <span className="muted tabular-nums">
                        {row.eventCount} eventos · {row.uniqueUsersCount} usuarios ({row.sharePercent}%)
                      </span>
                    </div>
                    <progress
                      className="pilot-tour-progress"
                      value={row.sharePercent}
                      max={100}
                      aria-label={`${row.moduleName}: ${row.sharePercent}%`}
                    />
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="card" aria-labelledby="pilotFeedbackQueueTitle">
          {feedbackNotice && <p role="alert" className="muted">{feedbackNotice}</p>}
          {serverReadNotice && <p role="status" className="muted">{serverReadNotice}</p>}
          <div className="bar">
            <div>
              <h2 id="pilotFeedbackQueueTitle">Bandeja de retroalimentación y reportes de la plataforma</h2>
              <p className="muted">Priorización y cierre de incidencias reportadas por tutores y veterinarias.</p>
            </div>
            <span className="pilot-count-tag tabular-nums">
              <MessageSquareWarning size={15} aria-hidden="true" />
              {feedbackItems.length} reportes
            </span>
          </div>

          {feedbackItems.length > 0 ? (
            <div className="zoovio-admin-toolbar">
              <div className="controls" role="group" aria-label="Filtrar reportes por estado">
                {(
                  [
                    { id: 'all', label: `Todos (${feedbackCounts.all})` },
                    { id: 'nuevo', label: `Nuevos (${feedbackCounts.nuevo})` },
                    { id: 'en_revision', label: `En revisión (${feedbackCounts.en_revision})` },
                    { id: 'resuelto', label: `Resueltos (${feedbackCounts.resuelto})` },
                    { id: 'descartado', label: `Descartados (${feedbackCounts.descartado})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-pressed={feedbackStatusFilter === tab.id}
                    className={`pp-btn ${feedbackStatusFilter === tab.id ? '' : 'alt'}`}
                    onClick={() => setFeedbackStatusFilter(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              <input
                type="search"
                className="pp-input zoovio-admin-search-input"
                aria-label="Buscar reporte o reclamación"
                placeholder="Buscar por título, módulo, autor o severidad…"
                value={feedbackSearch}
                onChange={(e) => setFeedbackSearch(e.target.value)}
              />
            </div>
          ) : null}

          {filteredFeedbackItems.length === 0 ? (
            <p className="muted">
              {feedbackItems.length === 0
                ? 'Aún no se han recibido reportes o sugerencias todavía.'
                : 'No hay reportes que coincidan con el filtro actual.'}
            </p>
          ) : (
            <div className="pilot-admin-list">
              {filteredFeedbackItems.map((item) => {
                const confirmingDiscard = pendingFeedbackDiscardId === item.id;
                return (
                <article key={item.id} className="pilot-admin-row-card">
                  <div className="pilot-admin-row-head">
                    <div>
                      <strong>{item.title}</strong>
                      <p className="muted tabular-nums">
                        {item.authorName} · {item.portalMode} · {item.moduleId} ·{' '}
                        {FEEDBACK_CATEGORY_LABELS[item.category]} · Severidad:{' '}
                        <strong>{FEEDBACK_SEVERITY_LABELS[item.severity]}</strong> ·{' '}
                        {item.createdAtIso.slice(0, 10)}
                        {item.resolvedByUid ? ` · Cerrado por: ${item.resolvedByUid.slice(0, 10)}…` : ''}
                      </p>
                    </div>
                    <span className={`pilot-status-tag status-${item.status}`}>
                      {FEEDBACK_STATUS_LABELS[item.status]}
                    </span>
                  </div>
                  <p>{item.description}</p>
                  {item.stepsToReproduce ? (
                    <p className="muted">
                      <strong>Pasos:</strong> {item.stepsToReproduce}
                    </p>
                  ) : null}

                  <label className="pp-label">
                    Notas de seguimiento administrativo
                    <input
                      type="text"
                      className="pp-input"
                      maxLength={500}
                      placeholder="Registra diagnóstico, corrección o respuesta interna…"
                      value={adminNotesByFeedback[item.id] ?? item.adminNotes ?? ''}
                      onChange={(e) =>
                        setAdminNotesByFeedback((prev) => ({
                          ...prev,
                          [item.id]: e.target.value,
                        }))
                      }
                    />
                  </label>

                  {confirmingDiscard ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar descarte de reporte">
                      <p>
                        ¿Confirmas descartar el reporte <strong>{item.title}</strong>? Quedará registrado en el historial para auditoría.
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn is-danger"
                          disabled={Boolean(feedbackBusyId)}
                          onClick={() => void handleUpdateFeedbackStatus(item, 'descartado')}
                        >
                          <XCircle size={14} aria-hidden="true" />
                          <span>Confirmar descarte</span>
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setPendingFeedbackDiscardId(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="controls">
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={Boolean(feedbackBusyId) || item.status === 'en_revision'}
                        onClick={() => void handleUpdateFeedbackStatus(item, 'en_revision')}
                      >
                        <Activity size={14} aria-hidden="true" />
                        <span>En revisión</span>
                      </button>
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={Boolean(feedbackBusyId) || item.status === 'resuelto'}
                        onClick={() => void handleUpdateFeedbackStatus(item, 'resuelto')}
                      >
                        <CheckCircle2 size={14} aria-hidden="true" />
                        <span>Marcar resuelto</span>
                      </button>
                      <button
                        type="button"
                        className="pp-btn alt"
                        disabled={Boolean(feedbackBusyId) || item.status === 'descartado'}
                        onClick={() => setPendingFeedbackDiscardId(item.id)}
                      >
                        <XCircle size={14} aria-hidden="true" />
                        <span>Descartar</span>
                      </button>
                    </div>
                  )}
                </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="pilot-admin-section">
      <section className="card" aria-labelledby="pilotLegalDraftTitle">
        <div className="bar">
          <div>
            <h2 id="pilotLegalDraftTitle">Nuevo borrador de documento legal o consentimiento</h2>
            <p className="muted">
              Flujo obligatorio de control: Borrador → En revisión → Aprobado → Publicado. Firestore Rules y la consola bloquean publicar borradores sin revisión aprobada previa.
            </p>
          </div>
          <span className="pilot-count-tag">
            <Lock size={14} aria-hidden="true" />
            Revisión obligatoria
          </span>
        </div>

        <form onSubmit={(e) => void handleCreateLegalDraft(e)} className="pilot-legal-draft-form">
          <div className="pilot-feedback-select-grid">
            <label className="pp-label">
              Tipo de documento
              <select
                id="legalDraftTypeSelect"
                className="pp-select"
                value={legalDocType}
                onChange={(e) => setLegalDocType(e.target.value as LegalDocumentType)}
              >
                {Object.entries(LEGAL_DOC_TYPE_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>
            </label>

            <label className="pp-label">
              Versión *
              <input
                id="legalDraftVersionInput"
                type="text"
                className="pp-input"
                maxLength={24}
                required
                placeholder="Ej. 1.1"
                value={legalVersion}
                onChange={(e) => setLegalVersion(e.target.value)}
              />
            </label>

            <label className="pp-label">
              Título *
              <input
                id="legalDraftTitleInput"
                type="text"
                className="pp-input"
                maxLength={120}
                required
                placeholder="Ej. Consentimiento Informado v1.1"
                value={legalTitle}
                onChange={(e) => setLegalTitle(e.target.value)}
              />
            </label>
          </div>

          <label className="pp-label">
            Resumen ejecutivo *
            <input
              id="legalDraftSummaryInput"
              type="text"
              className="pp-input"
              maxLength={300}
              required
              placeholder="Qué cambia en esta versión y alcance en la plataforma."
              value={legalSummary}
              onChange={(e) => setLegalSummary(e.target.value)}
            />
          </label>

          <label className="pp-label">
            Texto completo del documento *
            <textarea
              id="legalDraftBodyInput"
              className="pp-textarea"
              maxLength={8000}
              required
              placeholder="Redacta aquí las cláusulas, alcance del tratamiento de datos, revocación y canales de soporte…"
              value={legalBody}
              onChange={(e) => setLegalBody(e.target.value)}
            />
          </label>

          <label className="pilot-legal-check-row">
            <input
              type="checkbox"
              checked={legalRequiresReacceptance}
              onChange={(e) => setLegalRequiresReacceptance(e.target.checked)}
            />
            <span>Solicitar aceptación explícita de los usuarios al publicarse esta versión.</span>
          </label>

          {legalFeedback ? (
            <p className="auth-feedback-info" role="status">
              {legalFeedback}
            </p>
          ) : null}

          <div className="pilot-admin-form-submit">
            <button
              type="submit"
              id="legalCreateDraftBtn"
              className="pp-btn"
              disabled={legalBusyId === 'new_draft'}
            >
              <FilePlus2 size={15} aria-hidden="true" />
              <span>{legalBusyId === 'new_draft' ? 'Guardando borrador…' : 'Crear borrador legal'}</span>
            </button>
          </div>
        </form>
      </section>

      <section className="card" aria-labelledby="pilotLegalListTitle">
        <div className="bar">
          <div>
            <h2 id="pilotLegalListTitle">Versiones legales y estado de revisión</h2>
            <p className="muted">
              Ningún texto pasa a «Publicado» sin registro de revisor, fecha y notas de aprobación.
            </p>
          </div>
          <span className="pilot-count-tag tabular-nums">
            <FileCheck2 size={15} aria-hidden="true" />
            {legalDocs.length} versiones
          </span>
        </div>

        {legalDocs.length === 0 ? (
          <p className="muted">No hay versiones legales creadas aún en Firestore.</p>
        ) : (
          <div className="pilot-admin-list">
            {legalDocs.map((d) => {
              const publishCheck = validateLegalPublish(d);
              const acceptancesCount = acceptancesCountByDocId[d.id] || 0;
              return (
                <article key={d.id} className="pilot-admin-row-card">
                  <div className="pilot-admin-row-head">
                    <div>
                      <span className="pilot-faq-cat-tag">
                        {LEGAL_DOC_TYPE_LABELS[d.docType]} · v{d.version}
                      </span>
                      <h3>{d.title}</h3>
                      <p className="muted">{d.summary}</p>
                    </div>
                    <span className={`pilot-status-tag status-${d.status}`}>
                      {LEGAL_DOC_STATUS_LABELS[d.status]}
                    </span>
                  </div>

                  <div className="pilot-legal-body">{d.bodyMarkdown}</div>

                  <p className="muted tabular-nums">
                    Actualizado: {d.updatedAtIso.slice(0, 10)} · Aceptaciones registradas:{' '}
                    <strong>{acceptancesCount}</strong>
                    {d.reviewedAtIso
                      ? ` · Revisado por ${d.reviewerName || d.reviewerUid} el ${d.reviewedAtIso.slice(0, 10)}`
                      : ''}
                    {d.publishedAtIso
                      ? ` · Publicado el ${d.publishedAtIso.slice(0, 10)}`
                      : ''}
                  </p>

                  {d.status === 'en_revision' ? (
                    <label className="pp-label">
                      Acta / notas de revisión legal (requerido para aprobar)
                      <input
                        type="text"
                        className="pp-input"
                        maxLength={500}
                        placeholder="Ej. Verificado alcance de la plataforma, minimización de datos y revocación."
                        value={reviewNotesByDoc[d.id] ?? d.reviewNotes ?? ''}
                        onChange={(e) =>
                          setReviewNotesByDoc((prev) => ({
                            ...prev,
                            [d.id]: e.target.value,
                          }))
                        }
                      />
                    </label>
                  ) : null}

                  {pendingLegalConfirm?.docId === d.id ? (
                    <div className="zoovio-admin-confirm-box" role="alertdialog" aria-label="Confirmar acción legal">
                      <p>
                        {pendingLegalConfirm.action === 'publish'
                          ? `¿Confirmas publicar «${d.title}» v${d.version} como versión vigente?${d.requiresReacceptance ? ' Se solicitará nueva aceptación a los usuarios.' : ''}`
                          : `¿Confirmas archivar «${d.title}» v${d.version}? Dejará de estar disponible para nuevas aceptaciones.`}
                      </p>
                      <div className="controls">
                        <button
                          type="button"
                          className={pendingLegalConfirm.action === 'archive' ? 'pp-btn is-danger' : 'pp-btn'}
                          disabled={legalBusyId === d.id}
                          onClick={() =>
                            pendingLegalConfirm.action === 'publish'
                              ? void handlePublishLegalDoc(d)
                              : void handleArchiveLegalDoc(d)
                          }
                        >
                          {pendingLegalConfirm.action === 'publish' ? (
                            <ShieldAlert size={14} aria-hidden="true" />
                          ) : (
                            <XCircle size={14} aria-hidden="true" />
                          )}
                          <span>
                            {pendingLegalConfirm.action === 'publish'
                              ? 'Confirmar publicación'
                              : 'Confirmar archivo'}
                          </span>
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setPendingLegalConfirm(null)}
                        >
                          Cancelar
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="controls">
                      {d.status === 'borrador' ? (
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={legalBusyId === d.id}
                          onClick={() => void handleSendLegalToReview(d)}
                        >
                          <Send size={14} aria-hidden="true" />
                          <span>Enviar a revisión</span>
                        </button>
                      ) : null}

                      {d.status === 'en_revision' ? (
                        <button
                          type="button"
                          className="pp-btn"
                          disabled={legalBusyId === d.id}
                          onClick={() => void handleApproveLegalReview(d)}
                        >
                          <ClipboardCheck size={14} aria-hidden="true" />
                          <span>Aprobar revisión</span>
                        </button>
                      ) : null}

                      {d.status !== 'publicado' && d.status !== 'archivado' ? (
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={legalBusyId === d.id || !publishCheck.ok}
                          title={
                            publishCheck.ok
                              ? 'Publicar versión aprobada'
                              : publishCheck.error
                          }
                          onClick={() => setPendingLegalConfirm({ docId: d.id, action: 'publish' })}
                        >
                          <ShieldAlert size={14} aria-hidden="true" />
                          <span>
                            {publishCheck.ok
                              ? 'Publicar versión vigente'
                              : 'Publicar (requiere revisión aprobada)'}
                          </span>
                        </button>
                      ) : null}

                      {d.status !== 'archivado' ? (
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={legalBusyId === d.id}
                          onClick={() => setPendingLegalConfirm({ docId: d.id, action: 'archive' })}
                        >
                          <XCircle size={14} aria-hidden="true" />
                          <span>Archivar</span>
                        </button>
                      ) : null}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
