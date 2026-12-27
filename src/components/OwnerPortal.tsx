import { DocumentPreviewAction } from './DocumentPreviewAction';
import './zoovioPet/workspace-experience.css';
import React, { useEffect, useMemo, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AlertCircle,
  Bell,
  BellOff,
  BellRing,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileCheck2,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MessageSquare,
  Pencil,
  Pill,
  Plus,
  Search,
  Share2,
  ShieldCheck,
  Stethoscope,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { calculateAgeLabel, formatDateEs, processUploadedFile, sanitizeDocId } from '../lib/files';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  formatReminderDateTimeEs,
  getReminderSlotKey,
  getReminderTriggerDate,
  isReminderCurrentlyDue,
  loadReminderMap,
  REMINDER_LEAD_OPTIONS,
  saveReminderMap,
  type LocalReminderConfig,
  type ReminderLeadMinutes,
} from '../lib/reminders';
import {
  formatVaccineCountdownEs,
  type UpcomingVaccineAlertItem,
} from '../lib/vaccineAlerts';
import {
  FIELD_LIMITS,
  type Appointment,
  type ChatHealthStatus,
  type ChatMessage,
  type ChatMessageType,
  type ChatThread,
  type Clinic,
  type DocumentAvailability,
  type DocumentType,
  type ExamConfirmation,
  type MedicalRecord,
  type Pet,
  type PetDocument,
  type RecordCategory,
  type RecordStatus,
  type SharedPacket,
} from '../types/zoovioPet';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { PacketQuickViewModal } from './PacketQuickViewModal';
import { RealTimeChatPanel } from './RealTimeChatPanel';
import { SafeImage } from './SafeImage';

export type OwnerSection = 'historial' | 'documentos' | 'compartir' | 'citas_chat';

interface OwnerPortalProps {
  uid: string;
  userName: string;
  pets: Pet[];
  selectedPetId: string | null;
  onSelectPet: (petId: string) => void;
  clinics: Clinic[];
  activeSection: OwnerSection;
  onChangeSection: (section: OwnerSection) => void;
  onOpenNewPetModal: () => void;
  onEditPet: (pet: Pet) => void;
  onSeedPilot: () => Promise<void>;
  seeding: boolean;
  examConfirmations?: ExamConfirmation[];
  upcomingVaccineAlerts?: UpcomingVaccineAlertItem[];
  pushEnabled?: boolean;
  onOpenPushModal?: () => void;
  onTriggerLabExamAlert?: (params: {
    docId: string;
    docTitle: string;
    petId: string;
    petName: string;
    clinicSource: string;
    date: string;
  }) => Promise<void>;
}

const CATEGORY_LABEL: Record<RecordCategory, string> = {
  vacuna: 'Vacuna',
  desparasitacion: 'Desparasitación',
  alergia: 'Alergia',
  medicamento: 'Medicamento',
  tratamiento: 'Tratamiento',
  consulta: 'Consulta',
  diagnostico: 'Diagnóstico',
  examen: 'Examen',
  resultado: 'Resultado',
  cirugia: 'Cirugía',
  hospitalizacion: 'Hospitalización',
  control: 'Control',
  procedimiento: 'Procedimiento',
};

const RECORD_STATUS_LABEL: Record<RecordStatus, string> = {
  vigente: 'Vigente',
  pendiente: 'Pendiente',
  completado: 'Completado',
  critico: 'Alerta importante',
};

const DOC_TYPE_LABEL: Record<DocumentType, string> = {
  carne_vacunas: 'Carné de vacunación',
  formula: 'Fórmula médica',
  laboratorio: 'Resultado de laboratorio',
  resumen_atencion: 'Resumen de atención',
  otro: 'Otro documento',
};

const AVAILABILITY_LABEL: Record<DocumentAvailability, string> = {
  disponible: 'Disponible',
  pendiente_solicitar: 'Pendiente por solicitar',
  pendiente_recibir: 'Pendiente por recibir',
};

const APPT_STATUS_LABEL: Record<Appointment['status'], string> = {
  solicitada: 'Pendiente de confirmación',
  confirmada: 'Confirmada',
  reprogramada: 'Reprogramada por clínica',
  cancelada: 'Cancelada',
  completada: 'Completada',
};

