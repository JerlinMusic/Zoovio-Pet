import type { ClinicalFollowUp } from '../../lib/intelligentContinuity';
import { formatClinicalDate, calendarDates, localDateIso, moveCalendarDate } from '../../lib/zoovioDesign';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarDays,
  CheckCircle2,
  Download,
  Plus,
} from 'lucide-react';
import type { ZoovioPetSectionId } from '../../lib/workspaceNavigation';
import {
  buildUnifiedCareCalendar,
  parseEntryPayload,
  type PersonalReminderPayload,
  type SmartOwnerNotification,
  type UnifiedCalendarItem,
} from '../../lib/zoovioPet';
import type {
  Appointment,
  MedicationPlan,
  OwnerPetEntry,
  PushPermissionStatus,
} from '../../types/zoovioPet';
import type { UpcomingVaccineAlertItem } from '../../lib/vaccineAlerts';

interface CareCalendarNotificationsSectionProps {
  demo?: boolean;
  activePetId: string;
  activePetName: string;
  petNamesById: Record<string, string>;
  appointments: Appointment[];
  clinicalFollowUps?: readonly ClinicalFollowUp[];
  onSelectPet: (petId: string) => void;
  vaccineAlerts: UpcomingVaccineAlertItem[];
  medicationPlans: MedicationPlan[];
  ownerEntries: OwnerPetEntry[];
  notifications: SmartOwnerNotification[];
  pushPermission: PushPermissionStatus;
  pushEnabled: boolean;
  onEnablePush?: () => Promise<void>;
  onCreatePersonalReminder: (
    petId: string,
    title: string,
    payload: PersonalReminderPayload
  ) => Promise<void>;
  onTogglePersonalReminderComplete: (entry: OwnerPetEntry, completed: boolean) => Promise<void>;
  onDeleteOwnerEntry: (entryId: string) => Promise<void>;
  onNavigateSection: (section: ZoovioPetSectionId) => void;
}

const PROVENANCE_LABELS = {
  zoovio_connect: 'Zoovio Connect (Citas)',
  zoovio_health: 'Zoovio Health (Clínico)',
  zoovio_pet: 'Zoovio Pet (Personal)',
} as const;

