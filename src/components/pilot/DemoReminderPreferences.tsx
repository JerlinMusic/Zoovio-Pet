import type { Appointment } from '../../types/zoovioPet';
import { MEDICATION_LEAD_OPTIONS, type MedicationLeadMinutes } from '../../lib/medicationReminders';
import { REMINDER_LEAD_OPTIONS, type ReminderLeadMinutes } from '../../lib/reminders';
import { VACCINE_LEAD_OPTIONS, type VaccineLeadDays } from '../../lib/vaccineAlerts';

export const DEFAULT_DEMO_REMINDERS = {
  vaccines: true,
  appointments: true,
  medications: true,
  vaccineLead: 7 as VaccineLeadDays,
  appointmentLead: 1440 as ReminderLeadMinutes,
  medicationLead: 0 as MedicationLeadMinutes,
};

export function DemoReminderPreferences({ value, onChange, appointment }: {
  value: typeof DEFAULT_DEMO_REMINDERS;
  onChange: (value: typeof DEFAULT_DEMO_REMINDERS) => void;
  appointment?: Appointment;
}) {
  const appointmentTime = appointment ? Date.parse(appointment.requestedDate + 'T' + appointment.requestedTime) : NaN;
  const simulationTime = Number.isFinite(appointmentTime) && value.appointments
    ? new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' })
      .format(new Date(appointmentTime - value.appointmentLead * 60_000)) : null;
  return <details className="zse-disclosure" open>
    <summary>Preferencias de recordatorios (demo)</summary>
    <div className="zse-disclosure-content pp-form-stack">
      <p className="muted">Ajustes temporales de esta demo. No solicitan permisos ni envían notificaciones al dispositivo.</p>
      <label><input type="checkbox" checked={value.appointments} onChange={e => onChange({ ...value, appointments: e.target.checked })} /> Recordatorios de citas</label>
      <label className="pp-label">Antelación de citas
        <select className="pp-select" value={value.appointmentLead} disabled={!value.appointments}
          onChange={e => onChange({ ...value, appointmentLead: Number(e.target.value) as ReminderLeadMinutes })}>
          {REMINDER_LEAD_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label><input type="checkbox" checked={value.medications} onChange={e => onChange({ ...value, medications: e.target.checked })} /> Recordatorios de medicamentos</label>
      <label className="pp-label">Antelación de medicamentos
        <select className="pp-select" value={value.medicationLead} disabled={!value.medications}
          onChange={e => onChange({ ...value, medicationLead: Number(e.target.value) as MedicationLeadMinutes })}>
          {MEDICATION_LEAD_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      <label><input type="checkbox" checked={value.vaccines} onChange={e => onChange({ ...value, vaccines: e.target.checked })} /> Recordatorios de vacunas</label>
      <label className="pp-label">Antelación de vacunas
        <select className="pp-select" value={value.vaccineLead} disabled={!value.vaccines}
          onChange={e => onChange({ ...value, vaccineLead: Number(e.target.value) as VaccineLeadDays })}>
          {VACCINE_LEAD_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
        </select>
      </label>
      {simulationTime && <p className="muted" role="status">Ejemplo de aviso de cita: {simulationTime}. No se ha programado ningún envío.</p>}
    </div>
  </details>;
}
