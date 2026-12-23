import { formatClinicalDate } from '../../lib/zoovioDesign';
import React, { useMemo, useState } from 'react';
import { CalendarPlus, Download, MessageSquare, Plus, ShieldCheck, Syringe } from 'lucide-react';
import type { DewormingOwnerPayload } from '../../lib/zoovioPet';
import { parseEntryPayload } from '../../lib/zoovioPet';
import type { UpcomingVaccineAlertItem } from '../../lib/vaccineAlerts';
import type { OwnerPetEntry } from '../../types/zoovioPet';

interface ClinicalVaccineRow {
  id: string;
  title: string;
  date: string;
  clinic: string;
  nextDueDate?: string;
  verificationLabel: string;
}

interface OwnerPreventiveHealthViewProps {
  petId: string;
  petName: string;
  clinicalVaccines: ClinicalVaccineRow[];
  upcomingAlerts: UpcomingVaccineAlertItem[];
  ownerDewormingEntries: OwnerPetEntry[];
  onSaveOwnerDeworming: (
    petId: string,
    date: string,
    payload: DewormingOwnerPayload
  ) => Promise<void>;
  onDeleteOwnerEntry: (entryId: string) => Promise<void>;
  onScheduleVaccineConsult: (vaccineHint?: string) => void;
  onChatHabitualClinic: (topic: string) => void;
}

