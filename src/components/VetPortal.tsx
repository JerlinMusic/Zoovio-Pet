import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  Building2,
  CalendarCheck2,
  Check,
  Clock,
  Eye,
  FileCheck2,
  FileText,
  XCircle,
} from 'lucide-react';
import { formatDateEs, sanitizeDocId } from '../lib/files';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ASSETS,
  FIELD_LIMITS,
  type Appointment,
  type ChatHealthStatus,
  type ChatMessage,
  type ChatMessageType,
  type ChatThread,
  type Clinic,
  type ExamConfirmation,
  type SharedPacket,
} from '../types/zoovioPet';
import { PacketQuickViewModal } from './PacketQuickViewModal';
import { RealTimeChatPanel } from './RealTimeChatPanel';
import { SafeImage } from './SafeImage';
import { VetDashboardPanel } from './VetDashboardPanel';

export type VetSection = 'tablero' | 'agenda' | 'fichas' | 'chat';

interface VetPortalProps {
  uid: string;
  userName: string;
  myClinic: Clinic | null;
  activeSection: VetSection;
  onChangeSection: (section: VetSection) => void;
  onSeedPilot: () => Promise<void>;
  seeding: boolean;
}

const APPT_STATUS_LABEL: Record<Appointment['status'], string> = {
  solicitada: 'Por confirmar',
  confirmada: 'Confirmada',
  reprogramada: 'Reprogramada',
  cancelada: 'Cancelada',
  completada: 'Completada',
};

const QUICK_VET_TEMPLATES = [
  'Confirmamos tu cita. Por favor trae a tu mascota con 8 horas de ayuno.',
  'Revisamos los antecedentes y alergias compartidos. ¿Podrías confirmar si sigue tomando la medicación actual?',
  'Seguimiento post-consulta: cuéntanos cómo ha evolucionado la piel en los últimos 3 días.',
];

