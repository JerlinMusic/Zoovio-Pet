import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  CalendarPlus,
  CheckCircle2,
  Minus,
  Scale,
  Stethoscope,
  X,
} from 'lucide-react';
import { getBookingClock, isFutureBookingSlot } from '../../lib/bookingClock';
import {
  computeSlotAvailability,
  detectAppointmentScheduleConflict,
  formatCop,
  getTodayLocalIso,
  resolveClinicCatalog,
} from '../../lib/careHub';
import { formatClinicalDate } from '../../lib/zoovioDesign';
import {
  formatWeightInUnit,
  parseEntryPayload,
  type OwnerWeightPayload,
  type WellnessLogPayload,
  type WellnessSymptomTag,
} from '../../lib/zoovioPet';
import type {
  Appointment,
  Clinic,
  ClinicService,
  OwnerPetEntry,
} from '../../types/zoovioPet';

export type QuickLogMode = 'weight' | 'appointment' | 'symptoms';

interface QuickLogModalProps {
  mode: QuickLogMode;
  petId: string;
  petName: string;
  unitSystem: 'metric' | 'imperial';
  vetWeightKg?: number;
  ownerEntries: OwnerPetEntry[];
  clinics: Clinic[];
  clinicServices: ClinicService[];
  appointments: Appointment[];
  onClose: () => void;
  onLogOwnerWeight?: (
    petId: string,
    date: string,
    payload: OwnerWeightPayload
  ) => Promise<void>;
  onLogWellnessEntry?: (
    petId: string,
    date: string,
    payload: WellnessLogPayload
  ) => Promise<void>;
  onCreateAppointment?: (params: {
    clinic: Clinic;
    service: ClinicService | null;
    requestedDate: string;
    requestedTime: string;
    reason: string;
    ownerNotes: string;
    packetId?: string;
  }) => Promise<void>;
  onOpenFullSection: (section: 'peso_bienestar' | 'reservas_chat') => void;
}

const SYMPTOM_LABELS: Record<WellnessSymptomTag, string> = {
  sin_sintomas: 'Sin síntomas',
  energia_baja: 'Energía baja',
  vomito: 'Vómito',
  diarrea: 'Diarrea',
  rascado: 'Rascado / prurito',
  tos: 'Tos / estornudos',
  cojera: 'Cojera / molestia',
};

const MOOD_LABELS: Record<WellnessLogPayload['mood'], string> = {
  activo: 'Activo',
  tranquilo: 'Tranquilo',
  decaido: 'Decaído',
  ansioso: 'Inquieto',
};

const APPETITE_LABELS: Record<WellnessLogPayload['appetite'], string> = {
  normal: 'Normal',
  disminuido: 'Disminuido',
  nulo: 'Sin apetito',
};

const LB_PER_KG = 2.20462;

function toDisplayWeight(weightKg: number, unitSystem: 'metric' | 'imperial'): number {
  return unitSystem === 'imperial'
    ? Number((weightKg * LB_PER_KG).toFixed(2))
    : Number(weightKg.toFixed(2));
}

function formatDeltaValue(
  deltaKg: number,
  unitSystem: 'metric' | 'imperial'
): { text: string; direction: 'up' | 'down' | 'flat' } {
  const unit = unitSystem === 'imperial' ? 'lb' : 'kg';
  const raw = unitSystem === 'imperial' ? deltaKg * LB_PER_KG : deltaKg;
  const rounded = Number(raw.toFixed(2));
  if (Math.abs(rounded) < 0.01) {
    return { text: `Sin cambios (0 ${unit})`, direction: 'flat' };
  }
  const sign = rounded > 0 ? '+' : '';
  return {
    text: `${sign}${rounded} ${unit}`,
    direction: rounded > 0 ? 'up' : 'down',
  };
}

function activeSymptomCount(symptoms: WellnessSymptomTag[]): number {
  return symptoms.filter((s) => s !== 'sin_sintomas').length;
}

