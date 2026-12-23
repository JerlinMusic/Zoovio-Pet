import { useId, useState } from 'react';
import { CalendarDays, ClipboardList, FileUp, Search, Stethoscope } from 'lucide-react';
import { formatClinicalDate } from '../../lib/zoovioDesign';
import type { TimelineCategory, TimelineEvent } from '../../lib/timeline';
import type { ZoovioVetSectionId } from '../../lib/workspaceNavigation';
import type { HealthAccessCategory } from '../../types/zoovioPet';
import type { VetClinicalAccessHelpers, VetClinicPatientSummary } from './vetWorkspaceTypes';

const summaries: Array<{ label: string; permission: HealthAccessCategory; categories: TimelineCategory[] }> = [
  { label: 'Consultas', permission: 'consultas', categories: ['consulta', 'control'] },
  { label: 'Vacunas', permission: 'vacunas', categories: ['vacuna'] },
  { label: 'Exámenes', permission: 'examenes_laboratorio', categories: ['examen', 'resultado'] },
];

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('es').trim();

interface Props {
  patients: VetClinicPatientSummary[];
  activePatientId?: string;
  access: VetClinicalAccessHelpers;
  timeline: Record<string, TimelineEvent[]>;
  onOpen: (target: ZoovioVetSectionId, petId?: string) => void;
}

export function VetPetBotTools({ patients, activePatientId, access, timeline, onOpen }: Props) {
  const titleId = useId();
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const canRead = (patient: VetClinicPatientSummary, requiredCategory: HealthAccessCategory) =>
    access.canPerform('access_patient_emr', patient, { requiredCategory }).allowed;
  // Having a reservation alone does not grant access to the patient's file.
  const allowed = patients.filter(patient => summaries.some(({ permission }) => canRead(patient, permission)));
  const selected = selectedIds.flatMap(id => allowed.find(patient => patient.petId === id) || []);
  const active = allowed.find(patient => patient.petId === activePatientId);
  const tokens = normalize(search).split(/\s+/).filter(Boolean);
  const visible = allowed.filter(patient => {
    const searchable = normalize([patient.petName, patient.species, patient.zoovioId || ''].join(' '));
    return tokens.every(token => searchable.includes(token));
  }).sort((a, b) => a.petName.localeCompare(b.petName, 'es'));
  const toggle = (id: string) => {
    const current = selected.map(patient => patient.petId);
    setSelectedIds(current.includes(id) ? current.filter(item => item !== id) : current.length < 4 ? [...current, id] : current);
  };

  return (
    <section className="petbot-thread petbot-vet-tools" aria-labelledby={titleId}>
      <div className="petbot-msg petbot-msg-model">
        <h3 id={titleId}>Herramientas de clínica</h3>
        <p className="muted">Consulta pacientes autorizados y abre el formulario adecuado. Estas herramientas no envían expedientes a la IA ni guardan cambios por ti.</p>
        {access.canPerform('manage_schedule').allowed ? (
          <button type="button" className="petbot-tool-btn" onClick={() => onOpen('agenda')}><CalendarDays size={15} aria-hidden="true" /> Abrir agenda</button>
        ) : null}
      </div>

      <label className="pp-label">
        Buscar pacientes autorizados
        <span className="care-input-icon-wrap">
          <Search className="care-input-icon" size={15} aria-hidden="true" />
          <input className="pp-input care-input-with-icon" type="search" value={search} placeholder="Nombre, especie o identificación"
            onChange={event => setSearch(event.target.value)} />
        </span>
      </label>
      {!allowed.length ? <p className="muted">No hay pacientes con permisos de expediente para este perfil y sede.</p> : (
        <>
          <div className="controls">
            {active && !selected.some(patient => patient.petId === active.petId) && selected.length < 4 ? (
              <button type="button" className="petbot-tool-btn" onClick={() => toggle(active.petId)}>Añadir paciente activo</button>
            ) : null}
            {selected.length ? <button type="button" className="petbot-tool-btn" onClick={() => setSelectedIds([])}>Limpiar selección</button> : null}
          </div>
          <p className="muted" aria-live="polite">{selected.length} de 4 pacientes seleccionados</p>
          {!visible.length ? <p className="muted">No encontramos pacientes autorizados con esa búsqueda.</p> : (
            <div className="controls" role="group" aria-label="Seleccionar pacientes para revisar">
              {visible.slice(0, 8).map(patient => {
                const isSelected = selected.some(item => item.petId === patient.petId);
                return <button key={patient.petId} type="button" className={`petbot-tool-btn${isSelected ? ' active' : ''}`}
                  aria-pressed={isSelected} disabled={selected.length >= 4 && !isSelected} onClick={() => toggle(patient.petId)}>
                  <span>{patient.petName} · {patient.species}{patient.zoovioId ? ` · ${patient.zoovioId}` : ''}</span>
                </button>;
              })}
            </div>
          )}
          {visible.length > 8 ? <small className="muted">Mostrando 8 de {visible.length}. Escribe un nombre o identificación para acotar la búsqueda.</small> : null}
        </>
      )}

      {selected.map(patient => {
        const canUpload = access.canPerform('manage_lab_orders', patient, { requiredCategory: 'examenes_laboratorio', requiresClinicalWrite: true }).allowed;
        const canRegister = access.canPerform('edit_consultation_draft', patient, { requiredCategory: 'consultas', requiresClinicalWrite: true }).allowed;
        return (
          <article className="petbot-msg petbot-msg-model" key={patient.petId}>
            <h4>{patient.petName} · {patient.species}</h4>
            <ul className="zv-vet-compact-list">
              {summaries.filter(({ permission }) => canRead(patient, permission)).map(({ label, categories }) => {
                const records = (timeline[patient.petId] || []).filter(event => !event.sample && categories.includes(event.category));
                const last = records.reduce<string>((latest, event) => event.date > latest ? event.date : latest, '');
                return <li key={label}><strong>{label}:</strong> {last ? `${records.length} visibles · último ${formatClinicalDate(last)}` : 'Sin registros visibles'}</li>;
              })}
            </ul>
            <div className="controls">
              <button type="button" className="petbot-tool-btn" onClick={() => onOpen('historia', patient.petId)}><ClipboardList size={14} aria-hidden="true" /> Abrir historial</button>
              {canUpload ? <button type="button" className="petbot-tool-btn" onClick={() => onOpen('laboratorio', patient.petId)}><FileUp size={14} aria-hidden="true" /> Cargar informe</button> : null}
              {canRegister ? <button type="button" className="petbot-tool-btn" onClick={() => onOpen('consultas', patient.petId)}><Stethoscope size={14} aria-hidden="true" /> Registrar consulta</button> : null}
            </div>
          </article>
        );
      })}
      {selected.length ? <small className="muted">El resumen muestra solo registros visibles. No confirma que el expediente esté completo.</small> : null}
    </section>
  );
}