export function VetPortal({
  uid,
  userName,
  myClinic,
  activeSection,
  onChangeSection,
  onSeedPilot,
  seeding,
}: VetPortalProps) {
  // Clinic setup form state
  const [clinicName, setClinicName] = useState('');
  const [specialty, setSpecialty] = useState('Medicina general y dermatología');
  const [vetName, setVetName] = useState(userName || 'Dra. Camila Restrepo');
  const [city, setCity] = useState('Bogotá');
  const [address, setAddress] = useState('');
  const [hours, setHours] = useState('Lun–Sáb 08:00 – 19:00');
  const [clinicContact, setClinicContact] = useState('');
  const [savingClinic, setSavingClinic] = useState(false);

  // Clinic workspace data
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [packets, setPackets] = useState<SharedPacket[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [examConfirmations, setExamConfirmations] = useState<ExamConfirmation[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // UI state
  const [apptFilter, setApptFilter] = useState<'todas' | Appointment['status']>('todas');
  const [rescheduleId, setRescheduleId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState('');
  const [rescheduleTime, setRescheduleTime] = useState('');
  const [clinicNoteInput, setClinicNoteInput] = useState('');
  const [confirmingExamApptId, setConfirmingExamApptId] = useState<string | null>(null);
  const [examTitle, setExamTitle] = useState('');
  const [examDate, setExamDate] = useState(new Date().toISOString().slice(0, 10));
  const [examSummary, setExamSummary] = useState('');
  const [savingExam, setSavingExam] = useState(false);
  const [examNotice, setExamNotice] = useState<string | null>(null);
  const [viewingPacket, setViewingPacket] = useState<SharedPacket | null>(null);
  const [sendingMsg, setSendingMsg] = useState(false);

  useEffect(() => {
    const apptQ = query(collection(db, 'appointments'), where('clinicOwnerId', '==', uid));
    const unsubAppts = onSnapshot(
      apptQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
          .sort((a, b) => a.requestedDate.localeCompare(b.requestedDate));
        setAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const pktQ = query(collection(db, 'sharedPackets'), where('clinicOwnerId', '==', uid));
    const unsubPkts = onSnapshot(
      pktQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<SharedPacket, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setPackets(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'sharedPackets')
    );

    const thrQ = query(collection(db, 'chatThreads'), where('clinicOwnerId', '==', uid));
    const unsubThreads = onSnapshot(
      thrQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatThread, 'id'>) }))
          .sort((a, b) => (b.lastMessageAt?.toMillis?.() ?? 0) - (a.lastMessageAt?.toMillis?.() ?? 0));
        setThreads(list);
        if (list.length > 0) {
          setSelectedThreadId((prev) => (prev && list.some((t) => t.id === prev) ? prev : list[0].id));
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'chatThreads')
    );

    const examQ = query(collection(db, 'examConfirmations'), where('clinicOwnerId', '==', uid));
    const unsubExams = onSnapshot(
      examQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ExamConfirmation, 'id'>) }))
          .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0));
        setExamConfirmations(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'examConfirmations')
    );

    return () => {
      unsubAppts();
      unsubPkts();
      unsubThreads();
      unsubExams();
    };
  }, [uid]);

  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    const msgPath = `chatThreads/${selectedThreadId}/messages`;
    const msgQ = query(collection(db, msgPath), where('clinicOwnerId', '==', uid));
    const unsub = onSnapshot(
      msgQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }))
          .sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
        setMessages(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, msgPath)
    );
    return () => unsub();
  }, [selectedThreadId, uid]);

  const handleRegisterClinic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clinicName.trim() || !address.trim()) return;
    setSavingClinic(true);
    try {
      const clinicId = sanitizeDocId('clinic');
      await setDoc(doc(db, 'clinics', clinicId), {
        ownerId: uid,
        name: clinicName.trim().slice(0, FIELD_LIMITS.CLINIC_NAME_MAX),
        specialty: specialty.trim().slice(0, 100),
        address: address.trim().slice(0, 160),
        city: city.trim().slice(0, 60),
        hours: hours.trim().slice(0, 80),
        clinicContact: clinicContact.trim().slice(0, 60),
        vetName: vetName.trim().slice(0, 80),
        avatarUrl: ASSETS.VET_AVATAR,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'clinics');
    } finally {
      setSavingClinic(false);
    }
  };

  const handleUpdateAppointmentStatus = async (
    appt: Appointment,
    nextStatus: Appointment['status'],
    noteOverride?: string,
    newDate?: string,
    newTime?: string
  ) => {
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        status: nextStatus,
        requestedDate: newDate || appt.requestedDate,
        requestedTime: newTime || appt.requestedTime,
        clinicNotes: (noteOverride ?? appt.clinicNotes).slice(0, FIELD_LIMITS.APPT_NOTES_MAX),
        updatedAt: serverTimestamp(),
      });
      setRescheduleId(null);
      setClinicNoteInput('');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
    }
  };

  const handleConfirmMedicalExam = async (appt: Appointment) => {
    if (!examTitle.trim() || !myClinic) return;
    setSavingExam(true);
    setExamNotice(null);
    const examId = sanitizeDocId('exam');
    try {
      await setDoc(doc(db, 'examConfirmations', examId), {
        ownerId: appt.ownerId,
        petId: appt.petId,
        petName: appt.petName,
        clinicId: appt.clinicId,
        clinicName: appt.clinicName || myClinic.name,
        clinicOwnerId: uid,
        appointmentId: appt.id,
        examTitle: examTitle.trim().slice(0, FIELD_LIMITS.EXAM_TITLE_MAX),
        examDate: examDate || new Date().toISOString().slice(0, 10),
        summary: examSummary.trim().slice(0, FIELD_LIMITS.EXAM_SUMMARY_MAX),
        status: 'confirmado',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setConfirmingExamApptId(null);
      setExamTitle('');
      setExamSummary('');
      setExamNotice(
        `Examen "${examTitle.trim()}" confirmado para ${appt.petName}. Se envió alerta automática al tutor.`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `examConfirmations/${examId}`);
    } finally {
      setSavingExam(false);
    }
  };

  const handleMarkPacketReviewed = async (packetId: string) => {
    try {
      await updateDoc(doc(db, 'sharedPackets', packetId), {
        status: 'revisado',
        updatedAt: serverTimestamp(),
      });
      setViewingPacket((prev) => (prev && prev.id === packetId ? { ...prev, status: 'revisado' } : prev));
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `sharedPackets/${packetId}`);
    }
  };

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const handleSendVetChat = async ({
    text,
    messageType,
    healthStatus,
  }: {
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
  }) => {
    if (!activeThread) return;
    const cleanText = text.trim().slice(0, FIELD_LIMITS.CHAT_TEXT_MAX);
    if (!cleanText) return;
    setSendingMsg(true);
    try {
      const msgId = sanitizeDocId('msg');
      await setDoc(doc(db, 'chatThreads', activeThread.id, 'messages', msgId), {
        threadId: activeThread.id,
        ownerId: activeThread.ownerId,
        clinicOwnerId: activeThread.clinicOwnerId,
        senderId: uid,
        senderName: (myClinic?.vetName || userName).slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        senderRole: 'vet',
        messageType,
        healthStatus,
        text: cleanText,
        attachmentPacketId: '',
        attachmentTitle: '',
        createdAt: serverTimestamp(),
      });

      const statusPrefix =
        messageType === 'confirmacion_salud' && healthStatus
          ? `[Estado: ${
              healthStatus === 'estable'
                ? 'Estable'
                : healthStatus === 'en_observacion'
                ? 'En observación'
                : 'Requiere atención'
            }] `
          : '';

      await updateDoc(doc(db, 'chatThreads', activeThread.id), {
        lastMessage: `${statusPrefix}${cleanText}`.slice(0, 300),
        lastSenderRole: 'vet',
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chatThreads/${activeThread.id}/messages`);
    } finally {
      setSendingMsg(false);
    }
  };

  if (!myClinic) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-xl bg-teal-50 text-teal-700 flex items-center justify-center">
            <Building2 className="w-5 h-5" />
          </div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Configura el espacio de tu clínica veterinaria
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Desde aquí podrás gestionar citas, revisar los antecedentes y archivos que envían las
            familias y responder por chat. También puedes cargar el entorno completo de ejemplo.
          </p>
        </div>

        <form onSubmit={handleRegisterClinic} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Nombre de la clínica *
              </label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.CLINIC_NAME_MAX}
                value={clinicName}
                onChange={(e) => setClinicName(e.target.value)}
                placeholder="Ej. Clínica Veterinaria Bosque Verde"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Veterinario responsable *
              </label>
              <input
                type="text"
                required
                maxLength={80}
                value={vetName}
                onChange={(e) => setVetName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Especialidad *</label>
              <input
                type="text"
                required
                maxLength={100}
                value={specialty}
                onChange={(e) => setSpecialty(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Ciudad *</label>
              <input
                type="text"
                required
                maxLength={60}
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Dirección *</label>
              <input
                type="text"
                required
                maxLength={160}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Ej. Calle 72 # 14-38"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Horario *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={hours}
                onChange={(e) => setHours(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contacto de recepción
              </label>
              <input
                type="text"
                maxLength={60}
                value={clinicContact}
                onChange={(e) => setClinicContact(e.target.value)}
                placeholder="Teléfono o correo de la clínica"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={savingClinic}
              className="px-5 py-3 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
            >
              {savingClinic ? 'Guardando...' : 'Registrar clínica'}
            </button>
            <button
              type="button"
              disabled={seeding}
              onClick={onSeedPilot}
              className="px-5 py-3 min-h-[44px] rounded-xl border border-slate-200 bg-white text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            >
              {seeding ? 'Cargando...' : 'Cargar datos de ejemplo'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  const pendingAppts = appointments.filter((a) => a.status === 'solicitada').length;
  const confirmedAppts = appointments.filter((a) => a.status === 'confirmada').length;
  const unreviewedPackets = packets.filter((p) => p.status === 'activo').length;

  const filteredAppointments = appointments.filter(
    (a) => apptFilter === 'todas' || a.status === apptFilter
  );

  return (
    <div className="space-y-6">
      {/* Clinic Banner */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <SafeImage
            src={myClinic.avatarUrl}
            alt={myClinic.vetName}
            className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200"
            fallbackType="clinic"
          />
          <div className="min-w-0 space-y-1">
            <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-900 truncate">
              {myClinic.name}
            </h1>
            <p className="text-sm text-slate-600 truncate">
              {myClinic.vetName} · {myClinic.specialty}
            </p>
            <p className="text-xs text-slate-500 truncate">
              {myClinic.address}, {myClinic.city} · {myClinic.hours}
            </p>
          </div>
        </div>
      </section>

      {/* Stats Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-amber-700">Citas por confirmar</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{pendingAppts}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-emerald-700">Citas confirmadas</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{confirmedAppts}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-teal-700">Fichas por revisar</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{unreviewedPackets}</p>
        </div>
        <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
          <p className="text-xs font-medium text-slate-600">Conversaciones activas</p>
          <p className="text-2xl font-bold text-slate-900 tabular-nums">{threads.length}</p>
        </div>
      </div>

      {/* SECTION 0: TABLERO DE CONTROL CLÍNICO */}
      {activeSection === 'tablero' ? (
        <VetDashboardPanel
          appointments={appointments}
          packets={packets}
          examConfirmations={examConfirmations}
          onGoToAgenda={() => onChangeSection('agenda')}
          onSeedPilot={onSeedPilot}
          seeding={seeding}
        />
      ) : null}

      {/* SECTION 1: AGENDA DE CITAS */}
      {activeSection === 'agenda' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Agenda de citas</h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Revisa la ficha clínica antes de atender y confirma, reprograma o cancela el horario.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
              {(['todas', 'solicitada', 'confirmada', 'reprogramada', 'completada'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setApptFilter(st)}
                    className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      apptFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'todas' ? 'Todas' : APPT_STATUS_LABEL[st]}
                  </button>
                )
              )}
            </div>
          </div>

          {examNotice ? (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs sm:text-sm text-emerald-900">
              {examNotice}
            </div>
          ) : null}

          {filteredAppointments.length === 0 ? (
            <div className="py-12 text-center border-t border-slate-100 space-y-2">
              <CalendarCheck2 className="w-8 h-8 text-teal-700 mx-auto" />
              <p className="text-sm font-medium text-slate-900">No hay citas en este filtro</p>
              <p className="text-xs text-slate-500">
                Cuando un dueño solicite una consulta para tu clínica aparecerá aquí.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {filteredAppointments.map((appt) => {
                const linkedPacket = packets.find((p) => p.id === appt.packetId);
                const isEditingSlot = rescheduleId === appt.id;
                const isConfirmingExam = confirmingExamApptId === appt.id;
                const isTerminal = appt.status === 'cancelada' || appt.status === 'completada';
                const apptExams = examConfirmations.filter((ex) => ex.appointmentId === appt.id);

                return (
                  <div key={appt.id} className="py-5 space-y-3">
                    <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span className="font-mono tabular-nums font-semibold text-slate-800">
                            {formatDateEs(appt.requestedDate)} · {appt.requestedTime}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>Tutor: {appt.ownerName}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`font-semibold ${
                              appt.status === 'confirmada'
                                ? 'text-emerald-700'
                                : appt.status === 'cancelada'
                                ? 'text-red-700'
                                : appt.status === 'solicitada' || appt.status === 'reprogramada'
                                ? 'text-amber-700'
                                : 'text-slate-700'
                            }`}
                          >
                            {APPT_STATUS_LABEL[appt.status]}
                          </span>
                        </div>
                        <h3 className="text-base font-semibold text-slate-900">
                          {appt.petName} ({appt.petSpecies}) — {appt.reason}
                        </h3>
                        {appt.ownerNotes ? (
                          <p className="text-sm text-slate-600">Nota de la familia: {appt.ownerNotes}</p>
                        ) : null}
                        {appt.clinicNotes ? (
                          <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 inline-block">
                            Indicación clínica enviada: {appt.clinicNotes}
                          </p>
                        ) : null}
                        {apptExams.length > 0 ? (
                          <p className="text-xs text-teal-800 font-medium tabular-nums">
                            Exámenes confirmados:{' '}
                            {apptExams
                              .map((ex) => `${ex.examTitle} (${formatDateEs(ex.examDate)})`)
                              .join(' · ')}
                          </p>
                        ) : null}
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {linkedPacket ? (
                          <button
                            type="button"
                            onClick={() => setViewingPacket(linkedPacket)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                          >
                            <Eye className="w-4 h-4 text-teal-700" />
                            Revisar ficha médica
                          </button>
                        ) : null}

                        {!isTerminal ? (
                          <>
                            {appt.status !== 'confirmada' ? (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateAppointmentStatus(
                                    appt,
                                    'confirmada',
                                    appt.clinicNotes ||
                                      'Horario confirmado. Los esperamos 10 minutos antes.'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                              >
                                <Check className="w-4 h-4" />
                                Confirmar
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  handleUpdateAppointmentStatus(
                                    appt,
                                    'completada',
                                    appt.clinicNotes || 'Consulta realizada y registrada.'
                                  )
                                }
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800 whitespace-nowrap"
                              >
                                <Check className="w-4 h-4" />
                                Marcar atendida
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => {
                                setRescheduleId(isEditingSlot ? null : appt.id);
                                setRescheduleDate(appt.requestedDate);
                                setRescheduleTime(appt.requestedTime);
                                setClinicNoteInput(appt.clinicNotes);
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              <Clock className="w-4 h-4" />
                              Reprogramar
                            </button>

                            <button
                              type="button"
                              onClick={() =>
                                handleUpdateAppointmentStatus(
                                  appt,
                                  'cancelada',
                                  'Cita cancelada por disponibilidad de agenda. Escríbenos por el chat para reagendar.'
                                )
                              }
                              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap"
                            >
                              <XCircle className="w-4 h-4" />
                              Cancelar
                            </button>
                          </>
                        ) : null}
                        {appt.status !== 'cancelada' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmingExamApptId(isConfirmingExam ? null : appt.id);
                              setRescheduleId(null);
                              setExamTitle('');
                              setExamDate(new Date().toISOString().slice(0, 10));
                              setExamSummary('');
                            }}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-teal-700/30 bg-teal-50 text-xs font-semibold text-teal-800 hover:bg-teal-100/70 whitespace-nowrap"
                          >
                            <FileCheck2 className="w-4 h-4" />
                            Confirmar examen
                          </button>
                        ) : null}
                      </div>
                    </div>

                    {isEditingSlot ? (
                      <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Nueva fecha
                          </label>
                          <input
                            type="date"
                            value={rescheduleDate}
                            onChange={(e) => setRescheduleDate(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Nueva hora
                          </label>
                          <input
                            type="time"
                            value={rescheduleTime}
                            onChange={(e) => setRescheduleTime(e.target.value)}
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-medium text-slate-700 mb-1">
                            Indicación para el tutor
                          </label>
                          <input
                            type="text"
                            maxLength={FIELD_LIMITS.APPT_NOTES_MAX}
                            value={clinicNoteInput}
                            onChange={(e) => setClinicNoteInput(e.target.value)}
                            placeholder="Ej. Te proponemos este horario..."
                            className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateAppointmentStatus(
                              appt,
                              'reprogramada',
                              clinicNoteInput || 'Horario reprogramado por la clínica.',
                              rescheduleDate,
                              rescheduleTime
                            )
                          }
                          className="min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                        >
                          Guardar cambio
                        </button>
                      </div>
                    ) : null}

                    {isConfirmingExam ? (
                      <div className="bg-teal-50/50 border border-teal-700/20 rounded-xl p-4 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-xs font-semibold text-slate-900">
                            Confirmar nuevo examen médico para {appt.petName}
                          </p>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {['Cuadro hemático completo', 'Raspado dermatológico', 'Perfil bioquímico'].map(
                              (preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => setExamTitle(preset)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  {preset}
                                </button>
                              )
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                          <div className="sm:col-span-2">
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Nombre del examen *
                            </label>
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.EXAM_TITLE_MAX}
                              value={examTitle}
                              onChange={(e) => setExamTitle(e.target.value)}
                              placeholder="Ej. Cuadro hemático completo"
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-medium text-slate-700 mb-1">
                              Fecha de confirmación *
                            </label>
                            <input
                              type="date"
                              value={examDate}
                              onChange={(e) => setExamDate(e.target.value)}
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm tabular-nums"
                            />
                          </div>
                          <div>
                            <button
                              type="button"
                              disabled={savingExam || !examTitle.trim()}
                              onClick={() => void handleConfirmMedicalExam(appt)}
                              className="w-full min-h-[40px] px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 disabled:opacity-60 whitespace-nowrap"
                            >
                              {savingExam ? 'Confirmando...' : 'Confirmar y notificar'}
                            </button>
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="text"
                              maxLength={FIELD_LIMITS.EXAM_SUMMARY_MAX}
                              value={examSummary}
                              onChange={(e) => setExamSummary(e.target.value)}
                              placeholder="Resumen clínico opcional para el tutor (ej. Resultados listos y dentro de rango)."
                              className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-sm"
                            />
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* SECTION 2: FICHAS RECIBIDAS */}
      {activeSection === 'fichas' ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div>
            <h2 className="font-display text-xl font-bold text-slate-900">
              Fichas y documentos compartidos por familias
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Antecedentes previos, alergias y archivos clínicos enviados antes de la consulta.
            </p>
          </div>

          {packets.length === 0 ? (
            <div className="py-12 text-center border-t border-slate-100 space-y-2">
              <FileText className="w-8 h-8 text-teal-700 mx-auto" />
              <p className="text-sm font-medium text-slate-900">
                Aún no han compartido fichas con tu clínica
              </p>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {packets.map((pkt) => (
                <div
                  key={pkt.id}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <SafeImage
                      src={pkt.petPhotoUrl}
                      alt={pkt.petName}
                      className="w-12 h-12 rounded-xl object-cover shrink-0 border border-slate-200"
                      fallbackType="pet"
                    />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-slate-800">{pkt.petName}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {pkt.petSpecies} · {pkt.petBreed}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            pkt.status === 'revisado'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-amber-700 font-semibold'
                          }
                        >
                          {pkt.status === 'revisado' ? 'Revisada' : 'Pendiente de revisión'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900 truncate">{pkt.reason}</p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {pkt.allergiesSnapshot.length} alergias · {pkt.medicationsSnapshot.length}{' '}
                        medicamentos · {pkt.attachedDocumentTitles.length} archivos adjuntos
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => setViewingPacket(pkt)}
                    className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
                  >
                    <Eye className="w-4 h-4" />
                    Abrir ficha completa
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* SECTION 3: CHAT EN TIEMPO REAL Y CONFIRMACIÓN DE ESTADO DE SALUD */}
      {activeSection === 'chat' ? (
        <RealTimeChatPanel
          viewerRole="vet"
          threads={threads}
          selectedThreadId={selectedThreadId}
          onSelectThread={setSelectedThreadId}
          messages={messages}
          packets={packets}
          onViewPacket={setViewingPacket}
          onSendMessage={handleSendVetChat}
          sending={sendingMsg}
          quickTemplates={QUICK_VET_TEMPLATES}
        />
      ) : null}

      <PacketQuickViewModal
        packet={viewingPacket}
        onClose={() => setViewingPacket(null)}
        onMarkReviewed={handleMarkPacketReviewed}
        isClinicView
      />
    </div>
  );
}