export function QuickLogModal({
  mode,
  petId,
  petName,
  unitSystem,
  vetWeightKg,
  ownerEntries,
  clinics,
  clinicServices,
  appointments,
  onClose,
  onLogOwnerWeight,
  onLogWellnessEntry,
  onCreateAppointment,
  onOpenFullSection,
}: QuickLogModalProps) {
  const todayIso = getTodayLocalIso();
  const unitLabel = unitSystem === 'imperial' ? 'lb' : 'kg';
  const bookingClock = useMemo(() => getBookingClock(), []);

  const dialogRef = useRef<HTMLDivElement>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const firstSelectRef = useRef<HTMLSelectElement | null>(null);

  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // Weight history for last recorded value + trend delta
  const homeWeightHistory = useMemo(() => {
    return ownerEntries
      .filter((e) => e.petId === petId && e.entryType === 'owner_weight')
      .map((entry) => {
        const parsed = parseEntryPayload<OwnerWeightPayload>(entry, {
          weightKg: 0,
          context: 'basc_casa',
          notes: '',
        });
        return {
          id: entry.id,
          date: entry.entryDate,
          weightKg: Number(parsed.weightKg) || 0,
        };
      })
      .filter((item) => item.weightKg > 0)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [ownerEntries, petId]);

  const lastHomeWeight = homeWeightHistory[0] || null;
  const prevHomeWeight = homeWeightHistory[1] || null;
  const referenceWeightKg = lastHomeWeight?.weightKg ?? (vetWeightKg && vetWeightKg > 0 ? vetWeightKg : null);
  const referenceSourceLabel = lastHomeWeight
    ? `En casa · ${formatClinicalDate(lastHomeWeight.date)}`
    : vetWeightKg && vetWeightKg > 0
      ? 'Último peso clínico'
      : '';
  const historicalDelta =
    lastHomeWeight && prevHomeWeight
      ? formatDeltaValue(lastHomeWeight.weightKg - prevHomeWeight.weightKg, unitSystem)
      : lastHomeWeight && vetWeightKg && vetWeightKg > 0
        ? formatDeltaValue(lastHomeWeight.weightKg - vetWeightKg, unitSystem)
        : null;

  // Wellness history for last recorded entry + symptom comparison
  const wellnessHistory = useMemo(() => {
    return ownerEntries
      .filter((e) => e.petId === petId && e.entryType === 'wellness_log')
      .map((entry) => ({
        id: entry.id,
        date: entry.entryDate,
        payload: parseEntryPayload<WellnessLogPayload>(entry, {
          mood: 'activo',
          appetite: 'normal',
          stoolQuality: 'normal',
          activityMinutes: 0,
          sleepHours: 0,
          symptoms: ['sin_sintomas'],
          observation: '',
        }),
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [ownerEntries, petId]);

  const lastWellness = wellnessHistory[0] || null;
  const prevWellness = wellnessHistory[1] || null;

  // Weight form state
  const [weightInput, setWeightInput] = useState(() =>
    referenceWeightKg ? String(toDisplayWeight(referenceWeightKg, unitSystem)) : ''
  );
  const [weightDate, setWeightDate] = useState(todayIso);
  const [weightContext, setWeightContext] = useState<OwnerWeightPayload['context']>('basc_casa');
  const [weightNotes, setWeightNotes] = useState('');

  // Live preview delta against reference weight
  const previewWeightDelta = useMemo(() => {
    if (!referenceWeightKg) return null;
    const parsed = Number(weightInput);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    const candidateKg = unitSystem === 'imperial' ? parsed / LB_PER_KG : parsed;
    return formatDeltaValue(candidateKg - referenceWeightKg, unitSystem);
  }, [weightInput, referenceWeightKg, unitSystem]);

  // Symptoms form state
  const [wellDate, setWellDate] = useState(todayIso);
  const [mood, setMood] = useState<WellnessLogPayload['mood']>('activo');
  const [appetite, setAppetite] = useState<WellnessLogPayload['appetite']>('normal');
  const [stoolQuality, setStoolQuality] = useState<WellnessLogPayload['stoolQuality']>('normal');
  const [symptoms, setSymptoms] = useState<WellnessSymptomTag[]>(['sin_sintomas']);
  const [activityMinutes, setActivityMinutes] = useState(() =>
    String(lastWellness?.payload.activityMinutes ?? 30)
  );
  const [sleepHours, setSleepHours] = useState(() =>
    String(lastWellness?.payload.sleepHours ?? 12)
  );
  const [observation, setObservation] = useState('');

  const selectedSignCount = activeSymptomCount(symptoms);
  const lastSignCount = lastWellness ? activeSymptomCount(lastWellness.payload.symptoms) : null;

  // Appointment form state
  const activeClinics = useMemo(
    () => clinics.filter((c) => c.isActive),
    [clinics]
  );
  const defaultClinicId = useMemo(() => {
    const lastAppt = appointments
      .filter((a) => a.petId === petId)
      .sort((a, b) => b.requestedDate.localeCompare(a.requestedDate))[0];
    if (lastAppt && activeClinics.some((c) => c.id === lastAppt.clinicId)) {
      return lastAppt.clinicId;
    }
    return activeClinics[0]?.id || '';
  }, [appointments, activeClinics, petId]);

  const [selectedClinicId, setSelectedClinicId] = useState(defaultClinicId);
  const selectedClinic = useMemo(
    () => activeClinics.find((c) => c.id === selectedClinicId) || activeClinics[0] || null,
    [activeClinics, selectedClinicId]
  );
  const clinicCatalog = useMemo(
    () => (selectedClinic ? resolveClinicCatalog(selectedClinic, clinicServices) : []),
    [selectedClinic, clinicServices]
  );
  const [selectedServiceId, setSelectedServiceId] = useState('');
  const selectedService = useMemo(
    () => clinicCatalog.find((s) => s.id === selectedServiceId) || clinicCatalog[0] || null,
    [clinicCatalog, selectedServiceId]
  );
  const [apptDate, setApptDate] = useState(bookingClock.date);
  const [apptTime, setApptTime] = useState('');
  const [apptNotes, setApptNotes] = useState('');

  const availableSlots = useMemo(() => {
    if (!selectedClinic || !apptDate) return [];
    return computeSlotAvailability(apptDate, selectedClinic.id, appointments);
  }, [selectedClinic, apptDate, appointments]);

  const apptConflict = useMemo(() => {
    if (!apptDate || !apptTime || !selectedClinic) return null;
    const res = detectAppointmentScheduleConflict({
      appointments,
      requestedDate: apptDate,
      requestedTime: apptTime,
      targetClinicId: selectedClinic.id,
      targetPetId: petId,
    });
    return res.hasConflict ? res : null;
  }, [appointments, apptDate, apptTime, selectedClinic, petId]);

  const nextScheduledAppt = useMemo(() => {
    return (
      appointments
        .filter(
          (a) =>
            a.petId === petId &&
            a.requestedDate >= bookingClock.date &&
            a.status !== 'cancelada' &&
            a.status !== 'completada'
        )
        .sort((a, b) =>
          `${a.requestedDate} ${a.requestedTime}`.localeCompare(
            `${b.requestedDate} ${b.requestedTime}`
          )
        )[0] || null
    );
  }, [appointments, petId, bookingClock.date]);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !saving) {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusable = Array.from(
          dialogRef.current.querySelectorAll<HTMLElement>(
            'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKey);
    const frameId = window.requestAnimationFrame(() => {
      if (mode === 'weight') firstInputRef.current?.focus();
      else if (mode === 'appointment') firstSelectRef.current?.focus();
      else firstInputRef.current?.focus();
    });
    return () => {
      document.removeEventListener('keydown', handleKey);
      window.cancelAnimationFrame(frameId);
    };
  }, [mode, onClose, saving]);

  useEffect(() => {
    if (!successMsg) return;
    const timer = window.setTimeout(() => {
      onClose();
    }, 900);
    return () => window.clearTimeout(timer);
  }, [successMsg, onClose]);

  const toggleSymptom = (tag: WellnessSymptomTag) => {
    setSymptoms((prev) => {
      if (tag === 'sin_sintomas') return ['sin_sintomas'];
      const withoutNone = prev.filter((t) => t !== 'sin_sintomas');
      if (withoutNone.includes(tag)) {
        const next = withoutNone.filter((t) => t !== tag);
        return next.length > 0 ? next : ['sin_sintomas'];
      }
      return [...withoutNone, tag];
    });
  };

  const handleSaveWeight = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLogOwnerWeight || saving) return;
    const raw = Number(weightInput);
    if (!Number.isFinite(raw) || raw < 0.1 || raw > 550) {
      setErrorMsg(`Ingresa un peso válido en ${unitLabel} (0.1 a 550).`);
      return;
    }
    const weightKg = Number((unitSystem === 'imperial' ? raw / LB_PER_KG : raw).toFixed(2));
    setSaving(true);
    setErrorMsg('');
    try {
      await onLogOwnerWeight(petId, weightDate, {
        weightKg,
        context: weightContext,
        notes: weightNotes.trim().slice(0, 180),
      });
      setSuccessMsg(`Peso guardado: ${formatWeightInUnit(weightKg, unitSystem).formatted}`);
    } catch {
      setErrorMsg('No se pudo guardar el pesaje. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSymptoms = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onLogWellnessEntry || saving) return;
    setSaving(true);
    setErrorMsg('');
    try {
      await onLogWellnessEntry(petId, wellDate, {
        mood,
        appetite,
        stoolQuality,
        activityMinutes: Math.max(0, Math.min(600, Number(activityMinutes) || 0)),
        sleepHours: Math.max(0, Math.min(24, Number(sleepHours) || 0)),
        symptoms,
        observation: observation.trim().slice(0, 300),
      });
      setSuccessMsg('Observación guardada en el diario.');
    } catch {
      setErrorMsg('No se pudo guardar la observación. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveAppointment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateAppointment || !selectedClinic || saving) return;
    if (!apptDate) {
      setErrorMsg('Elige una fecha para la cita.');
      return;
    }
    if (!apptTime || !isFutureBookingSlot(apptDate, apptTime, getBookingClock())) {
      setErrorMsg('Selecciona un horario futuro disponible.');
      return;
    }
    if (apptConflict) {
      setErrorMsg('Ese horario presenta un conflicto de agenda. Elige otra franja.');
      return;
    }
    setSaving(true);
    setErrorMsg('');
    try {
      await onCreateAppointment({
        clinic: selectedClinic,
        service: selectedService,
        requestedDate: apptDate,
        requestedTime: apptTime,
        reason: selectedService?.name || 'Consulta veterinaria',
        ownerNotes: apptNotes.trim().slice(0, 500),
      });
      setSuccessMsg(`Solicitud enviada a ${selectedClinic.name}`);
    } catch {
      setErrorMsg('No se pudo enviar la solicitud de cita. Intenta nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const renderDeltaIcon = (direction: 'up' | 'down' | 'flat') => {
    if (direction === 'up') return <ArrowUpRight size={13} aria-hidden="true" />;
    if (direction === 'down') return <ArrowDownRight size={13} aria-hidden="true" />;
    return <Minus size={13} aria-hidden="true" />;
  };

  const headerMeta =
    mode === 'weight'
      ? { title: 'Registrar peso', subtitle: `${petName} · Pesaje en casa`, Icon: Scale }
      : mode === 'symptoms'
        ? { title: 'Registrar síntomas', subtitle: `${petName} · Diario rápido`, Icon: Stethoscope }
        : { title: 'Agendar cita', subtitle: `${petName} · Solicitud rápida`, Icon: CalendarPlus };

  const HeaderIcon = headerMeta.Icon;

  return (
    <div
      className="zql-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="zql-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="zqlDialogTitle"
      >
        <header className="zql-header">
          <div className="zql-header-main">
            <span className="zql-header-icon" aria-hidden="true">
              <HeaderIcon size={18} />
            </span>
            <div>
              <h2 id="zqlDialogTitle">{headerMeta.title}</h2>
              <p className="muted">{headerMeta.subtitle}</p>
            </div>
          </div>
          <button
            type="button"
            className="zql-close-btn"
            aria-label="Cerrar ventana"
            disabled={saving}
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </header>

        {successMsg ? (
          <div className="zql-success-box" role="status">
            <CheckCircle2 size={22} aria-hidden="true" />
            <strong>{successMsg}</strong>
          </div>
        ) : mode === 'weight' ? (
          <form className="zql-body" onSubmit={(e) => void handleSaveWeight(e)}>
            <div className="zql-trend-strip" aria-label="Último peso y tendencia">
              <div className="zql-trend-primary">
                <small className="muted">Último registro</small>
                <strong className="tabular-nums">
                  {referenceWeightKg
                    ? formatWeightInUnit(referenceWeightKg, unitSystem).formatted
                    : 'Sin pesajes previos'}
                </strong>
                {referenceSourceLabel ? <small className="muted">{referenceSourceLabel}</small> : null}
              </div>
              {previewWeightDelta ? (
                <span className={`zql-delta-chip is-${previewWeightDelta.direction} tabular-nums`}>
                  {renderDeltaIcon(previewWeightDelta.direction)}
                  {previewWeightDelta.text}
                </span>
              ) : historicalDelta ? (
                <span className={`zql-delta-chip is-${historicalDelta.direction} tabular-nums`}>
                  {renderDeltaIcon(historicalDelta.direction)}
                  {historicalDelta.text}
                </span>
              ) : null}
            </div>

            <div className="zql-grid-2">
              <label className="pp-label">
                Peso ({unitLabel}) *
                <input
                  ref={firstInputRef}
                  type="number"
                  step="0.01"
                  min="0.1"
                  max="550"
                  required
                  className="pp-input tabular-nums"
                  placeholder={unitSystem === 'imperial' ? 'Ej. 28.5' : 'Ej. 12.9'}
                  value={weightInput}
                  onChange={(e) => {
                    setWeightInput(e.target.value);
                    setErrorMsg('');
                  }}
                />
              </label>
              <label className="pp-label">
                Fecha
                <input
                  type="date"
                  required
                  className="pp-input"
                  value={weightDate}
                  onChange={(e) => setWeightDate(e.target.value)}
                />
              </label>
            </div>

            <label className="pp-label">
              Origen del pesaje
              <select
                className="pp-select"
                value={weightContext}
                onChange={(e) => setWeightContext(e.target.value as OwnerWeightPayload['context'])}
              >
                <option value="basc_casa">Báscula en casa</option>
                <option value="basc_tienda">Báscula pet shop</option>
                <option value="estimado">Estimado</option>
              </select>
            </label>

            <label className="pp-label">
              Nota breve (opcional)
              <input
                type="text"
                className="pp-input"
                maxLength={180}
                placeholder="Ej. Antes del desayuno"
                value={weightNotes}
                onChange={(e) => setWeightNotes(e.target.value)}
              />
            </label>

            {errorMsg ? (
              <p className="wizard-error" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="zql-footer">
              <button
                type="button"
                className="zql-text-link"
                onClick={() => {
                  onClose();
                  onOpenFullSection('peso_bienestar');
                }}
              >
                Ver curva completa <ArrowRight size={14} aria-hidden="true" />
              </button>
              <div className="zql-footer-actions">
                <button type="button" className="pp-btn alt" disabled={saving} onClick={onClose}>
                  Cancelar
                </button>
                <button type="submit" className="pp-btn" disabled={saving}>
                  {saving ? 'Guardando…' : 'Guardar peso'}
                </button>
              </div>
            </div>
          </form>
        ) : mode === 'symptoms' ? (
          <form className="zql-body" onSubmit={(e) => void handleSaveSymptoms(e)}>
            <div className="zql-trend-strip" aria-label="Última observación registrada">
              <div className="zql-trend-primary">
                <small className="muted">Última observación</small>
                <strong>
                  {lastWellness
                    ? `${MOOD_LABELS[lastWellness.payload.mood]} · Apetito ${APPETITE_LABELS[lastWellness.payload.appetite].toLowerCase()}`
                    : 'Sin observaciones previas'}
                </strong>
                {lastWellness ? (
                  <small className="muted">
                    {formatClinicalDate(lastWellness.date)} ·{' '}
                    {lastWellness.payload.symptoms
                      .map((s) => SYMPTOM_LABELS[s] || s)
                      .slice(0, 2)
                      .join(', ')}
                    {prevWellness ? ` · ${wellnessHistory.length} registros` : ''}
                  </small>
                ) : null}
              </div>
              {lastSignCount !== null ? (
                <span
                  className={`zql-delta-chip is-${
                    selectedSignCount > lastSignCount
                      ? 'up'
                      : selectedSignCount < lastSignCount
                        ? 'down'
                        : 'flat'
                  } tabular-nums`}
                >
                  {selectedSignCount === 0
                    ? '0 signos'
                    : `${selectedSignCount} ${selectedSignCount === 1 ? 'signo' : 'signos'}`}
                </span>
              ) : null}
            </div>

            <div className="zql-grid-3">
              <label className="pp-label">
                Fecha
                <input
                  ref={firstInputRef}
                  type="date"
                  required
                  className="pp-input"
                  value={wellDate}
                  onChange={(e) => setWellDate(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Ánimo
                <select
                  className="pp-select"
                  value={mood}
                  onChange={(e) => setMood(e.target.value as WellnessLogPayload['mood'])}
                >
                  <option value="activo">Activo</option>
                  <option value="tranquilo">Tranquilo</option>
                  <option value="decaido">Decaído</option>
                  <option value="ansioso">Inquieto</option>
                </select>
              </label>
              <label className="pp-label">
                Apetito
                <select
                  className="pp-select"
                  value={appetite}
                  onChange={(e) => setAppetite(e.target.value as WellnessLogPayload['appetite'])}
                >
                  <option value="normal">Normal</option>
                  <option value="disminuido">Disminuido</option>
                  <option value="nulo">Sin apetito</option>
                </select>
              </label>
            </div>

            <div className="zql-field-group">
              <span className="pp-label">Signos observados</span>
              <div className="zql-symptom-grid" role="group" aria-label="Signos observados">
                {(Object.keys(SYMPTOM_LABELS) as WellnessSymptomTag[]).map((tag) => {
                  const active = symptoms.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      className={`zql-chip-btn${active ? ' is-active' : ''}`}
                      aria-pressed={active}
                      onClick={() => toggleSymptom(tag)}
                    >
                      {SYMPTOM_LABELS[tag]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="zql-grid-3">
              <label className="pp-label">
                Digestión
                <select
                  className="pp-select"
                  value={stoolQuality}
                  onChange={(e) =>
                    setStoolQuality(e.target.value as WellnessLogPayload['stoolQuality'])
                  }
                >
                  <option value="normal">Normal</option>
                  <option value="blanda">Blandas</option>
                  <option value="diarrea">Diarrea</option>
                  <option value="estrenimiento">Estreñimiento</option>
                </select>
              </label>
              <label className="pp-label">
                Actividad (min)
                <input
                  type="number"
                  min={0}
                  max={600}
                  className="pp-input tabular-nums"
                  value={activityMinutes}
                  onChange={(e) => setActivityMinutes(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Sueño (h)
                <input
                  type="number"
                  min={0}
                  max={24}
                  className="pp-input tabular-nums"
                  value={sleepHours}
                  onChange={(e) => setSleepHours(e.target.value)}
                />
              </label>
            </div>

            <label className="pp-label">
              Observación (opcional)
              <input
                type="text"
                className="pp-input"
                maxLength={300}
                placeholder="Ej. Bebió menos agua hoy"
                value={observation}
                onChange={(e) => setObservation(e.target.value)}
              />
            </label>

            {errorMsg ? (
              <p className="wizard-error" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="zql-footer">
              <button
                type="button"
                className="zql-text-link"
                onClick={() => {
                  onClose();
                  onOpenFullSection('peso_bienestar');
                }}
              >
                Abrir diario completo <ArrowRight size={14} aria-hidden="true" />
              </button>
              <div className="zql-footer-actions">
                <button type="button" className="pp-btn alt" disabled={saving} onClick={onClose}>
                  Cancelar
                </button>
                <button type="submit" className="pp-btn" disabled={saving}>
                  {saving ? 'Guardando…' : 'Guardar observación'}
                </button>
              </div>
            </div>
          </form>
        ) : (
          <form className="zql-body" onSubmit={(e) => void handleSaveAppointment(e)}>
            <div className="zql-trend-strip" aria-label="Próxima cita registrada">
              <div className="zql-trend-primary">
                <small className="muted">Próxima cita de {petName}</small>
                <strong className="tabular-nums">
                  {nextScheduledAppt
                    ? `${formatClinicalDate(nextScheduledAppt.requestedDate)} · ${nextScheduledAppt.requestedTime}`
                    : 'Sin citas próximas'}
                </strong>
                <small className="muted">
                  {nextScheduledAppt
                    ? nextScheduledAppt.clinicName
                    : `${activeClinics.length} ${activeClinics.length === 1 ? 'clínica disponible' : 'clínicas disponibles'}`}
                </small>
              </div>
            </div>

            {activeClinics.length === 0 ? (
              <p className="muted" role="status">
                No hay clínicas registradas todavía. Abre el directorio para buscar atención.
              </p>
            ) : (
              <>
                <div className="zql-grid-2">
                  <label className="pp-label">
                    Clínica *
                    <select
                      ref={firstSelectRef}
                      className="pp-select"
                      value={selectedClinic?.id || ''}
                      onChange={(e) => {
                        setSelectedClinicId(e.target.value);
                        setSelectedServiceId('');
                        setApptTime('');
                        setErrorMsg('');
                      }}
                    >
                      {activeClinics.map((clinic) => (
                        <option key={clinic.id} value={clinic.id}>
                          {clinic.name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="pp-label">
                    Servicio
                    <select
                      className="pp-select"
                      value={selectedService?.id || ''}
                      onChange={(e) => setSelectedServiceId(e.target.value)}
                    >
                      {clinicCatalog.map((srv) => (
                        <option key={srv.id} value={srv.id}>
                          {srv.name} · {formatCop(srv.priceCop)}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                {selectedService ? (
                  <div className="zql-service-summary tabular-nums">
                    <span>
                      Duración estimada: <strong>{selectedService.durationMinutes} min</strong>
                    </span>
                    <strong>{formatCop(selectedService.priceCop)}</strong>
                  </div>
                ) : null}

                <label className="pp-label">
                  Fecha deseada *
                  <input
                    type="date"
                    min={bookingClock.date}
                    required
                    className="pp-input"
                    value={apptDate}
                    onChange={(e) => {
                      setApptDate(e.target.value);
                      setApptTime('');
                      setErrorMsg('');
                    }}
                  />
                </label>

                <div className="zql-field-group">
                  <span className="pp-label">Horario disponible *</span>
                  <div className="zql-slot-grid" role="group" aria-label="Horarios rápidos">
                    {availableSlots.map((slot) => {
                      const expired = !isFutureBookingSlot(apptDate, slot.time, bookingClock);
                      const disabled = expired || !slot.available;
                      const selected = !disabled && apptTime === slot.time;
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled={disabled}
                          aria-pressed={selected}
                          className={`zql-slot-btn tabular-nums${selected ? ' is-active' : ''}`}
                          onClick={() => {
                            setApptTime(slot.time);
                            setErrorMsg('');
                          }}
                        >
                          {slot.time}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {apptConflict && apptConflict.conflictingAppointment ? (
                  <p className="zql-warning-line" role="alert">
                    <AlertTriangle size={14} aria-hidden="true" />
                    Conflicto con cita confirmada en {apptConflict.conflictingAppointment.clinicName}.
                  </p>
                ) : null}

                <label className="pp-label">
                  Notas para la clínica (opcional)
                  <input
                    type="text"
                    className="pp-input"
                    maxLength={240}
                    placeholder="Motivo breve, alergias o comportamiento…"
                    value={apptNotes}
                    onChange={(e) => setApptNotes(e.target.value)}
                  />
                </label>
              </>
            )}

            {errorMsg ? (
              <p className="wizard-error" role="alert">
                {errorMsg}
              </p>
            ) : null}

            <div className="zql-footer">
              <button
                type="button"
                className="zql-text-link"
                onClick={() => {
                  onClose();
                  onOpenFullSection('reservas_chat');
                }}
              >
                Abrir catálogo completo <ArrowRight size={14} aria-hidden="true" />
              </button>
              <div className="zql-footer-actions">
                <button type="button" className="pp-btn alt" disabled={saving} onClick={onClose}>
                  Cancelar
                </button>
                {activeClinics.length > 0 ? (
                  <button type="submit" className="pp-btn" disabled={saving}>
                    {saving ? 'Enviando…' : 'Solicitar cita'}
                  </button>
                ) : null}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