export function OwnerPreventiveHealthView({
  petId,
  petName,
  clinicalVaccines,
  upcomingAlerts,
  ownerDewormingEntries,
  onSaveOwnerDeworming,
  onDeleteOwnerEntry,
  onScheduleVaccineConsult,
  onChatHabitualClinic,
}: OwnerPreventiveHealthViewProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [kind, setKind] = useState<'interna' | 'externa' | 'mixta'>('interna');
  const [productName, setProductName] = useState('');
  const [doseOrPresentation, setDoseOrPresentation] = useState('');
  const [appliedDate, setAppliedDate] = useState(todayIso);
  const [nextDueDate, setNextDueDate] = useState('');
  const [clinicOrSource, setClinicOrSource] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const petDewormings = useMemo(
    () =>
      ownerDewormingEntries
        .filter((e) => e.petId === petId && e.entryType === 'deworming_owner')
        .sort((a, b) => b.entryDate.localeCompare(a.entryDate)),
    [ownerDewormingEntries, petId]
  );

  const handleAddDeworming = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!productName.trim()) return;
    setSaving(true);
    setFeedback('');
    try {
      await onSaveOwnerDeworming(petId, appliedDate, {
        kind,
        productName: productName.trim(),
        doseOrPresentation: doseOrPresentation.trim(),
        nextDueDate: nextDueDate.trim(),
        clinicOrSource: clinicOrSource.trim() || 'Registro en casa (tutor)',
        sourceOrigin: 'aportado_propietario',
      });
      setProductName('');
      setDoseOrPresentation('');
      setNextDueDate('');
      setClinicOrSource('');
      setFeedback('Desparasitación registrada como seguimiento del propietario.');
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo guardar el registro.');
    } finally {
      setSaving(false);
    }
  };

  const handleExportVaccineIcs = () => {
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Zoovio Pet//Prevencion//ES',
    ];
    for (const al of upcomingAlerts.filter((a) => a.petId === petId)) {
      const compactDate = al.nextDueDate.replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:${al.recordId}@zooviopet`,
        `DTSTART;VALUE=DATE:${compactDate}`,
        `SUMMARY:Refuerzo vacuna ${al.vaccineTitle} (${petName})`,
        `DESCRIPTION:Clínica/origen: ${al.clinicOrVet || 'Zoovio Health'}`,
        'END:VEVENT'
      );
    }
    lines.push('END:VCALENDAR');
    const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `vacunas-${petName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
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

      {/* 1. Clinical Vaccination Scheme (Read-only from Zoovio Health) */}
      <section className="card" aria-labelledby="zpVaccinesTitle">
        <div className="bar">
          <div>
            <h2 id="zpVaccinesTitle">
              <Syringe size={18} aria-hidden="true" /> Vacunación clínica de {petName}
            </h2>
            <p className="muted completeness-meta">
              Esquema oficial administrado desde Zoovio Health. Solo las clínicas veterinarias emiten o validan vacunas clínicas.
            </p>
          </div>
          <div className="controls">
            {upcomingAlerts.some((a) => a.petId === petId) ? (
              <button type="button" className="pp-btn alt" onClick={handleExportVaccineIcs}>
                <Download size={15} aria-hidden="true" />
                Exportar refuerzos (.ics)
              </button>
            ) : null}
            <button
              type="button"
              className="pp-btn"
              onClick={() => onScheduleVaccineConsult('Refuerzo o esquema de vacunación')}
            >
              <CalendarPlus size={15} aria-hidden="true" />
              Agendar refuerzo
            </button>
          </div>
        </div>

        <div className="zp-list">
          {clinicalVaccines.length === 0 ? (
            <p className="muted">
              Aún no hay vacunas registradas en el historial clínico de {petName}. Agenda una valoración con una clínica verificada.
            </p>
          ) : (
            clinicalVaccines.map((vac) => (
              <article key={vac.id} className="zp-list-row">
                <div className="zp-list-main">
                  <strong>{vac.title}</strong>
                  <p className="muted tabular-nums">
                    Aplicada: {formatClinicalDate(vac.date)}
                    {vac.clinic ? ` · ${vac.clinic}` : ''}
                    {vac.nextDueDate ? ` · Próximo refuerzo: ${formatClinicalDate(vac.nextDueDate)}` : ''}
                  </p>
                </div>
                <div className="controls">
                  <span className="zp-meta-line">{vac.verificationLabel}</span>
                  <button
                    type="button"
                    className="pp-btn alt zv-qr-secondary"
                    onClick={() => onChatHabitualClinic(`Consulta sobre vacuna ${vac.title} de ${petName}`)}
                  >
                    <MessageSquare size={14} aria-hidden="true" />
                    Consultar clínica
                  </button>
                </div>
              </article>
            ))
          )}
        </div>
      </section>

      {/* 2. Deworming Prevention & Owner Tracking (§6.7) */}
      <section className="card" aria-labelledby="zpDewormTitle">
        <div className="bar">
          <div>
            <h2 id="zpDewormTitle">
              <ShieldCheck size={18} aria-hidden="true" /> Control de desparasitación interna y externa
            </h2>
            <p className="muted completeness-meta">
              Distingue las aplicaciones registradas por el tutor en casa de las certificadas por tu clínica veterinaria.
            </p>
          </div>
        </div>

        <form onSubmit={(e) => void handleAddDeworming(e)} className="zp-form-panel">
          <h3>
            <Plus size={16} aria-hidden="true" /> Registrar desparasitación (aporte del propietario)
          </h3>
          <div className="wizard-two-col">
            <label className="pp-label">
              Tipo de protección
              <select
                className="pp-select"
                value={kind}
                onChange={(e) => setKind(e.target.value as 'interna' | 'externa' | 'mixta')}
              >
                <option value="interna">Desparasitación interna</option>
                <option value="externa">Control externo (pulgas / garrapatas)</option>
                <option value="mixta">Protección mixta (interna + externa)</option>
              </select>
            </label>
            <label className="pp-label">
              Producto / principio activo *
              <input
                type="text"
                className="pp-input"
                required
                maxLength={100}
                placeholder="Ej. NexGard Spectra / Drontal"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
              />
            </label>
          </div>

          <div className="care-three-col">
            <label className="pp-label">
              Fecha de aplicación *
              <input
                type="date"
                className="pp-input"
                required
                value={appliedDate}
                onChange={(e) => setAppliedDate(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Próxima aplicación sugerida
              <input
                type="date"
                className="pp-input"
                value={nextDueDate}
                onChange={(e) => setNextDueDate(e.target.value)}
              />
            </label>
            <label className="pp-label">
              Presentación / dosis
              <input
                type="text"
                className="pp-input"
                maxLength={80}
                placeholder="Ej. 1 tableta masticable"
                value={doseOrPresentation}
                onChange={(e) => setDoseOrPresentation(e.target.value)}
              />
            </label>
          </div>

          <label className="pp-label">
            Origen / recomendación
            <input
              type="text"
              className="pp-input"
              maxLength={120}
              placeholder="Ej. Indicada en último control o aplicación en casa"
              value={clinicOrSource}
              onChange={(e) => setClinicOrSource(e.target.value)}
            />
          </label>

          <div className="controls">
            <button type="submit" className="pp-btn" disabled={saving}>
              {saving ? 'Guardando…' : 'Guardar registro de desparasitación'}
            </button>
          </div>
        </form>

        <div className="zp-list">
          {petDewormings.length === 0 ? (
            <p className="muted">No hay desparasitaciones registradas en casa para {petName}.</p>
          ) : (
            petDewormings.map((entry) => {
              const p = parseEntryPayload<DewormingOwnerPayload>(entry, {
                kind: 'interna',
                productName: entry.title,
                doseOrPresentation: '',
                nextDueDate: '',
                clinicOrSource: '',
                sourceOrigin: 'aportado_propietario',
              });
              return (
                <article key={entry.id} className="zp-list-row">
                  <div className="zp-list-main">
                    <strong>
                      {p.productName} ({p.kind})
                    </strong>
                    <p className="muted tabular-nums">
                      Aplicada: {formatClinicalDate(entry.entryDate)}
                      {p.doseOrPresentation ? ` · ${p.doseOrPresentation}` : ''}
                      {p.nextDueDate ? ` · Próxima: ${formatClinicalDate(p.nextDueDate)}` : ''}
                    </p>
                  </div>
                  <div className="controls">
                    <span className="zp-meta-line">
                      {p.sourceOrigin === 'clinica_verificada'
                        ? 'Verificado clínica'
                        : 'Aportado por propietario'}
                    </span>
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
            })
          )}
        </div>
      </section>
    </div>
  );
}