export function CareCalendarNotificationsSection({
  demo = false,
  activePetId,
  activePetName,
  petNamesById,
  appointments, clinicalFollowUps, onSelectPet,
  vaccineAlerts,
  medicationPlans,
  ownerEntries,
  notifications,
  pushPermission,
  pushEnabled,
  onEnablePush,
  onCreatePersonalReminder,
  onTogglePersonalReminderComplete,
  onDeleteOwnerEntry,
  onNavigateSection,
}: CareCalendarNotificationsSectionProps) {
  const todayIso = localDateIso(new Date());
  const [viewMode, setViewMode] = useState<'day' | 'week' | 'month'>('week');
  const [layoutMode, setLayoutMode] = useState<'calendario' | 'agenda' | 'lista'>('calendario');
  const [scopeAllPets, setScopeAllPets] = useState(false);
  const [anchorDate,setAnchorDate] = useState(todayIso);
  const [selectedEventId,setSelectedEventId] = useState<string|null>(null);
  const [eventCategory,setEventCategory] = useState('all');
  const [notificationPriority,setNotificationPriority] = useState('all');
  const [notificationCategory,setNotificationCategory] = useState('all');
  const [notificationPet,setNotificationPet] = useState('all');

  // Personal reminder form
  const [remTitle, setRemTitle] = useState('');
  const [remCategory, setRemCategory] =
    useState<PersonalReminderPayload['category']>('bano');
  const [remDate, setRemDate] = useState(todayIso);
  const [remTime, setRemTime] = useState('09:00');
  const [remRepeatDays, setRemRepeatDays] = useState('0');
  const [remNotes, setRemNotes] = useState('');
  const [savingRem, setSavingRem] = useState(false);
  const [feedback, setFeedback] = useState('');

  const dates = useMemo(()=>calendarDates(anchorDate,viewMode),[anchorDate,viewMode]);
  const allEvents = useMemo(
    () =>
      buildUnifiedCareCalendar({
        petId: activePetId,
        scopeAllPets,
        petNamesById,
        appointments,
        clinicalFollowUps, visibleDates: dates,
        vaccineAlerts,
        medicationPlans,
        ownerEntries,
        todayIso,
      }),
    [
      activePetId,
      scopeAllPets,
      petNamesById,
      appointments,
      clinicalFollowUps, dates,
      vaccineAlerts,
      medicationPlans,
      ownerEntries,
      todayIso,
    ]
  );

  const visibleEvents = useMemo(()=>allEvents.filter(ev=>dates.includes(ev.date)&&(eventCategory==='all'||ev.category===eventCategory)),[allEvents,dates,eventCategory]);
  const selectedEvent = visibleEvents.find(event=>event.id===selectedEventId);
  const openForPet = (petId: string | undefined, section: ZoovioPetSectionId) => {
    if (petId && !Object.prototype.hasOwnProperty.call(petNamesById,petId)) return;
    if (petId && petId !== activePetId) onSelectPet(petId);
    onNavigateSection(section);
  };
  const eventLabels: Record<UnifiedCalendarItem['category'],string> = {cita:'Cita',vacuna:'Vacuna',medicamento:'Medicamento',desparasitacion:'Desparasitación',nutricion:'Nutrición',recordatorio_personal:'Recordatorio',control_clinico:'Control indicado'};
  const filteredNotifications = [...new Map(notifications.filter(n=>(notificationPriority==='all'||n.priority===notificationPriority)&&(notificationCategory==='all'||n.category===notificationCategory)&&(notificationPet==='all'||n.petId===notificationPet)).map(n=>[n.id,n])).values()];
  const personalReminders = useMemo(
    () =>
      ownerEntries
        .filter(
          (e) =>
            e.entryType === 'personal_reminder' &&
            (scopeAllPets || e.petId === activePetId)
        )
        .sort((a, b) => a.entryDate.localeCompare(b.entryDate)),
    [ownerEntries, scopeAllPets, activePetId]
  );

  const handleSaveReminder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    setSavingRem(true);
    setFeedback('');
    try {
      await onCreatePersonalReminder(activePetId, remTitle.trim(), {
        category: remCategory,
        dueDate: remDate,
        dueTime: remTime,
        repeatDays: Math.max(0, Number(remRepeatDays) || 0),
        completed: false,
        notes: remNotes.trim(),
      });
      setRemTitle('');
      setRemNotes('');
      setFeedback('Recordatorio personal añadido al calendario unificado.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo guardar el recordatorio.');
    } finally {
      setSavingRem(false);
    }
  };

  const handleExportIcs = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Zoovio Pet//Agenda Unificada//ES',
    ];
    for (const ev of visibleEvents.slice(0, 40)) {
      const compactDate = ev.date.replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${ev.id}@zooviopet`,
        `DTSTART;VALUE=DATE:${compactDate}`,
        `SUMMARY:${ev.title} (${ev.petName})`,
        `DESCRIPTION:${PROVENANCE_LABELS[ev.provenance]} · ${ev.detail}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `agenda-zoovio-${activePetName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="zp-stack">
      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      {/* 1. Unified Calendar (§6.13) */}
      <section className="card" aria-labelledby="zpCalendarTitle">
        <div className="bar">
          <div>
            <h2 id="zpCalendarTitle">
              <CalendarDays size={18} aria-hidden="true" /> Calendario unificado de cuidado y citas
            </h2>
            <p className="muted completeness-meta">
              Integra citas de Zoovio Connect, controles indicados, vacunas/dosis de Zoovio Health y recordatorios propios en vista día, semana o mes.
            </p>
          </div>
          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setScopeAllPets((prev) => !prev)}
            >
              {scopeAllPets ? `Solo ${activePetName}` : 'Todas las mascotas'}
            </button>
            <button type="button" className="pp-btn alt" onClick={handleExportIcs}>
              <Download size={15} aria-hidden="true" />
              Exportar .ICS
            </button>
          </div>
        </div>

        <div className="zcal-toolbar">
          <div className="controls" role="group" aria-label="Rango de vista del calendario">
            <button
              type="button"
              className={`pp-btn ${viewMode === 'day' ? '' : 'alt'}`}
              onClick={() => setViewMode('day')}
            >
              Día
            </button>
            <button
              type="button"
              className={`pp-btn ${viewMode === 'week' ? '' : 'alt'}`}
              onClick={() => setViewMode('week')}
            >
              Semana
            </button>
            <button
              type="button"
              className={`pp-btn ${viewMode === 'month' ? '' : 'alt'}`}
              onClick={() => setViewMode('month')}
            >
              Mes
            </button>
          </div>
          <div className="controls" role="group" aria-label="Formato de visualización">
            <button
              type="button"
              className={`pp-btn ${layoutMode === 'calendario' ? '' : 'alt'}`}
              aria-pressed={layoutMode === 'calendario'}
              onClick={() => setLayoutMode('calendario')}
            >
              Calendario
            </button>
            <button
              type="button"
              className={`pp-btn ${layoutMode === 'agenda' ? '' : 'alt'}`}
              aria-pressed={layoutMode === 'agenda'}
              onClick={() => setLayoutMode('agenda')}
            >
              Agenda
            </button>
            <button
              type="button"
              className={`pp-btn ${layoutMode === 'lista' ? '' : 'alt'}`}
              aria-pressed={layoutMode === 'lista'}
              onClick={() => setLayoutMode('lista')}
            >
              Lista
            </button>
          </div>
        </div>

        <div className="zds-calendar-controls">
          <button type="button" className="pp-btn alt" aria-label="Periodo anterior" onClick={()=>{setAnchorDate(moveCalendarDate(anchorDate,viewMode,-1));setSelectedEventId(null)}}>‹</button>
          <button type="button" className="pp-btn alt" onClick={()=>{setAnchorDate(todayIso);setSelectedEventId(null)}}>Hoy</button>
          <button type="button" className="pp-btn alt" aria-label="Periodo siguiente" onClick={()=>{setAnchorDate(moveCalendarDate(anchorDate,viewMode,1));setSelectedEventId(null)}}>›</button>
          <label className="pp-label">Fecha<input type="date" className="pp-input" value={anchorDate} onChange={e=>{if(e.target.value)setAnchorDate(e.target.value);setSelectedEventId(null)}}/></label>
          <label className="pp-label">Tipo de actividad<select className="pp-select" value={eventCategory} onChange={e=>{setEventCategory(e.target.value);setSelectedEventId(null)}}><option value="all">Todos</option>{Object.entries(eventLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
        </div>
        <p className="muted">{dates[0]} — {dates[dates.length-1]} · {visibleEvents.length} eventos registrados. Las dosis aparecen según los registros disponibles.</p>
        {layoutMode === 'calendario' ? (
          <div className={`zds-calendar-grid is-${viewMode}`}>
            {viewMode==='month'&&Array.from({length:(new Date(dates[0]+'T12:00:00').getDay()+6)%7},(_,i)=><span key={'blank'+i} aria-hidden="true"/>)}
            {dates.map(date=><div key={date} className={`zds-calendar-day ${date===todayIso?'is-today':''}`}><strong>{new Date(date+'T12:00:00').toLocaleDateString('es-CO',{weekday:'short',day:'numeric'})}</strong>{visibleEvents.filter(ev=>ev.date===date).map(ev=><button key={ev.id} type="button" className={`zds-calendar-event is-${ev.category}`} onClick={()=>setSelectedEventId(ev.id)}><small>{ev.time ? ev.time + ' · ' : ''}{eventLabels[ev.category]}</small><span>{ev.title}</span></button>)}</div>)}
          </div>
        ) : layoutMode === 'agenda' ? (
          <div className="zcal-agenda" role="region" aria-label="Vista agenda cronológica">
            {dates
              .map((date) => ({ date, items: visibleEvents.filter((ev) => ev.date === date) }))
              .filter((group) => group.items.length > 0)
              .map((group) => (
                <section key={group.date} className={`zcal-agenda-day${group.date === todayIso ? ' is-today' : ''}`}>
                  <header className="zcal-agenda-date">
                    <strong>{formatClinicalDate(group.date)}</strong>
                    {group.date === todayIso ? <span className="zcal-today-tag">Hoy</span> : null}
                  </header>
                  <div className="zcal-agenda-items">
                    {group.items.map((ev) => (
                      <button
                        key={ev.id}
                        type="button"
                        className={`zcal-agenda-item is-${ev.category}`}
                        onClick={() => setSelectedEventId(ev.id)}
                      >
                        <div className="zcal-agenda-copy">
                          <small>{[ev.time || 'Todo el día', eventLabels[ev.category], ev.petName, ev.statusLabel].filter(Boolean).join(' · ')}</small>
                          <strong>{ev.title}</strong>
                        </div>
                        <span className="zcal-agenda-source">{PROVENANCE_LABELS[ev.provenance]}</span>
                      </button>
                    ))}
                  </div>
                </section>
              ))}
          </div>
        ) : (
          <div className="zml-table-wrap zcal-list" role="region" aria-label="Vista lista de actividades">
            <table className="zml-table">
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Actividad</th>
                  <th>Tipo</th>
                  <th>Mascota</th>
                  <th>Estado</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {[...visibleEvents]
                  .sort((a, b) => `${a.date} ${a.time || ''}`.localeCompare(`${b.date} ${b.time || ''}`))
                  .map((ev) => (
                    <tr key={ev.id}>
                      <td className="zml-num">{formatClinicalDate(ev.date)}{ev.time ? ` · ${ev.time}` : ''}</td>
                      <td><strong>{ev.title}</strong></td>
                      <td>{eventLabels[ev.category]}</td>
                      <td>{ev.petName}</td>
                      <td>{ev.statusLabel}</td>
                      <td>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => setSelectedEventId(ev.id)}
                        >
                          Ver
                        </button>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
        {selectedEvent && visibleEvents.some(e=>e.id===selectedEvent.id) && <div className="zds-event-detail" role="region" aria-label="Detalle del evento"><div className="bar"><h3>{selectedEvent.title}</h3><button type="button" className="pp-btn alt" onClick={()=>setSelectedEventId(null)}>Cerrar</button></div><p>{selectedEvent.petName} · {formatClinicalDate(selectedEvent.date)} {selectedEvent.time} · {selectedEvent.statusLabel}</p><p>{selectedEvent.detail}</p><button type="button" className="pp-btn alt zv-qr-secondary" onClick={()=>openForPet(selectedEvent.petId,selectedEvent.category==='control_clinico'?'expediente':selectedEvent.category==='cita'?'reservas_chat':selectedEvent.category==='medicamento'?'tratamientos':selectedEvent.category==='nutricion'?'nutricion':selectedEvent.category==='recordatorio_personal'?'calendario':'prevencion')}>{selectedEvent.category==='control_clinico'?'Ver historia clínica':'Ir a la sección'}</button></div>}
        {visibleEvents.length===0 && <p className="muted">No hay eventos programados en este periodo.</p>}

        <form onSubmit={(e) => void handleSaveReminder(e)} className="zp-form-panel">
          <h3>
            <Plus size={16} aria-hidden="true" /> Nuevo recordatorio personal para {activePetName}
          </h3>
          <div className="wizard-two-col">
            <label className="pp-label">
              Título del recordatorio *
              <input
                type="text"
                className="pp-input"
                required
                maxLength={100}
                placeholder="Ej. Baño medicinal / comprar alimento"
                value={remTitle}
                onChange={(e) => setRemTitle(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Categoría
              <select
                className="pp-select"
                value={remCategory}
                onChange={(e) =>
                  setRemCategory(e.target.value as PersonalReminderPayload['category'])
                }
              >
                <option value="bano">Baño e higiene</option>
                <option value="cuidado_dental">Limpieza dental</option>
                <option value="uñas">Corte de uñas</option>
                <option value="compra_alimento">Compra de alimento / arena</option>
                <option value="documento">Renovar documento o certificado</option>
                <option value="otro">Otro recordatorio</option>
              </select>
            </label>
          </div>
          <div className="care-three-col">
            <label className="pp-label">
              Fecha *
              <input
                type="date"
                className="pp-input"
                required
                value={remDate}
                onChange={(e) => setRemDate(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Hora
              <input
                type="time"
                className="pp-input"
                value={remTime}
                onChange={(e) => setRemTime(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Repetir cada (días, 0 = único)
              <input
                type="number"
                className="pp-input tabular-nums"
                min={0}
                max={365}
                value={remRepeatDays}
                onChange={(e) => setRemRepeatDays(e.target.value)}
              />
            </label>
          </div>
          <label className="pp-label">
            Notas (opcional)
            <input
              type="text"
              className="pp-input"
              maxLength={180}
              placeholder="Ej. Usar champú dermatológico recetado"
              value={remNotes}
              onChange={(e) => setRemNotes(e.target.value)}
            />
          </label>
          <div className="controls">
            <button type="submit" className="pp-btn" disabled={savingRem}>
              {savingRem ? 'Guardando…' : 'Agregar recordatorio personal'}
            </button>
          </div>
        </form>

        {personalReminders.length > 0 ? (
          <div className="zp-list">
            {personalReminders.map((entry) => {
              const p = parseEntryPayload<PersonalReminderPayload>(entry, {
                category: 'otro',
                dueDate: entry.entryDate,
                dueTime: '09:00',
                repeatDays: 0,
                completed: false,
                notes: '',
              });
              return (
                <article key={entry.id} className="zp-list-row">
                  <div className="zp-list-main">
                    <strong>
                      {entry.title} {p.completed ? '(Completado)' : ''}
                    </strong>
                    <p className="muted tabular-nums">
                      {formatClinicalDate(p.dueDate)} {p.dueTime} · {petNamesById[entry.petId] || activePetName}
                      {p.repeatDays > 0 ? ` · Cada ${p.repeatDays} días` : ''}
                    </p>
                  </div>
                  <div className="controls">
                    <button
                      type="button"
                      className={`pp-btn ${p.completed ? 'alt' : ''}`}
                      onClick={() => void onTogglePersonalReminderComplete(entry, !p.completed)}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      {p.completed ? 'Reabrir' : 'Marcar hecho'}
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => void onDeleteOwnerEntry(entry.id)}
                    >
                      Eliminar
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        ) : null}
      </section>

      {/* 2. Smart Notification Center + Honest Browser Push State (§6.14) */}
      <section className="card" aria-labelledby="zpNotificationsCenterTitle">
        <div className="bar">
          <div>
            <h2 id="zpNotificationsCenterTitle">
              <Bell size={18} aria-hidden="true" /> {demo ? 'Avisos del calendario de prueba' : 'Avisos del calendario'} ({notifications.length})
            </h2>
            <p className="muted completeness-meta">
              {demo ? 'Esta sección solo cuenta avisos del calendario. La campana incluye otros avisos de Zoovio. La demo no envía notificaciones al dispositivo.' : pushPermission === 'granted' && pushEnabled
                ? 'Aquí se cuentan los avisos del calendario. Consulta la campana para ver los demás avisos de tu cuenta.'
                : pushPermission === 'denied'
                ? 'Notificaciones del navegador bloqueadas por el usuario; se muestran en tiempo real dentro de este panel.'
                : 'Las alertas prioritarias se calculan en tiempo real dentro de la aplicación. No se simulan entregas push en segundo plano sin permiso del navegador.'}
            </p>
          </div>
          {onEnablePush && !pushEnabled && pushPermission !== 'denied' ? (
            <button type="button" className="pp-btn alt" onClick={() => void onEnablePush()}>
              <BellRing size={15} aria-hidden="true" />
              {demo ? 'Abrir avisos y ajustes de prueba' : 'Activar alertas del navegador'}
            </button>
          ) : null}
        </div>

        <div className="zds-notification-filters">
          <label className="pp-label">Prioridad<select className="pp-select" value={notificationPriority} onChange={e=>setNotificationPriority(e.target.value)}><option value="all">Todas</option><option value="alta">Alta</option><option value="media">Media</option><option value="baja">Baja</option></select></label>
          <label className="pp-label">Tipo<select className="pp-select" value={notificationCategory} onChange={e=>setNotificationCategory(e.target.value)}><option value="all">Todos</option>{[...new Set(notifications.map(n=>n.category))].map(c=><option key={c} value={c}>{c}</option>)}</select></label>
          <label className="pp-label">Mascota<select className="pp-select" value={notificationPet} onChange={e=>setNotificationPet(e.target.value)}><option value="all">Todas</option>{Object.entries(petNamesById).map(([id,name])=><option key={id} value={id}>{name}</option>)}</select></label>
        </div>
        {filteredNotifications.length === 0 ? (
          <p className="muted">No hay avisos del calendario con estos filtros.</p>
        ) : (
          <div className="zp-list">
            {filteredNotifications.sort((a,b)=>["alta","media","baja"].indexOf(a.priority)-["alta","media","baja"].indexOf(b.priority)).map((n) => (
              <article key={n.id} className={`zp-list-row priority-${n.priority}`}>
                <div className="zp-list-main">
                  <small className={n.priority === 'alta' ? 'zpr-priority-label' : 'zds-status-label'}>{n.priority === 'alta' ? <><AlertTriangle size={14} aria-hidden="true" /> Alerta prioritaria</> : 'Prioridad '+n.priority} · {n.petId ? petNamesById[n.petId] || "Mascota" : "General"}</small><strong>{n.title}</strong>
                  <p className="muted">{n.description}</p>
                </div>
                <button
                  type="button"
                  className="pp-btn alt zv-qr-secondary"
                  onClick={() => openForPet(n.petId,n.actionSection)}
                >
                  {n.actionLabel}
                </button>
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