export function OwnerPortal({
  uid,
  userName,
  pets,
  selectedPetId,
  onSelectPet,
  clinics,
  activeSection,
  onChangeSection,
  onOpenNewPetModal,
  onEditPet,
  onSeedPilot,
  seeding,
  examConfirmations = [],
  upcomingVaccineAlerts = [],
  pushEnabled = false,
  onOpenPushModal,
  onTriggerLabExamAlert,
}: OwnerPortalProps) {
  const activePet = useMemo(
    () => pets.find((p) => p.id === selectedPetId) || pets[0] || null,
    [pets, selectedPetId]
  );

  // Subcollection states for activePet
  const [records, setRecords] = useState<MedicalRecord[]>([]);
  const [documents, setDocuments] = useState<PetDocument[]>([]);
  const [packets, setPackets] = useState<SharedPacket[]>([]);
  const [appointments, setAppointments] = useState<Appointment[]>([]);
  const [threads, setThreads] = useState<ChatThread[]>([]);
  const [selectedThreadId, setSelectedThreadId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  // Filters
  const [historialView, setHistorialView] = useState<'linea_tiempo' | 'registros'>('linea_tiempo');
  const [timelineFilter, setTimelineFilter] = useState<'todas' | 'proximas' | 'previas'>('todas');
  const [recordFilter, setRecordFilter] = useState<'todos' | RecordCategory>('todos');
  const [recordSearch, setRecordSearch] = useState('');
  const [docViewMode, setDocViewMode] = useState<'galeria' | 'lista'>('galeria');
  const [docFilter, setDocFilter] = useState<'todos' | DocumentAvailability>('todos');
  const [docTypeFilter, setDocTypeFilter] = useState<'todos' | DocumentType>('todos');
  const [docSearch, setDocSearch] = useState('');
  const [docDateFilter, setDocDateFilter] = useState('');
  const [editingDoc, setEditingDoc] = useState<PetDocument | null>(null);

  // Record modal state
  const [recordModalOpen, setRecordModalOpen] = useState(false);
  const [editingRecord, setEditingRecord] = useState<MedicalRecord | null>(null);
  const [recCategory, setRecCategory] = useState<RecordCategory>('vacuna');
  const [recTitle, setRecTitle] = useState('');
  const [recDate, setRecDate] = useState(new Date().toISOString().slice(0, 10));
  const [recClinic, setRecClinic] = useState('');
  const [recDose, setRecDose] = useState('');
  const [recNextDue, setRecNextDue] = useState('');
  const [recStatus, setRecStatus] = useState<RecordStatus>('vigente');
  const [recNotes, setRecNotes] = useState('');
  const [savingRecord, setSavingRecord] = useState(false);

  // Document modal state
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docTitle, setDocTitle] = useState('');
  const [docType, setDocType] = useState<DocumentType>('carne_vacunas');
  const [docAvail, setDocAvail] = useState<DocumentAvailability>('disponible');
  const [docDate, setDocDate] = useState(new Date().toISOString().slice(0, 10));
  const [docClinic, setDocClinic] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [docFileName, setDocFileName] = useState('');
  const [docMimeType, setDocMimeType] = useState('');
  const [docDataUrl, setDocDataUrl] = useState('');
  const [docError, setDocError] = useState<string | null>(null);
  const [savingDoc, setSavingDoc] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<PetDocument | null>(null);

  // Share packet builder state
  const [shareClinicId, setShareClinicId] = useState('');
  const [shareReason, setShareReason] = useState('');
  const [shareNotes, setShareNotes] = useState('');
  const [selectedAllergyIds, setSelectedAllergyIds] = useState<string[]>([]);
  const [selectedMedIds, setSelectedMedIds] = useState<string[]>([]);
  const [selectedVaccineIds, setSelectedVaccineIds] = useState<string[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);
  const [savingPacket, setSavingPacket] = useState(false);
  const [packetNotice, setPacketNotice] = useState<string | null>(null);
  const [viewingPacket, setViewingPacket] = useState<SharedPacket | null>(null);

  // Appointment & chat state
  const [apptClinicId, setApptClinicId] = useState('');
  const [apptPacketId, setApptPacketId] = useState('');
  const [apptDate, setApptDate] = useState('2026-11-24');
  const [apptTime, setApptTime] = useState('10:00');
  const [apptReason, setApptReason] = useState('');
  const [apptOwnerNotes, setApptOwnerNotes] = useState('');
  const [savingAppt, setSavingAppt] = useState(false);
  const [apptNotice, setApptNotice] = useState<string | null>(null);

  const [citasChatTab, setCitasChatTab] = useState<'chat' | 'citas'>('chat');
  const [sendingMsg, setSendingMsg] = useState(false);
  const [dismissedVaccineKeys, setDismissedVaccineKeys] = useState<string[]>([]);

  // Local appointment reminders state
  const [reminderMap, setReminderMap] = useState<Record<string, LocalReminderConfig>>(() =>
    loadReminderMap(uid)
  );
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [previewReminderAppt, setPreviewReminderAppt] = useState<Appointment | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | 'unsupported'>(
    () =>
      typeof window !== 'undefined' && 'Notification' in window
        ? window.Notification.permission
        : 'unsupported'
  );

  // Reload reminder preferences when uid changes
  useEffect(() => {
    setReminderMap(loadReminderMap(uid));
  }, [uid]);

  // Tick every 30 seconds to evaluate local reminder windows
  useEffect(() => {
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Default clinic selectors when clinics load
  useEffect(() => {
    if (clinics.length > 0) {
      if (!shareClinicId) setShareClinicId(clinics[0].id);
      if (!apptClinicId) setApptClinicId(clinics[0].id);
    }
  }, [clinics, shareClinicId, apptClinicId]);

  // Listen to pet records & documents
  useEffect(() => {
    if (!activePet) {
      setRecords([]);
      setDocuments([]);
      return;
    }

    const recPath = `pets/${activePet.id}/records`;
    const recQ = query(collection(db, recPath), where('ownerId', '==', uid));
    const unsubRecs = onSnapshot(
      recQ,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<MedicalRecord, 'id'>) }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setRecords(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, recPath)
    );

    const docPath = `pets/${activePet.id}/documents`;
    const docQ = query(collection(db, docPath), where('ownerId', '==', uid));
    const unsubDocs = onSnapshot(
      docQ,
      (snap) => {
        const items = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<PetDocument, 'id'>) }))
          .sort((a, b) => b.date.localeCompare(a.date));
        setDocuments(items);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, docPath)
    );

    return () => {
      unsubRecs();
      unsubDocs();
    };
  }, [activePet, uid]);

  // Pre-select relevant clinical items when activePet records/documents change
  useEffect(() => {
    setSelectedAllergyIds(records.filter((r) => r.category === 'alergia').map((r) => r.id));
    setSelectedMedIds(
      records.filter((r) => r.category === 'medicamento' && r.status !== 'completado').map((r) => r.id)
    );
    setSelectedVaccineIds(records.filter((r) => r.category === 'vacuna').slice(0, 3).map((r) => r.id));
    setSelectedDocIds(documents.filter((d) => d.availability === 'disponible').map((d) => d.id));
  }, [activePet?.id, records.length, documents.length]);

  // Listen to owner's shared packets, appointments, and chat threads
  useEffect(() => {
    const pktQ = query(collection(db, 'sharedPackets'), where('ownerId', '==', uid));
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

    const apptQ = query(collection(db, 'appointments'), where('ownerId', '==', uid));
    const unsubAppts = onSnapshot(
      apptQ,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...(d.data() as Omit<Appointment, 'id'>) }))
          .sort((a, b) => b.requestedDate.localeCompare(a.requestedDate));
        setAppointments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'appointments')
    );

    const thrQ = query(collection(db, 'chatThreads'), where('ownerId', '==', uid));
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

    return () => {
      unsubPkts();
      unsubAppts();
      unsubThreads();
    };
  }, [uid]);

  // Listen to messages of active thread
  useEffect(() => {
    if (!selectedThreadId) {
      setMessages([]);
      return;
    }
    const msgPath = `chatThreads/${selectedThreadId}/messages`;
    const msgQ = query(collection(db, msgPath), where('ownerId', '==', uid));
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

  // Filtered records
  const filteredRecords = useMemo(() => {
    const q = recordSearch.trim().toLowerCase();
    return records.filter((rec) => {
      if (recordFilter !== 'todos' && rec.category !== recordFilter) return false;
      if (!q) return true;
      return (
        rec.title.toLowerCase().includes(q) ||
        rec.clinicOrVet.toLowerCase().includes(q) ||
        rec.notes.toLowerCase().includes(q)
      );
    });
  }, [records, recordFilter, recordSearch]);

  const filteredDocuments = useMemo(() => {
    const q = docSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (docFilter !== 'todos' && d.availability !== docFilter) return false;
      if (docTypeFilter !== 'todos' && d.docType !== docTypeFilter) return false;
      if (docDateFilter && d.date !== docDateFilter) return false;
      if (!q) return true;
      const formattedDate = formatDateEs(d.date).toLowerCase();
      const typeLabel = DOC_TYPE_LABEL[d.docType].toLowerCase();
      return (
        d.title.toLowerCase().includes(q) ||
        d.clinicSource.toLowerCase().includes(q) ||
        d.fileName.toLowerCase().includes(q) ||
        d.notes.toLowerCase().includes(q) ||
        d.date.toLowerCase().includes(q) ||
        formattedDate.includes(q) ||
        typeLabel.includes(q)
      );
    });
  }, [documents, docFilter, docTypeFilter, docDateFilter, docSearch]);

  const groupedGalleryDocuments = useMemo(() => {
    const order: DocumentType[] = [
      'carne_vacunas',
      'laboratorio',
      'formula',
      'resumen_atencion',
      'otro',
    ];
    return order
      .map((type) => ({
        type,
        label: DOC_TYPE_LABEL[type],
        items: filteredDocuments.filter((d) => d.docType === type),
      }))
      .filter((group) => group.items.length > 0);
  }, [filteredDocuments]);

  const activeThread = useMemo(
    () => threads.find((t) => t.id === selectedThreadId) || null,
    [threads, selectedThreadId]
  );

  const upcomingAppointments = useMemo(() => {
    if (!activePet) return [];
    return appointments
      .filter(
        (a) =>
          a.petId === activePet.id &&
          (a.status === 'solicitada' || a.status === 'confirmada' || a.status === 'reprogramada')
      )
      .sort((a, b) =>
        `${a.requestedDate}T${a.requestedTime}`.localeCompare(
          `${b.requestedDate}T${b.requestedTime}`
        )
      );
  }, [appointments, activePet]);

  const pastConsultations = useMemo(() => {
    if (!activePet) return [];
    const recordEntries = records
      .filter((r) => r.category === 'consulta')
      .map((r) => ({
        id: `rec_${r.id}`,
        kind: 'record' as const,
        date: r.date,
        time: '',
        title: r.title,
        clinicOrVet: r.clinicOrVet,
        statusLabel: RECORD_STATUS_LABEL[r.status],
        statusTone: r.status === 'critico' ? 'critico' : 'completado',
        detail: r.severityOrDose,
        nextDueDate: r.nextDueDate,
        notes: r.notes,
        record: r,
        appointment: null as Appointment | null,
      }));

    const apptEntries = appointments
      .filter(
        (a) =>
          a.petId === activePet.id &&
          (a.status === 'completada' || a.status === 'cancelada')
      )
      .map((a) => ({
        id: `appt_${a.id}`,
        kind: 'appointment' as const,
        date: a.requestedDate,
        time: a.requestedTime,
        title: a.reason,
        clinicOrVet: a.clinicName,
        statusLabel: APPT_STATUS_LABEL[a.status],
        statusTone: a.status === 'cancelada' ? 'cancelada' : 'completado',
        detail: '',
        nextDueDate: '',
        notes: a.clinicNotes || a.ownerNotes,
        record: null as MedicalRecord | null,
        appointment: a,
      }));

    return [...recordEntries, ...apptEntries].sort((a, b) => b.date.localeCompare(a.date));
  }, [records, appointments, activePet]);

  const dueReminders = useMemo(() => {
    return appointments.filter((appt) =>
      isReminderCurrentlyDue(appt, reminderMap[appt.id], nowMs)
    );
  }, [appointments, reminderMap, nowMs]);

  const hasEnabledReminders = useMemo(
    () => Object.values(reminderMap).some((cfg) => cfg.enabled),
    [reminderMap]
  );

  // Dispatch browser notification once per reminder window when granted
  useEffect(() => {
    if (notifPermission !== 'granted' || dueReminders.length === 0) return;

    let changed = false;
    const nextMap = { ...reminderMap };

    for (const appt of dueReminders) {
      const cfg = nextMap[appt.id];
      if (!cfg) continue;
      const slotKey = getReminderSlotKey(appt, cfg.leadMinutes);
      if (cfg.notifiedBrowserKey === slotKey) continue;

      try {
        new window.Notification(`Recordatorio Zoovio Pet · ${appt.petName}`, {
          body: `${appt.reason} en ${appt.clinicName} (${formatDateEs(appt.requestedDate)} · ${appt.requestedTime})`,
          tag: `petpass_appt_${appt.id}`,
        });
        nextMap[appt.id] = { ...cfg, notifiedBrowserKey: slotKey };
        changed = true;
      } catch {
        // Ignore browser notification restrictions inside sandboxed iframes
      }
    }

    if (changed) {
      setReminderMap(nextMap);
      saveReminderMap(uid, nextMap);
    }
  }, [dueReminders, notifPermission, reminderMap, uid]);

  const handleRequestBrowserNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    try {
      const perm = await window.Notification.requestPermission();
      setNotifPermission(perm);
    } catch {
      // Ignore permission rejection
    }
  };

  const handleToggleReminder = async (appt: Appointment) => {
    const current = reminderMap[appt.id];
    const nextEnabled = !(current?.enabled ?? false);
    const leadMinutes: ReminderLeadMinutes = current?.leadMinutes ?? 1440;

    const nextMap: Record<string, LocalReminderConfig> = {
      ...reminderMap,
      [appt.id]: {
        appointmentId: appt.id,
        enabled: nextEnabled,
        leadMinutes,
        dismissedKey: nextEnabled ? undefined : current?.dismissedKey,
        notifiedBrowserKey: nextEnabled ? undefined : current?.notifiedBrowserKey,
      },
    };
    setReminderMap(nextMap);
    saveReminderMap(uid, nextMap);

    if (nextEnabled && notifPermission === 'default') {
      await handleRequestBrowserNotifications();
    }
  };

  const handleChangeReminderLead = (
    appt: Appointment,
    leadMinutes: ReminderLeadMinutes
  ) => {
    const current = reminderMap[appt.id];
    const nextMap: Record<string, LocalReminderConfig> = {
      ...reminderMap,
      [appt.id]: {
        appointmentId: appt.id,
        enabled: current?.enabled ?? true,
        leadMinutes,
        dismissedKey: undefined,
        notifiedBrowserKey: undefined,
      },
    };
    setReminderMap(nextMap);
    saveReminderMap(uid, nextMap);
  };

  const handleDismissDueReminder = (appt: Appointment) => {
    const current = reminderMap[appt.id];
    if (!current) return;
    const slotKey = getReminderSlotKey(appt, current.leadMinutes);
    const nextMap: Record<string, LocalReminderConfig> = {
      ...reminderMap,
      [appt.id]: {
        ...current,
        dismissedKey: slotKey,
      },
    };
    setReminderMap(nextMap);
    saveReminderMap(uid, nextMap);
  };

  const handleTestReminder = async (appt: Appointment) => {
    setPreviewReminderAppt(appt);
    if (notifPermission === 'default') {
      await handleRequestBrowserNotifications();
    }
    if (typeof window !== 'undefined' && 'Notification' in window && window.Notification.permission === 'granted') {
      try {
        new window.Notification(`Recordatorio Zoovio Pet · ${appt.petName}`, {
          body: `${appt.reason} en ${appt.clinicName} (${formatDateEs(appt.requestedDate)} · ${appt.requestedTime})`,
        });
      } catch {
        // Fallback banner is already shown in-app
      }
    }
  };

  // Handlers
  const openNewRecordModal = (defaultCat: RecordCategory = 'vacuna') => {
    setEditingRecord(null);
    setRecCategory(defaultCat);
    setRecTitle('');
    setRecDate(new Date().toISOString().slice(0, 10));
    setRecClinic('');
    setRecDose('');
    setRecNextDue('');
    setRecStatus(defaultCat === 'alergia' ? 'critico' : 'vigente');
    setRecNotes('');
    setRecordModalOpen(true);
  };

  const openEditRecordModal = (rec: MedicalRecord) => {
    setEditingRecord(rec);
    setRecCategory(rec.category);
    setRecTitle(rec.title);
    setRecDate(rec.date);
    setRecClinic(rec.clinicOrVet);
    setRecDose(rec.severityOrDose);
    setRecNextDue(rec.nextDueDate);
    setRecStatus(rec.status);
    setRecNotes(rec.notes);
    setRecordModalOpen(true);
  };

  const handleSaveRecord = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet || !recTitle.trim()) return;
    setSavingRecord(true);
    try {
      const payload = {
        category: recCategory,
        title: recTitle.trim().slice(0, FIELD_LIMITS.RECORD_TITLE_MAX),
        date: recDate || new Date().toISOString().slice(0, 10),
        clinicOrVet: recClinic.trim().slice(0, 100),
        severityOrDose: recDose.trim().slice(0, 100),
        nextDueDate: recNextDue.trim().slice(0, 20),
        status: recStatus,
        notes: recNotes.trim().slice(0, FIELD_LIMITS.RECORD_NOTES_MAX),
        updatedAt: serverTimestamp(),
      };

      if (editingRecord) {
        const path = `pets/${activePet.id}/records/${editingRecord.id}`;
        try {
          await updateDoc(doc(db, 'pets', activePet.id, 'records', editingRecord.id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        const recordId = sanitizeDocId('rec');
        const path = `pets/${activePet.id}/records/${recordId}`;
        try {
          await setDoc(doc(db, 'pets', activePet.id, 'records', recordId), {
            ...payload,
            petId: activePet.id,
            ownerId: uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }
      setRecordModalOpen(false);
    } finally {
      setSavingRecord(false);
    }
  };

  const handleDeleteRecord = async (recordId: string) => {
    if (!activePet) return;
    const path = `pets/${activePet.id}/records/${recordId}`;
    try {
      await deleteDoc(doc(db, 'pets', activePet.id, 'records', recordId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleDocFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDocError(null);
    try {
      const result = await processUploadedFile(file);
      setDocFileName(result.fileName);
      setDocMimeType(result.mimeType);
      setDocDataUrl(result.fileDataUrl);
      if (!docTitle.trim()) {
        setDocTitle(file.name.replace(/\.[^.]+$/, '').slice(0, FIELD_LIMITS.DOC_TITLE_MAX));
      }
      setDocAvail('disponible');
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Error al procesar el archivo.');
    }
  };

  const openNewDocModal = () => {
    setEditingDoc(null);
    setDocTitle('');
    setDocType('carne_vacunas');
    setDocAvail('disponible');
    setDocDate(new Date().toISOString().slice(0, 10));
    setDocClinic('');
    setDocNotes('');
    setDocFileName('');
    setDocMimeType('');
    setDocDataUrl('');
    setDocError(null);
    setDocModalOpen(true);
  };

  const openEditDocModal = (d: PetDocument) => {
    setEditingDoc(d);
    setDocTitle(d.title);
    setDocType(d.docType);
    setDocAvail(d.availability);
    setDocDate(d.date);
    setDocClinic(d.clinicSource);
    setDocNotes(d.notes);
    setDocFileName(d.fileName);
    setDocMimeType(d.mimeType);
    setDocDataUrl(d.fileDataUrl);
    setDocError(null);
    setDocModalOpen(true);
  };

  const handleSaveDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet || !docTitle.trim()) return;
    setSavingDoc(true);
    setDocError(null);
    try {
      const payload = {
        title: docTitle.trim().slice(0, FIELD_LIMITS.DOC_TITLE_MAX),
        docType,
        availability: docAvail,
        date: docDate || new Date().toISOString().slice(0, 10),
        clinicSource: docClinic.trim().slice(0, 100),
        fileName: docFileName.slice(0, 160),
        mimeType: docMimeType.slice(0, 80),
        fileDataUrl: docDataUrl.slice(0, FIELD_LIMITS.DOC_DATA_URL_MAX),
        notes: docNotes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
        updatedAt: serverTimestamp(),
      };

      let targetDocId = editingDoc?.id || '';
      if (editingDoc) {
        const path = `pets/${activePet.id}/documents/${editingDoc.id}`;
        try {
          await updateDoc(doc(db, 'pets', activePet.id, 'documents', editingDoc.id), payload);
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
      } else {
        targetDocId = sanitizeDocId('doc');
        const path = `pets/${activePet.id}/documents/${targetDocId}`;
        try {
          await setDoc(doc(db, 'pets', activePet.id, 'documents', targetDocId), {
            ...payload,
            petId: activePet.id,
            ownerId: uid,
            createdAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
      }

      if (
        onTriggerLabExamAlert &&
        docType === 'laboratorio' &&
        docAvail === 'disponible' &&
        (!editingDoc || editingDoc.availability !== 'disponible')
      ) {
        void onTriggerLabExamAlert({
          docId: targetDocId,
          docTitle: payload.title,
          petId: activePet.id,
          petName: activePet.name,
          clinicSource: payload.clinicSource,
          date: payload.date,
        });
      }

      setDocModalOpen(false);
      setEditingDoc(null);
      setDocTitle('');
      setDocFileName('');
      setDocMimeType('');
      setDocDataUrl('');
      setDocNotes('');
    } finally {
      setSavingDoc(false);
    }
  };

  const handleCycleAvailability = async (d: PetDocument) => {
    if (!activePet) return;
    const nextOrder: Record<DocumentAvailability, DocumentAvailability> = {
      disponible: 'pendiente_solicitar',
      pendiente_solicitar: 'pendiente_recibir',
      pendiente_recibir: 'disponible',
    };
    const nextStatus = nextOrder[d.availability];
    const path = `pets/${activePet.id}/documents/${d.id}`;
    try {
      await updateDoc(doc(db, 'pets', activePet.id, 'documents', d.id), {
        availability: nextStatus,
        updatedAt: serverTimestamp(),
      });
      if (onTriggerLabExamAlert && d.docType === 'laboratorio' && nextStatus === 'disponible') {
        void onTriggerLabExamAlert({
          docId: d.id,
          docTitle: d.title,
          petId: activePet.id,
          petName: activePet.name,
          clinicSource: d.clinicSource,
          date: d.date,
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    }
  };

  const handleSaveExamConfirmationToDocs = async (exam: ExamConfirmation) => {
    const newDocId = sanitizeDocId('doc');
    const docPath = `pets/${exam.petId}/documents/${newDocId}`;
    try {
      await setDoc(doc(db, 'pets', exam.petId, 'documents', newDocId), {
        petId: exam.petId,
        ownerId: uid,
        title: exam.examTitle.slice(0, FIELD_LIMITS.DOC_TITLE_MAX),
        docType: 'laboratorio',
        availability: 'disponible',
        date: exam.examDate,
        clinicSource: exam.clinicName.slice(0, 100),
        fileName: '',
        mimeType: '',
        fileDataUrl: '',
        notes: exam.summary.slice(0, FIELD_LIMITS.NOTES_MAX),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, docPath);
    }

    const examPath = `examConfirmations/${exam.id}`;
    try {
      await updateDoc(doc(db, 'examConfirmations', exam.id), {
        status: 'guardado_en_historial',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, examPath);
    }
  };

  const handleDeleteDocument = async (docId: string) => {
    if (!activePet) return;
    const path = `pets/${activePet.id}/documents/${docId}`;
    try {
      await deleteDoc(doc(db, 'pets', activePet.id, 'documents', docId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    }
  };

  const handleCreateSharedPacket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet) return;
    const targetClinic = clinics.find((c) => c.id === shareClinicId) || clinics[0];
    if (!targetClinic) {
      setPacketNotice('Registra primero una clínica en la vista de Veterinaria o carga los datos de ejemplo.');
      return;
    }
    if (!shareReason.trim()) return;

    setSavingPacket(true);
    setPacketNotice(null);
    try {
      const packetId = sanitizeDocId('pkt');
      const allergiesSnapshot = records
        .filter((r) => selectedAllergyIds.includes(r.id))
        .slice(0, 20)
        .map((r) => `${r.title}${r.severityOrDose ? ` (${r.severityOrDose})` : ''}`);

      const medicationsSnapshot = records
        .filter((r) => selectedMedIds.includes(r.id))
        .slice(0, 20)
        .map((r) => `${r.title}${r.severityOrDose ? ` — ${r.severityOrDose}` : ''}`);

      const vaccinesSnapshot = records
        .filter((r) => selectedVaccineIds.includes(r.id))
        .slice(0, 20)
        .map((r) => `${r.title} (${formatDateEs(r.date)})`);

      const chosenDocs = documents.filter((d) => selectedDocIds.includes(d.id)).slice(0, 15);
      const attachedDocumentTitles = chosenDocs.map((d) => d.title);

      try {
        await setDoc(doc(db, 'sharedPackets', packetId), {
          ownerId: uid,
          petId: activePet.id,
          petName: activePet.name,
          petSpecies: activePet.species,
          petBreed: activePet.breed,
          petWeightKg: activePet.weightKg,
          petPhotoUrl: activePet.photoUrl.slice(0, FIELD_LIMITS.PET_PHOTO_URL_MAX),
          clinicId: targetClinic.id,
          clinicName: targetClinic.name,
          clinicOwnerId: targetClinic.ownerId,
          reason: shareReason.trim().slice(0, FIELD_LIMITS.REASON_MAX),
          summaryNotes: shareNotes.trim().slice(0, FIELD_LIMITS.SUMMARY_MAX),
          allergiesSnapshot,
          medicationsSnapshot,
          vaccinesSnapshot,
          attachedDocumentTitles,
          status: 'activo',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `sharedPackets/${packetId}`);
      }

      if (chosenDocs.length > 0) {
        const attBatch = writeBatch(db);
        for (const d of chosenDocs) {
          const attId = sanitizeDocId('att');
          attBatch.set(doc(db, 'sharedPackets', packetId, 'attachments', attId), {
            packetId,
            ownerId: uid,
            clinicOwnerId: targetClinic.ownerId,
            title: d.title,
            docType: d.docType,
            fileName: d.fileName,
            mimeType: d.mimeType,
            fileDataUrl: d.fileDataUrl,
            createdAt: serverTimestamp(),
          });
        }
        try {
          await attBatch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, `sharedPackets/${packetId}/attachments`);
        }
      }

      setShareReason('');
      setShareNotes('');
      setPacketNotice(`Ficha preparada y compartida con ${targetClinic.name}.`);
    } finally {
      setSavingPacket(false);
    }
  };

  const handleBookAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activePet || !apptReason.trim()) return;
    const clinic = clinics.find((c) => c.id === apptClinicId) || clinics[0];
    if (!clinic) {
      setApptNotice('No hay clínicas activas todavía. Crea una en Vista Veterinaria o carga datos de ejemplo.');
      return;
    }

    setSavingAppt(true);
    setApptNotice(null);
    try {
      const apptId = sanitizeDocId('appt');
      try {
        await setDoc(doc(db, 'appointments', apptId), {
          ownerId: uid,
          ownerName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
          petId: activePet.id,
          petName: activePet.name,
          petSpecies: activePet.species,
          clinicId: clinic.id,
          clinicName: clinic.name,
          clinicOwnerId: clinic.ownerId,
          packetId: apptPacketId || '',
          reason: apptReason.trim().slice(0, FIELD_LIMITS.REASON_MAX),
          requestedDate: apptDate,
          requestedTime: apptTime,
          status: 'solicitada',
          clinicNotes: '',
          ownerNotes: apptOwnerNotes.trim().slice(0, FIELD_LIMITS.APPT_NOTES_MAX),
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `appointments/${apptId}`);
      }

      // Ensure a chat thread exists with this clinic for this pet
      const existingThread = threads.find(
        (t) => t.clinicId === clinic.id && t.petId === activePet.id
      );
      if (!existingThread) {
        const threadId = sanitizeDocId('thr');
        const initialText = `Solicité cita para ${activePet.name} el ${formatDateEs(apptDate)} a las ${apptTime}. Motivo: ${apptReason.trim()}`.slice(
          0,
          300
        );
        try {
          await setDoc(doc(db, 'chatThreads', threadId), {
            ownerId: uid,
            ownerName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
            petId: activePet.id,
            petName: activePet.name,
            clinicId: clinic.id,
            clinicName: clinic.name,
            clinicOwnerId: clinic.ownerId,
            lastMessage: initialText,
            lastSenderRole: 'owner',
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          await setDoc(doc(db, 'chatThreads', threadId, 'messages', sanitizeDocId('msg')), {
            threadId,
            ownerId: uid,
            clinicOwnerId: clinic.ownerId,
            senderId: uid,
            senderName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
            senderRole: 'owner',
            messageType: 'texto',
            healthStatus: '',
            text: initialText,
            attachmentPacketId: apptPacketId || '',
            attachmentTitle: apptPacketId ? 'Ficha adjunta a la cita' : '',
            createdAt: serverTimestamp(),
          });
          setSelectedThreadId(threadId);
        } catch (err) {
          handleFirestoreError(err, OperationType.WRITE, 'chatThreads');
        }
      }

      setApptReason('');
      setApptOwnerNotes('');
      setApptNotice(`Solicitud enviada a ${clinic.name}. Puedes seguir el estado aquí o escribir por chat.`);
    } finally {
      setSavingAppt(false);
    }
  };

  const handleCancelAppointment = async (appt: Appointment) => {
    try {
      await updateDoc(doc(db, 'appointments', appt.id), {
        status: 'cancelada',
        ownerNotes: appt.ownerNotes || 'Cancelada por el tutor desde Zoovio Pet.',
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `appointments/${appt.id}`);
    }
  };

  const handleStartOrOpenChatWithClinic = async (clinic: Clinic) => {
    if (!activePet) return;
    setCitasChatTab('chat');
    const existing = threads.find((t) => t.clinicId === clinic.id && t.petId === activePet.id);
    if (existing) {
      setSelectedThreadId(existing.id);
      return;
    }
    const threadId = sanitizeDocId('thr');
    try {
      await setDoc(doc(db, 'chatThreads', threadId), {
        ownerId: uid,
        ownerName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        petId: activePet.id,
        petName: activePet.name,
        clinicId: clinic.id,
        clinicName: clinic.name,
        clinicOwnerId: clinic.ownerId,
        lastMessage: `Conversación iniciada sobre ${activePet.name}`,
        lastSenderRole: 'owner',
        lastMessageAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setSelectedThreadId(threadId);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `chatThreads/${threadId}`);
    }
  };

  const handleSendOwnerChat = async ({
    text,
    messageType,
    healthStatus,
    attachmentPacketId,
  }: {
    text: string;
    messageType: ChatMessageType;
    healthStatus: ChatHealthStatus;
    attachmentPacketId?: string;
  }) => {
    if (!activeThread) return;
    const cleanText = text.trim().slice(0, FIELD_LIMITS.CHAT_TEXT_MAX);
    if (!cleanText) return;
    setSendingMsg(true);
    const linkedPacket = attachmentPacketId
      ? packets.find((p) => p.id === attachmentPacketId)
      : undefined;
    try {
      const msgId = sanitizeDocId('msg');
      await setDoc(doc(db, 'chatThreads', activeThread.id, 'messages', msgId), {
        threadId: activeThread.id,
        ownerId: activeThread.ownerId,
        clinicOwnerId: activeThread.clinicOwnerId,
        senderId: uid,
        senderName: userName.slice(0, FIELD_LIMITS.DISPLAY_NAME_MAX),
        senderRole: 'owner',
        messageType,
        healthStatus,
        text: cleanText,
        attachmentPacketId: linkedPacket ? linkedPacket.id : '',
        attachmentTitle: linkedPacket ? `Ficha · ${linkedPacket.reason}`.slice(0, 120) : '',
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
        lastSenderRole: 'owner',
        lastMessageAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `chatThreads/${activeThread.id}/messages`);
    } finally {
      setSendingMsg(false);
    }
  };

  if (pets.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-8 sm:p-12 text-center max-w-2xl mx-auto space-y-5">
        <div className="w-12 h-12 rounded-2xl bg-teal-50 text-teal-700 flex items-center justify-center mx-auto">
          <Stethoscope className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h2 className="font-display text-2xl font-bold text-slate-900">
            Aún no has registrado ninguna mascota
          </h2>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Crea el perfil de tu perro o gato para organizar sus vacunas, alergias y documentos, o
            carga un escenario completo de ejemplo para explorar cómo funciona con una clínica.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onOpenNewPetModal}
            className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Registrar primera mascota
          </button>
          <button
            type="button"
            disabled={seeding}
            onClick={onSeedPilot}
            className="inline-flex items-center gap-2 px-5 py-3 min-h-[44px] rounded-xl border border-slate-200 bg-white text-slate-700 text-sm font-medium hover:bg-slate-50 disabled:opacity-60 transition-colors"
          >
            {seeding ? 'Cargando ejemplo...' : 'Cargar datos de ejemplo (Luna, Milo y Clínica)'}
          </button>
        </div>
      </div>
    );
  }

  const allergies = records.filter((r) => r.category === 'alergia');
  const activeMeds = records.filter((r) => r.category === 'medicamento' && r.status !== 'completado');
  const vaccines = records.filter((r) => r.category === 'vacuna');
  const pendingDocsCount = documents.filter((d) => d.availability !== 'disponible').length;

  return (
    <div className="space-y-6 zoovio-owner-portal">
      {/* Pet Switcher & Basic Card */}
      <section className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {pets.map((pet) => {
              const selected = activePet?.id === pet.id;
              return (
                <button
                  key={pet.id}
                  type="button"
                  onClick={() => onSelectPet(pet.id)}
                  className={`inline-flex items-center gap-2.5 px-3.5 py-2 min-h-[44px] rounded-xl border text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                    selected
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                  }`}
                >
                  <SafeImage
                    src={pet.photoUrl}
                    alt={pet.name}
                    className="w-6 h-6 rounded-lg object-cover shrink-0"
                    fallbackType="pet"
                  />
                  {pet.name}
                </button>
              );
            })}
            <button
              type="button"
              onClick={onOpenNewPetModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-dashed border-slate-300 text-sm font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Nueva mascota
            </button>
          </div>

          {activePet ? (
            <button
              type="button"
              onClick={() => onEditPet(activePet)}
              className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
              Editar ficha básica
            </button>
          ) : null}
        </div>

        {activePet ? (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-3 border-t border-slate-100">
            <div className="flex items-center gap-4 min-w-0">
              <SafeImage
                src={activePet.photoUrl}
                alt={activePet.name}
                className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover shrink-0 border border-slate-200"
                fallbackType="pet"
              />
              <div className="min-w-0 space-y-1">
                <h1 className="font-display text-2xl font-bold text-slate-900 truncate">
                  {activePet.name}
                </h1>
                <p className="text-sm text-slate-600 tabular-nums">
                  {activePet.species} · {activePet.breed} · {activePet.sex} ·{' '}
                  {calculateAgeLabel(activePet.birthDate)} · {activePet.weightKg} kg
                </p>
                {activePet.emergencyContact || activePet.microchip ? (
                  <p className="text-xs text-slate-500 truncate">
                    {activePet.emergencyContact ? `Respaldo: ${activePet.emergencyContact}` : ''}
                    {activePet.emergencyContact && activePet.microchip ? ' · ' : ''}
                    {activePet.microchip ? `Chip: ${activePet.microchip}` : ''}
                  </p>
                ) : null}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => onChangeSection('compartir')}
                className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 transition-colors whitespace-nowrap"
              >
                <Share2 className="w-4 h-4" />
                Preparar ficha para consulta
              </button>
            </div>
          </div>
        ) : null}
      </section>

      {/* SECTION 1: HISTORIAL MÉDICO */}
      {activeSection === 'historial' && activePet ? (
        <div className="space-y-6">
          {/* Quick Clinical Summary Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-2 text-red-700 text-xs font-medium">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Alergias registradas
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{allergies.length}</p>
              <p className="text-xs text-slate-500 truncate">
                {allergies[0]?.title || 'Sin alergias reportadas'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-2 text-teal-700 text-xs font-medium">
                <Pill className="w-4 h-4 shrink-0" />
                Tratamientos activos
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{activeMeds.length}</p>
              <p className="text-xs text-slate-500 truncate">
                {activeMeds[0]?.title || 'Sin medicación activa'}
              </p>
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-2 text-emerald-700 text-xs font-medium">
                <ShieldCheck className="w-4 h-4 shrink-0" />
                Vacunas al día
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{vaccines.length}</p>
              {(() => {
                const nextPetVaccine = upcomingVaccineAlerts.find(
                  (v) => v.petId === activePet.id
                );
                if (nextPetVaccine) {
                  return (
                    <p className="text-xs font-medium text-amber-700 truncate tabular-nums">
                      Próxima: {formatVaccineCountdownEs(nextPetVaccine.daysRemaining)} (
                      {formatDateEs(nextPetVaccine.nextDueDate)})
                    </p>
                  );
                }
                return (
                  <p className="text-xs text-slate-500 truncate">
                    {vaccines[0] ? `Última: ${formatDateEs(vaccines[0].date)}` : 'Sin vacunas aún'}
                  </p>
                );
              })()}
            </div>

            <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-1">
              <div className="flex items-center gap-2 text-amber-700 text-xs font-medium">
                <FileText className="w-4 h-4 shrink-0" />
                Documentos pendientes
              </div>
              <p className="text-2xl font-bold text-slate-900 tabular-nums">{pendingDocsCount}</p>
              <button
                type="button"
                onClick={() => onChangeSection('documentos')}
                className="text-xs font-medium text-teal-700 hover:underline text-left"
              >
                Revisar carpeta digital
              </button>
            </div>
          </div>

          {/* View Switcher inside Historial */}
          <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
                <button
                  type="button"
                  onClick={() => setHistorialView('linea_tiempo')}
                  className={`px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    historialView === 'linea_tiempo'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Línea de tiempo (citas y consultas)
                </button>
                <button
                  type="button"
                  onClick={() => setHistorialView('registros')}
                  className={`px-3.5 py-2 min-h-[40px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                    historialView === 'registros'
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Todos los registros clínicos
                </button>
              </div>

              <p className="text-xs text-slate-500 tabular-nums">
                {upcomingAppointments.length}{' '}
                {upcomingAppointments.length === 1 ? 'cita próxima' : 'citas próximas'} ·{' '}
                {pastConsultations.length}{' '}
                {pastConsultations.length === 1 ? 'consulta previa' : 'consultas previas'}
              </p>
            </div>

            {historialView === 'linea_tiempo' ? (
              <div className="space-y-6">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
                    {(
                      [
                        { id: 'todas', label: 'Todo el recorrido' },
                        { id: 'proximas', label: 'Próximas citas' },
                        { id: 'previas', label: 'Consultas previas' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setTimelineFilter(opt.id)}
                        className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                          timelineFilter === opt.id
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onChangeSection('citas_chat')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[44px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Calendar className="w-4 h-4 text-teal-700" />
                      Solicitar cita
                    </button>
                    <button
                      type="button"
                      onClick={() => openNewRecordModal('consulta')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Registrar consulta previa
                    </button>
                  </div>
                </div>

                {/* Active Local Reminder Alerts */}
                {dueReminders.length > 0 || previewReminderAppt ? (
                  <div className="space-y-3" role="status" aria-live="polite">
                    {dueReminders.map((appt) => (
                      <div
                        key={`due_${appt.id}`}
                        className="rounded-xl border border-teal-700/30 bg-teal-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <BellRing className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              Recordatorio de cita · {appt.petName}
                            </p>
                            <p className="text-xs text-slate-700 tabular-nums">
                              {formatDateEs(appt.requestedDate)} · {appt.requestedTime} ·{' '}
                              {appt.clinicName}
                            </p>
                            <p className="text-xs text-slate-600">{appt.reason}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleDismissDueReminder(appt)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Entendido
                          </button>
                        </div>
                      </div>
                    ))}

                    {previewReminderAppt &&
                    !dueReminders.some((d) => d.id === previewReminderAppt.id) ? (
                      <div className="rounded-xl border border-teal-700/30 bg-teal-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-start gap-3 min-w-0">
                          <BellRing className="w-5 h-5 text-teal-700 shrink-0 mt-0.5" />
                          <div className="space-y-0.5 min-w-0">
                            <p className="text-sm font-semibold text-slate-900">
                              Vista previa del aviso local · {previewReminderAppt.petName}
                            </p>
                            <p className="text-xs text-slate-700 tabular-nums">
                              {formatDateEs(previewReminderAppt.requestedDate)} ·{' '}
                              {previewReminderAppt.requestedTime} · {previewReminderAppt.clinicName}
                            </p>
                            <p className="text-xs text-slate-600">
                              Así verás el recordatorio cuando llegue la hora configurada.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPreviewReminderAppt(null)}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                        >
                          Cerrar vista previa
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Automatic Approaching Vaccine Alerts */}
                {upcomingVaccineAlerts.filter((v) => !dismissedVaccineKeys.includes(v.alertKey))
                  .length > 0 ? (
                  <div className="space-y-3" role="status" aria-live="polite">
                    {upcomingVaccineAlerts
                      .filter((v) => !dismissedVaccineKeys.includes(v.alertKey))
                      .map((vacAlert) => (
                        <div
                          key={vacAlert.alertKey}
                          className="rounded-xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <ShieldCheck className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                            <div className="space-y-0.5 min-w-0">
                              <p className="text-sm font-semibold text-slate-900">
                                Alerta de próxima vacuna · {vacAlert.petName}
                              </p>
                              <p className="text-xs text-slate-700 tabular-nums">
                                <span className="font-semibold text-amber-800">
                                  {formatVaccineCountdownEs(vacAlert.daysRemaining)}
                                </span>{' '}
                                · {formatDateEs(vacAlert.nextDueDate)}
                                {vacAlert.clinicOrVet ? ` · ${vacAlert.clinicOrVet}` : ''}
                              </p>
                              <p className="text-xs text-slate-600">{vacAlert.vaccineTitle}</p>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => {
                                if (vacAlert.petId !== activePet.id) {
                                  onSelectPet(vacAlert.petId);
                                }
                                setApptReason(`Refuerzo vacuna: ${vacAlert.vaccineTitle}`.slice(0, FIELD_LIMITS.REASON_MAX));
                                setCitasChatTab('citas');
                                onChangeSection('citas_chat');
                              }}
                              className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap"
                            >
                              <Calendar className="w-3.5 h-3.5" />
                              Agendar vacuna
                            </button>
                            {!pushEnabled && onOpenPushModal ? (
                              <button
                                type="button"
                                onClick={onOpenPushModal}
                                className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl border border-amber-300 bg-white text-xs font-medium text-slate-800 hover:bg-amber-100/50 whitespace-nowrap"
                              >
                                <BellRing className="w-3.5 h-3.5 text-teal-700" />
                                Activar push
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={() =>
                                setDismissedVaccineKeys((prev) => [...prev, vacAlert.alertKey])
                              }
                              className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                            >
                              Entendido
                            </button>
                          </div>
                        </div>
                      ))}
                  </div>
                ) : null}

                {/* Push Subscription & Browser Notification Banner */}
                {onOpenPushModal ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs text-slate-700">
                    <span>
                      {pushEnabled
                        ? 'Alertas push (FCM) activas: recibirás avisos automáticos cuando una cita o vacuna esté cerca o se confirme un examen médico.'
                        : 'Activa las notificaciones push con Firebase Cloud Messaging para recibir alertas automáticas de próximas vacunas, citas cercanas y exámenes confirmados.'}
                    </span>
                    <button
                      type="button"
                      onClick={onOpenPushModal}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white text-xs font-semibold text-teal-800 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <BellRing className="w-3.5 h-3.5 text-teal-700" />
                      {pushEnabled ? 'Gestionar alertas push (FCM)' : 'Suscribirse a alertas push'}
                    </button>
                  </div>
                ) : hasEnabledReminders && notifPermission === 'default' ? (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-700">
                    <span>
                      Los recordatorios locales se guardan en este dispositivo. Activa los avisos
                      del navegador si quieres recibir alertas fuera de esta pestaña.
                    </span>
                    <button
                      type="button"
                      onClick={handleRequestBrowserNotifications}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-900 hover:bg-slate-100 whitespace-nowrap shrink-0"
                    >
                      <Bell className="w-3.5 h-3.5 text-teal-700" />
                      Permitir avisos del navegador
                    </button>
                  </div>
                ) : null}

                {/* Upcoming Veterinary Appointments */}
                {timelineFilter !== 'previas' ? (
                  <div className="space-y-3">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Próximas citas veterinarias
                    </h3>

                    {upcomingAppointments.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <p className="text-sm font-medium text-slate-900">
                            No hay citas próximas programadas para {activePet.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            Solicita un horario con una clínica y adjunta su ficha médica si lo necesitas.
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onChangeSection('citas_chat')}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[44px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
                        >
                          <Calendar className="w-4 h-4" />
                          Pedir cita
                        </button>
                      </div>
                    ) : (
                      <ol className="relative ml-2 border-l border-slate-200 pl-6 space-y-5">
                        {upcomingAppointments.map((appt) => {
                          const linkedPacket = packets.find((p) => p.id === appt.packetId);
                          const isConfirmed = appt.status === 'confirmada';
                          const reminderCfg = reminderMap[appt.id];
                          const reminderEnabled = Boolean(reminderCfg?.enabled);
                          const leadMinutes: ReminderLeadMinutes = reminderCfg?.leadMinutes ?? 1440;
                          const triggerDate = getReminderTriggerDate(
                            appt.requestedDate,
                            appt.requestedTime,
                            leadMinutes
                          );

                          return (
                            <li key={appt.id} className="relative">
                              <span
                                aria-hidden="true"
                                className={`absolute -left-[30px] top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                                  isConfirmed ? 'bg-emerald-600' : 'bg-amber-500'
                                }`}
                              />
                              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                  <span className="font-mono tabular-nums font-semibold text-slate-800">
                                    {formatDateEs(appt.requestedDate)} · {appt.requestedTime}
                                  </span>
                                  <span
                                    className={`font-semibold ${
                                      isConfirmed ? 'text-emerald-700' : 'text-amber-700'
                                    }`}
                                  >
                                    {APPT_STATUS_LABEL[appt.status]}
                                  </span>
                                </div>

                                <div className="space-y-1">
                                  <h4 className="text-base font-semibold text-slate-900">
                                    {appt.reason}
                                  </h4>
                                  <p className="text-xs text-slate-600">{appt.clinicName}</p>
                                </div>

                                {appt.clinicNotes || appt.ownerNotes ? (
                                  <p className="text-sm text-slate-700 leading-relaxed">
                                    {appt.clinicNotes
                                      ? `Indicación clínica: ${appt.clinicNotes}`
                                      : appt.ownerNotes}
                                  </p>
                                ) : null}

                                {/* Local Reminder Control Bar */}
                                <div className="border-t border-slate-200/80 pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <button
                                      type="button"
                                      aria-pressed={reminderEnabled}
                                      onClick={() => handleToggleReminder(appt)}
                                      className={`inline-flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap ${
                                        reminderEnabled
                                          ? 'bg-teal-700 text-white border-teal-700 hover:bg-teal-800'
                                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                                      }`}
                                    >
                                      {reminderEnabled ? (
                                        <BellRing className="w-3.5 h-3.5" />
                                      ) : (
                                        <BellOff className="w-3.5 h-3.5" />
                                      )}
                                      {reminderEnabled
                                        ? 'Aviso previo activado'
                                        : 'Recibir aviso previo'}
                                    </button>

                                    {reminderEnabled ? (
                                      <select
                                        aria-label={`Anticipación del recordatorio para ${appt.reason}`}
                                        value={leadMinutes}
                                        onChange={(e) =>
                                          handleChangeReminderLead(
                                            appt,
                                            Number(e.target.value) as ReminderLeadMinutes
                                          )
                                        }
                                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-teal-700"
                                      >
                                        {REMINDER_LEAD_OPTIONS.map((opt) => (
                                          <option key={opt.value} value={opt.value}>
                                            {opt.label}
                                          </option>
                                        ))}
                                      </select>
                                    ) : null}
                                  </div>

                                  {reminderEnabled && triggerDate ? (
                                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                                      <span className="tabular-nums">
                                        Programado: {formatReminderDateTimeEs(triggerDate)}
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => handleTestReminder(appt)}
                                        className="text-xs font-medium text-teal-700 hover:underline whitespace-nowrap"
                                      >
                                        Probar aviso
                                      </button>
                                    </div>
                                  ) : null}
                                </div>

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {linkedPacket ? (
                                    <button
                                      type="button"
                                      onClick={() => setViewingPacket(linkedPacket)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-800 hover:bg-slate-100"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      Ver ficha adjunta
                                    </button>
                                  ) : null}
                                  <button
                                    type="button"
                                    onClick={() => onChangeSection('citas_chat')}
                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-100"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    Gestionar en citas y chat
                                  </button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                ) : null}

                {/* Previous Consultations Timeline */}
                {timelineFilter !== 'proximas' ? (
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <h3 className="text-sm font-semibold text-slate-900">
                      Historial de consultas previas
                    </h3>

                    {pastConsultations.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center space-y-1.5">
                        <p className="text-sm font-medium text-slate-900">
                          Aún no hay consultas previas registradas para {activePet.name}
                        </p>
                        <p className="text-xs text-slate-500">
                          Registra resúmenes de visitas anteriores o marca citas atendidas para
                          construir su historial cronológico.
                        </p>
                      </div>
                    ) : (
                      <ol className="relative ml-2 border-l border-slate-200 pl-6 space-y-5">
                        {pastConsultations.map((item) => {
                          const linkedPacket = item.appointment?.packetId
                            ? packets.find((p) => p.id === item.appointment?.packetId)
                            : null;
                          return (
                            <li key={item.id} className="relative">
                              <span
                                aria-hidden="true"
                                className={`absolute -left-[30px] top-1.5 w-3 h-3 rounded-full border-2 border-white ${
                                  item.statusTone === 'cancelada'
                                    ? 'bg-red-500'
                                    : 'bg-teal-700'
                                }`}
                              />
                              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                  <div className="flex flex-wrap items-center gap-2">
                                    <span className="font-mono tabular-nums font-semibold text-slate-800">
                                      {formatDateEs(item.date)}
                                      {item.time ? ` · ${item.time}` : ''}
                                    </span>
                                    <span aria-hidden="true">·</span>
                                    <span>
                                      {item.kind === 'appointment'
                                        ? 'Cita registrada'
                                        : 'Consulta histórica'}
                                    </span>
                                    {item.clinicOrVet ? (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span>{item.clinicOrVet}</span>
                                      </>
                                    ) : null}
                                  </div>
                                  <span
                                    className={`font-semibold ${
                                      item.statusTone === 'cancelada'
                                        ? 'text-red-700'
                                        : 'text-emerald-700'
                                    }`}
                                  >
                                    {item.statusLabel}
                                  </span>
                                </div>

                                <h4 className="text-base font-semibold text-slate-900">
                                  {item.title}
                                </h4>

                                {item.detail || item.nextDueDate ? (
                                  <p className="text-xs text-slate-600 tabular-nums">
                                    {item.detail}
                                    {item.detail && item.nextDueDate ? ' · ' : ''}
                                    {item.nextDueDate
                                      ? `Control sugerido: ${formatDateEs(item.nextDueDate)}`
                                      : ''}
                                  </p>
                                ) : null}

                                {item.notes ? (
                                  <p className="text-sm text-slate-600 leading-relaxed">
                                    {item.notes}
                                  </p>
                                ) : null}

                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                  {item.record ? (
                                    <button
                                      type="button"
                                      onClick={() => openEditRecordModal(item.record!)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                      Editar resumen
                                    </button>
                                  ) : null}
                                  {linkedPacket ? (
                                    <button
                                      type="button"
                                      onClick={() => setViewingPacket(linkedPacket)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[40px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      Ver ficha compartida
                                    </button>
                                  ) : null}
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ol>
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl">
                    {(['todos', 'vacuna', 'alergia', 'medicamento', 'consulta'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setRecordFilter(cat)}
                        className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                          recordFilter === cat
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {cat === 'todos' ? 'Todos' : `${CATEGORY_LABEL[cat]}s`}
                      </button>
                    ))}
                  </div>

                  <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={recordSearch}
                        onChange={(e) => setRecordSearch(e.target.value)}
                        placeholder="Buscar vacuna, alergia o fármaco..."
                        className="w-full sm:w-64 min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => openNewRecordModal(recordFilter === 'todos' ? 'vacuna' : recordFilter)}
                      className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap"
                    >
                      <Plus className="w-4 h-4" />
                      Registrar antecedente
                    </button>
                  </div>
                </div>

                {filteredRecords.length === 0 ? (
                  <div className="py-12 text-center space-y-2 border-t border-slate-100">
                    <p className="text-sm font-medium text-slate-900">
                      No hay registros en esta vista todavía
                    </p>
                    <p className="text-xs text-slate-500">
                      Agrega vacunas, alergias, medicamentos o resúmenes de consultas pasadas.
                    </p>
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {filteredRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="py-4 flex flex-col sm:flex-row sm:items-start justify-between gap-3"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-teal-800">
                              {CATEGORY_LABEL[rec.category]}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums font-mono">{formatDateEs(rec.date)}</span>
                            {rec.clinicOrVet ? (
                              <>
                                <span aria-hidden="true">·</span>
                                <span>{rec.clinicOrVet}</span>
                              </>
                            ) : null}
                            <span aria-hidden="true">·</span>
                            <span
                              className={
                                rec.status === 'critico'
                                  ? 'text-red-700 font-semibold'
                                  : rec.status === 'pendiente'
                                  ? 'text-amber-700 font-medium'
                                  : 'text-emerald-700 font-medium'
                              }
                            >
                              {RECORD_STATUS_LABEL[rec.status]}
                            </span>
                          </div>

                          <h3 className="text-base font-semibold text-slate-900">{rec.title}</h3>

                          {rec.severityOrDose || rec.nextDueDate ? (
                            <p className="text-xs text-slate-600 tabular-nums">
                              {rec.severityOrDose}
                              {rec.severityOrDose && rec.nextDueDate ? ' · ' : ''}
                              {rec.nextDueDate ? `Próximo control / refuerzo: ${formatDateEs(rec.nextDueDate)}` : ''}
                            </p>
                          ) : null}

                          {rec.notes ? (
                            <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
                              {rec.notes}
                            </p>
                          ) : null}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditRecordModal(rec)}
                            aria-label={`Editar ${rec.title}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteRecord(rec.id)}
                            aria-label={`Eliminar ${rec.title}`}
                            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* SECTION 2: DOCUMENTOS Y GALERÍA DE ARCHIVOS */}
      {activeSection === 'documentos' && activePet ? (
        <div className="bg-white border border-slate-200 rounded-2xl p-5 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Galería y documentos de {activePet.name}
              </h2>
              <p className="text-sm text-slate-600 mt-0.5">
                Organiza imágenes de carnés, fórmulas y PDFs de exámenes, y busca por fecha o tipo de documento.
              </p>
            </div>
            <button
              type="button"
              onClick={openNewDocModal}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4" />
              Subir o anotar documento
            </button>
          </div>

          {/* Newly Confirmed Medical Exams from Clinics */}
          {examConfirmations.filter(
            (ex) => ex.petId === activePet.id && ex.status === 'confirmado'
          ).length > 0 ? (
            <div className="rounded-2xl border border-teal-700/25 bg-teal-50/60 p-4 space-y-3">
              <div className="flex items-center gap-2 text-xs font-semibold text-teal-800">
                <FileCheck2 className="w-4 h-4 shrink-0" />
                Nuevos exámenes médicos confirmados por clínica
              </div>
              <div className="space-y-2">
                {examConfirmations
                  .filter((ex) => ex.petId === activePet.id && ex.status === 'confirmado')
                  .map((ex) => (
                    <div
                      key={ex.id}
                      className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="space-y-0.5 min-w-0">
                        <p className="text-xs text-slate-500 tabular-nums">
                          {formatDateEs(ex.examDate)} · {ex.clinicName}
                        </p>
                        <p className="text-sm font-semibold text-slate-900">{ex.examTitle}</p>
                        {ex.summary ? (
                          <p className="text-xs text-slate-600">{ex.summary}</p>
                        ) : null}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleSaveExamConfirmationToDocs(ex)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-teal-700 text-white text-xs font-semibold hover:bg-teal-800 whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" />
                        Guardar en galería
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}

          {/* View Mode & Availability Row */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setDocViewMode('galeria')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  docViewMode === 'galeria'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Galería
              </button>
              <button
                type="button"
                onClick={() => setDocViewMode('lista')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 min-h-[38px] text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                  docViewMode === 'lista'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="w-3.5 h-3.5" />
                Lista
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-xl w-fit">
              {(['todos', 'disponible', 'pendiente_solicitar', 'pendiente_recibir'] as const).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setDocFilter(st)}
                    className={`px-3 py-2 min-h-[38px] text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                      docFilter === st
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {st === 'todos' ? 'Todos' : AVAILABILITY_LABEL[st]}
                  </button>
                )
              )}
            </div>
          </div>

          {/* Search Bar: Text + Document Type + Date */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
            <div className="md:col-span-5 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
                placeholder="Buscar por nombre, clínica o fecha (ej. oct 2026)..."
                aria-label="Buscar documentos por nombre, clínica o fecha"
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div className="md:col-span-4">
              <select
                aria-label="Filtrar por tipo de documento"
                value={docTypeFilter}
                onChange={(e) => setDocTypeFilter(e.target.value as 'todos' | DocumentType)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="todos">Todos los tipos de documento</option>
                <option value="carne_vacunas">Carné de vacunación</option>
                <option value="laboratorio">Resultado de laboratorio</option>
                <option value="formula">Fórmula médica</option>
                <option value="resumen_atencion">Resumen de atención</option>
                <option value="otro">Otro documento</option>
              </select>
            </div>

            <div className="md:col-span-3 flex items-center gap-2">
              <input
                type="date"
                aria-label="Filtrar por fecha exacta"
                value={docDateFilter}
                onChange={(e) => setDocDateFilter(e.target.value)}
                className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
              {docSearch || docTypeFilter !== 'todos' || docDateFilter || docFilter !== 'todos' ? (
                <button
                  type="button"
                  onClick={() => {
                    setDocSearch('');
                    setDocTypeFilter('todos');
                    setDocDateFilter('');
                    setDocFilter('todos');
                  }}
                  aria-label="Limpiar filtros de documentos"
                  className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-100 shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : null}
            </div>
          </div>

          {filteredDocuments.length === 0 ? (
            <div className="py-12 text-center border-t border-slate-100 space-y-3">
              <FolderOpen className="w-8 h-8 text-teal-700 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-slate-900">
                  No se encontraron archivos con los filtros actuales
                </p>
                <p className="text-xs text-slate-500">
                  Prueba limpiando la búsqueda por fecha o tipo, o sube una foto del carné o un PDF.
                </p>
              </div>
            </div>
          ) : docViewMode === 'galeria' ? (
            <div className="space-y-6 border-t border-slate-100 pt-5">
              {groupedGalleryDocuments.map((group) => (
                <div key={group.type} className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">{group.label}</h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {group.items.length} {group.items.length === 1 ? 'archivo' : 'archivos'}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    {group.items.map((d) => {
                      const hasImage =
                        d.mimeType.startsWith('image/') && d.fileDataUrl.startsWith('data:image/');
                      const hasPdf =
                        d.mimeType === 'application/pdf' &&
                        d.fileDataUrl.startsWith('data:application/pdf');

                      return (
                        <article
                          key={d.id}
                          className="rounded-2xl border border-slate-200 bg-white overflow-hidden flex flex-col"
                        >
                          {/* Visual File Thumbnail */}
                          <button
                            type="button"
                            onClick={() => (hasImage || hasPdf ? setPreviewDoc(d) : openEditDocModal(d))}
                            className="h-44 w-full bg-slate-50 border-b border-slate-100 flex items-center justify-center overflow-hidden text-left group relative focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700"
                          >
                            {hasImage ? (
                              <img
                                src={d.fileDataUrl}
                                alt={d.title}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                              />
                            ) : hasPdf ? (
                              <div className="flex flex-col items-center justify-center p-4 text-center space-y-2">
                                <div className="w-12 h-12 rounded-2xl bg-red-50 text-red-700 border border-red-200/70 flex items-center justify-center">
                                  <FileText className="w-6 h-6" />
                                </div>
                                <div className="space-y-0.5 max-w-[200px]">
                                  <p className="text-xs font-semibold text-slate-800">Documento PDF</p>
                                  <p className="text-[11px] text-slate-500 truncate">
                                    {d.fileName || 'examen.pdf'}
                                  </p>
                                </div>
                              </div>
                            ) : (
                              <div className="flex flex-col items-center justify-center p-4 text-center space-y-2">
                                <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-500 border border-slate-200 flex items-center justify-center">
                                  <ImageIcon className="w-5 h-5" />
                                </div>
                                <div className="space-y-0.5">
                                  <p className="text-xs font-medium text-slate-700">
                                    {d.availability === 'disponible'
                                      ? 'Registro sin archivo adjunto'
                                      : AVAILABILITY_LABEL[d.availability]}
                                  </p>
                                  <p className="text-[11px] text-teal-700 font-medium">
                                    Toca para adjuntar foto o PDF
                                  </p>
                                </div>
                              </div>
                            )}
                          </button>

                          {/* Card Body */}
                          <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-1.5 min-w-0">
                              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                <span className="font-mono tabular-nums">{formatDateEs(d.date)}</span>
                                <span
                                  className={
                                    d.availability === 'disponible'
                                      ? 'text-emerald-700 font-semibold'
                                      : 'text-amber-700 font-semibold'
                                  }
                                >
                                  {AVAILABILITY_LABEL[d.availability]}
                                </span>
                              </div>
                              <h4 className="text-sm font-semibold text-slate-900 line-clamp-2">
                                {d.title}
                              </h4>
                              {d.clinicSource ? (
                                <p className="text-xs text-slate-600 truncate">{d.clinicSource}</p>
                              ) : null}
                              {d.notes ? (
                                <p className="text-xs text-slate-500 line-clamp-2">{d.notes}</p>
                              ) : null}
                            </div>

                            <div className="border-t border-slate-100 pt-3 flex flex-wrap items-center justify-between gap-1.5">
                              <div className="flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewDoc(d)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Ver
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditDocModal(d)}
                                  aria-label={`Editar o adjuntar archivo a ${d.title}`}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[38px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                  Adjuntar
                                </button>
                              </div>

                              <div className="flex items-center gap-1">
                                {d.fileDataUrl ? (
                                  <a
                                    href={d.fileDataUrl}
                                    download={d.fileName || `${d.title}.pdf`}
                                    aria-label={`Descargar ${d.title}`}
                                    className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                  >
                                    <Download className="w-3.5 h-3.5" />
                                  </a>
                                ) : null}
                                <button
                                  type="button"
                                  onClick={() => handleCycleAvailability(d)}
                                  aria-label={`Cambiar estado de ${d.title}`}
                                  title="Cambiar estado"
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeleteDocument(d.id)}
                                  aria-label={`Eliminar ${d.title}`}
                                  className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-red-700"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="divide-y divide-slate-100 border-t border-slate-100">
              {filteredDocuments.map((d) => (
                <div
                  key={d.id}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-semibold text-slate-700">
                        {DOC_TYPE_LABEL[d.docType]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums font-mono">{formatDateEs(d.date)}</span>
                      {d.clinicSource ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{d.clinicSource}</span>
                        </>
                      ) : null}
                      <span aria-hidden="true">·</span>
                      <span
                        className={
                          d.availability === 'disponible'
                            ? 'text-emerald-700 font-semibold'
                            : 'text-amber-700 font-semibold'
                        }
                      >
                        {AVAILABILITY_LABEL[d.availability]}
                      </span>
                    </div>
                    <h3 className="text-base font-semibold text-slate-900">{d.title}</h3>
                    {d.notes ? <p className="text-sm text-slate-600">{d.notes}</p> : null}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setPreviewDoc(d)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Eye className="w-4 h-4" />
                      Ver detalle
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditDocModal(d)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Pencil className="w-4 h-4" />
                      Editar / adjuntar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCycleAvailability(d)}
                      className="inline-flex items-center gap-1.5 px-3 py-2 min-h-[44px] rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      <Clock className="w-4 h-4" />
                      Cambiar estado
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteDocument(d.id)}
                      aria-label={`Eliminar ${d.title}`}
                      className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-red-50 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {/* SECTION 3: PREPARAR Y COMPARTIR FICHA DE CONSULTA */}
      {activeSection === 'compartir' && activePet ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <form
            onSubmit={handleCreateSharedPacket}
            className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-5"
          >
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">
                Preparar ficha para la próxima consulta
              </h2>
              <p className="text-sm text-slate-600 mt-1">
                Selecciona los antecedentes y archivos de {activePet.name} que quieres enviar a la
                clínica o mostrar desde tu celular en recepción.
              </p>
            </div>

            {packetNotice ? (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
                {packetNotice}
              </div>
            ) : null}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Clínica veterinaria destino *
                </label>
                <select
                  value={shareClinicId}
                  onChange={(e) => setShareClinicId(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                >
                  {clinics.length === 0 ? (
                    <option value="">Sin clínicas registradas aún</option>
                  ) : (
                    clinics.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({c.city})
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Motivo de la consulta *
                </label>
                <input
                  type="text"
                  required
                  maxLength={FIELD_LIMITS.REASON_MAX}
                  value={shareReason}
                  onChange={(e) => setShareReason(e.target.value)}
                  placeholder="Ej. Problema de piel / picazón"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Contexto para el veterinario
              </label>
              <textarea
                rows={2}
                maxLength={FIELD_LIMITS.SUMMARY_MAX}
                value={shareNotes}
                onChange={(e) => setShareNotes(e.target.value)}
                placeholder="Describe síntomas recientes, cambios de apetito o dudas para la consulta..."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div className="space-y-4 border-t border-slate-100 pt-4">
              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Alergias a incluir ({selectedAllergyIds.length})
                </p>
                {allergies.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin alergias registradas.</p>
                ) : (
                  <div className="space-y-1.5">
                    {allergies.map((item) => (
                      <label key={item.id} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedAllergyIds.includes(item.id)}
                          onChange={(e) =>
                            setSelectedAllergyIds((prev) =>
                              e.target.checked ? [...prev, item.id] : prev.filter((x) => x !== item.id)
                            )
                          }
                          className="w-4 h-4 accent-teal-700"
                        />
                        {item.title}
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Medicamentos actuales ({selectedMedIds.length})
                </p>
                {records.filter((r) => r.category === 'medicamento').length === 0 ? (
                  <p className="text-xs text-slate-500">Sin medicamentos registrados.</p>
                ) : (
                  <div className="space-y-1.5">
                    {records
                      .filter((r) => r.category === 'medicamento')
                      .map((item) => (
                        <label key={item.id} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedMedIds.includes(item.id)}
                            onChange={(e) =>
                              setSelectedMedIds((prev) =>
                                e.target.checked ? [...prev, item.id] : prev.filter((x) => x !== item.id)
                              )
                            }
                            className="w-4 h-4 accent-teal-700"
                          />
                          {item.title}
                        </label>
                      ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Vacunas a incluir ({selectedVaccineIds.length})
                </p>
                {vaccines.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin vacunas registradas.</p>
                ) : (
                  <div className="space-y-1.5">
                    {vaccines.map((item) => (
                      <label key={item.id} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={selectedVaccineIds.includes(item.id)}
                          onChange={(e) =>
                            setSelectedVaccineIds((prev) =>
                              e.target.checked ? [...prev, item.id] : prev.filter((x) => x !== item.id)
                            )
                          }
                          className="w-4 h-4 accent-teal-700"
                        />
                        {item.title} ({formatDateEs(item.date)})
                      </label>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <p className="text-xs font-semibold text-slate-700 mb-2">
                  Archivos disponibles para adjuntar ({selectedDocIds.length})
                </p>
                {documents.filter((d) => d.availability === 'disponible').length === 0 ? (
                  <p className="text-xs text-slate-500">No hay documentos disponibles todavía.</p>
                ) : (
                  <div className="space-y-1.5">
                    {documents
                      .filter((d) => d.availability === 'disponible')
                      .map((item) => (
                        <label key={item.id} className="flex items-center gap-2.5 text-sm text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={selectedDocIds.includes(item.id)}
                            onChange={(e) =>
                              setSelectedDocIds((prev) =>
                                e.target.checked ? [...prev, item.id] : prev.filter((x) => x !== item.id)
                              )
                            }
                            className="w-4 h-4 accent-teal-700"
                          />
                          {item.title}
                        </label>
                      ))}
                  </div>
                )}
              </div>
            </div>

            <button
              type="submit"
              disabled={savingPacket || clinics.length === 0}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
            >
              <Share2 className="w-4 h-4" />
              {savingPacket ? 'Compartiendo ficha...' : 'Guardar y compartir con la clínica'}
            </button>
          </form>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-2xl p-5 sm:p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">
                Fichas preparadas ({packets.filter((p) => p.petId === activePet.id).length})
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Ábrelas en pantalla completa al llegar a una veterinaria o enlázalas al pedir cita.
              </p>
            </div>

            {packets.filter((p) => p.petId === activePet.id).length === 0 ? (
              <p className="text-sm text-slate-500 py-6 text-center border-t border-slate-100">
                Todavía no has preparado ninguna ficha para {activePet.name}.
              </p>
            ) : (
              <div className="divide-y divide-slate-100 border-t border-slate-100">
                {packets
                  .filter((p) => p.petId === activePet.id)
                  .map((pkt) => (
                    <div key={pkt.id} className="py-4 space-y-2">
                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                        <span>{pkt.clinicName}</span>
                        <span
                          className={
                            pkt.status === 'revisado'
                              ? 'text-emerald-700 font-semibold'
                              : 'text-teal-800 font-medium'
                          }
                        >
                          {pkt.status === 'revisado' ? 'Revisada por clínica' : 'Activa'}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{pkt.reason}</p>
                      <p className="text-xs text-slate-600 tabular-nums">
                        {pkt.allergiesSnapshot.length} alergias · {pkt.medicationsSnapshot.length}{' '}
                        medicamentos · {pkt.attachedDocumentTitles.length} archivos
                      </p>
                      <button
                        type="button"
                        onClick={() => setViewingPacket(pkt)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Abrir ficha en pantalla
                      </button>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {/* SECTION 4: CITAS Y CHAT EN TIEMPO REAL CON VETERINARIAS */}
      {activeSection === 'citas_chat' && activePet ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Comunicación y citas veterinarias
              </h2>
              <p className="text-xs text-slate-500">
                Conversa en tiempo real con la clínica, confirma el estado de salud de {activePet.name} o solicita una cita.
              </p>
            </div>
            <div
              className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200 self-start sm:self-auto"
              role="tablist"
              aria-label="Cambiar entre chat en tiempo real y citas"
            >
              <button
                type="button"
                role="tab"
                aria-selected={citasChatTab === 'chat'}
                onClick={() => setCitasChatTab('chat')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  citasChatTab === 'chat'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
                Chat en tiempo real ({threads.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={citasChatTab === 'citas'}
                onClick={() => setCitasChatTab('citas')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  citasChatTab === 'citas'
                    ? 'bg-white text-teal-800 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Calendar className="w-3.5 h-3.5" />
                Solicitar y ver citas ({appointments.length})
              </button>
            </div>
          </div>

          {citasChatTab === 'chat' ? (
            <RealTimeChatPanel
              viewerRole="owner"
              threads={threads}
              selectedThreadId={selectedThreadId}
              onSelectThread={setSelectedThreadId}
              messages={messages}
              packets={packets}
              onViewPacket={setViewingPacket}
              onSendMessage={handleSendOwnerChat}
              sending={sendingMsg}
              clinics={clinics}
              activePetName={activePet.name}
              onStartChatWithClinic={handleStartOrOpenChatWithClinic}
            />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-5">
                <form
                  onSubmit={handleBookAppointment}
                  className="bg-white border border-slate-200 rounded-2xl p-5 space-y-4"
                >
                  <div>
                    <h3 className="font-display text-lg font-bold text-slate-900">
                      Solicitar cita para {activePet.name}
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Elige clínica, horario deseado y adjunta su ficha médica si ya la preparaste.
                    </p>
                  </div>

                  {apptNotice ? (
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-900">
                      {apptNotice}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">Clínica veterinaria *</label>
                      <select
                        value={apptClinicId}
                        onChange={(e) => setApptClinicId(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                      >
                        {clinics.length === 0 ? (
                          <option value="">No hay clínicas disponibles</option>
                        ) : (
                          clinics.map((c) => (
                            <option key={c.id} value={c.id}>
                              {c.name} — {c.vetName}
                            </option>
                          ))
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
                      <input
                        type="date"
                        required
                        value={apptDate}
                        onChange={(e) => setApptDate(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">Hora preferida *</label>
                      <input
                        type="time"
                        required
                        value={apptTime}
                        onChange={(e) => setApptTime(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">Motivo de consulta *</label>
                      <input
                        type="text"
                        required
                        maxLength={FIELD_LIMITS.REASON_MAX}
                        value={apptReason}
                        onChange={(e) => setApptReason(e.target.value)}
                        placeholder="Ej. Revisión de piel y alergia estacional"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Adjuntar ficha preparada (opcional)
                      </label>
                      <select
                        value={apptPacketId}
                        onChange={(e) => setApptPacketId(e.target.value)}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
                      >
                        <option value="">Sin ficha adjunta</option>
                        {packets
                          .filter((p) => p.petId === activePet.id)
                          .map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.reason} ({p.clinicName})
                            </option>
                          ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Mensaje o nota adicional
                      </label>
                      <input
                        type="text"
                        maxLength={FIELD_LIMITS.APPT_NOTES_MAX}
                        value={apptOwnerNotes}
                        onChange={(e) => setApptOwnerNotes(e.target.value)}
                        placeholder="Ej. Lleva mi hermano a la consulta"
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
                      />
                    </div>
                  </div>

                  <button
                    type="submit"
                    disabled={savingAppt || clinics.length === 0}
                    className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60 transition-colors"
                  >
                    <Calendar className="w-4 h-4" />
                    {savingAppt ? 'Enviando solicitud...' : 'Solicitar cita'}
                  </button>
                </form>
              </div>

              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-2xl p-5 space-y-4">
                <h3 className="font-display text-lg font-bold text-slate-900">
                  Mis citas ({appointments.length})
                </h3>
                {appointments.length === 0 ? (
                  <p className="text-sm text-slate-500 py-4">Aún no tienes citas registradas.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {appointments.map((appt) => {
                      const clinicObj = clinics.find((c) => c.id === appt.clinicId);
                      const linkedPkt = packets.find((p) => p.id === appt.packetId);
                      return (
                        <div key={appt.id} className="py-4 space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-mono tabular-nums text-slate-600">
                              {formatDateEs(appt.requestedDate)} · {appt.requestedTime}
                            </span>
                            <span
                              className={`font-semibold ${
                                appt.status === 'confirmada'
                                  ? 'text-emerald-700'
                                  : appt.status === 'cancelada'
                                  ? 'text-red-700'
                                  : appt.status === 'reprogramada' || appt.status === 'solicitada'
                                  ? 'text-amber-700'
                                  : 'text-slate-700'
                              }`}
                            >
                              {APPT_STATUS_LABEL[appt.status]}
                            </span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">
                            {appt.petName} · {appt.reason}
                          </p>
                          <p className="text-xs text-slate-600">{appt.clinicName}</p>
                          {appt.clinicNotes ? (
                            <p className="text-xs text-slate-700 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2">
                              Nota de la clínica: {appt.clinicNotes}
                            </p>
                          ) : null}
                          <div className="flex flex-wrap items-center gap-2 pt-1">
                            {linkedPkt ? (
                              <button
                                type="button"
                                onClick={() => setViewingPacket(linkedPkt)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Ver ficha adjunta
                              </button>
                            ) : null}
                            {clinicObj ? (
                              <button
                                type="button"
                                onClick={() => handleStartOrOpenChatWithClinic(clinicObj)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                              >
                                <MessageSquare className="w-3.5 h-3.5" />
                                Ir al chat
                              </button>
                            ) : null}
                            {appt.status !== 'cancelada' && appt.status !== 'completada' ? (
                              <button
                                type="button"
                                onClick={() => handleCancelAppointment(appt)}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] rounded-lg text-xs font-medium text-red-700 hover:bg-red-50"
                              >
                                Cancelar cita
                              </button>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      ) : null}

      {/* Modal: Add/Edit Medical Record */}
      {recordModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingRecord ? 'Editar antecedente' : 'Registrar antecedente clínico'}
              </h3>
              <button
                type="button"
                onClick={() => setRecordModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveRecord} className="p-5 overflow-y-auto space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Categoría *</label>
                  <select
                    value={recCategory}
                    onChange={(e) => setRecCategory(e.target.value as RecordCategory)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="vacuna">Vacuna</option>
                    <option value="alergia">Alergia</option>
                    <option value="medicamento">Medicamento</option>
                    <option value="consulta">Consulta</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Estado *</label>
                  <select
                    value={recStatus}
                    onChange={(e) => setRecStatus(e.target.value as RecordStatus)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="vigente">Vigente / Activo</option>
                    <option value="critico">Alerta importante</option>
                    <option value="pendiente">Pendiente</option>
                    <option value="completado">Completado</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Título *</label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.RECORD_TITLE_MAX}
                    value={recTitle}
                    onChange={(e) => setRecTitle(e.target.value)}
                    placeholder="Ej. Vacuna Antirrábica, Alergia al pollo, Apoquel 5.4 mg"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={recDate}
                    onChange={(e) => setRecDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Próximo refuerzo / control
                  </label>
                  <input
                    type="date"
                    value={recNextDue}
                    onChange={(e) => setRecNextDue(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Dosis, lote o severidad
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={recDose}
                    onChange={(e) => setRecDose(e.target.value)}
                    placeholder="Ej. 1 tableta cada 24h / Severa"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Clínica o veterinario
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={recClinic}
                    onChange={(e) => setRecClinic(e.target.value)}
                    placeholder="Nombre de la clínica o doctor"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Observaciones</label>
                  <textarea
                    rows={3}
                    maxLength={FIELD_LIMITS.RECORD_NOTES_MAX}
                    value={recNotes}
                    onChange={(e) => setRecNotes(e.target.value)}
                    placeholder="Detalles útiles para futuras consultas..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setRecordModalOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingRecord}
                  className="px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
                >
                  {savingRecord ? 'Guardando...' : 'Guardar registro'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Modal: Upload or Register Document */}
      {docModalOpen ? (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full max-h-[90vh] flex flex-col overflow-hidden">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="text-lg font-semibold text-slate-900">
                {editingDoc ? 'Editar o adjuntar archivo' : 'Subir o anotar documento'}
              </h3>
              <button
                type="button"
                onClick={() => setDocModalOpen(false)}
                className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveDocument} className="p-5 overflow-y-auto space-y-4">
              {docError ? (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                  {docError}
                </div>
              ) : null}

              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center space-y-2">
                <label className="inline-flex items-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white border border-slate-200 text-sm font-medium text-slate-800 hover:bg-slate-100 cursor-pointer">
                  <Upload className="w-4 h-4 text-teal-700" />
                  Seleccionar foto o PDF
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={handleDocFileSelect}
                    className="sr-only"
                  />
                </label>
                <p className="text-xs text-slate-500">
                  {docFileName
                    ? `Archivo listo: ${docFileName}`
                    : 'Opcional si solo quieres anotar un documento pendiente por solicitar o recibir.'}
                </p>
                {docDataUrl ? <DocumentPreviewAction source={{ fileDataUrl: docDataUrl, fileName: docFileName, mimeType: docMimeType }} /> : null}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Nombre del documento *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={FIELD_LIMITS.DOC_TITLE_MAX}
                    value={docTitle}
                    onChange={(e) => setDocTitle(e.target.value)}
                    placeholder="Ej. Carné de vacunación, Hemograma en PDF"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Tipo *</label>
                  <select
                    value={docType}
                    onChange={(e) => setDocType(e.target.value as DocumentType)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="carne_vacunas">Carné de vacunación</option>
                    <option value="formula">Fórmula médica</option>
                    <option value="laboratorio">Resultado de laboratorio</option>
                    <option value="resumen_atencion">Resumen de atención</option>
                    <option value="otro">Otro documento</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Estado del archivo *
                  </label>
                  <select
                    value={docAvail}
                    onChange={(e) => setDocAvail(e.target.value as DocumentAvailability)}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="disponible">Disponible</option>
                    <option value="pendiente_solicitar">Pendiente por solicitar</option>
                    <option value="pendiente_recibir">Pendiente por recibir</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fecha *</label>
                  <input
                    type="date"
                    required
                    value={docDate}
                    onChange={(e) => setDocDate(e.target.value)}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Clínica o laboratorio
                  </label>
                  <input
                    type="text"
                    maxLength={100}
                    value={docClinic}
                    onChange={(e) => setDocClinic(e.target.value)}
                    placeholder="Origen del documento"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Notas</label>
                  <textarea
                    rows={2}
                    maxLength={FIELD_LIMITS.NOTES_MAX}
                    value={docNotes}
                    onChange={(e) => setDocNotes(e.target.value)}
                    placeholder="Ej. Pendiente pedir al Dr. Méndez por correo..."
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setDocModalOpen(false)}
                  className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={savingDoc}
                  className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {savingDoc ? 'Guardando...' : 'Guardar documento'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <DocumentPreviewModal
        isOpen={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.title ?? ''}
        fileName={previewDoc?.fileName ?? ''}
        mimeType={previewDoc?.mimeType ?? ''}
        fileDataUrl={previewDoc?.fileDataUrl ?? ''}
        notes={previewDoc?.notes}
      />

      <PacketQuickViewModal
        packet={viewingPacket}
        onClose={() => setViewingPacket(null)}
      />
    </div>
  );
}
