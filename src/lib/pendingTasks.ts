import type { ContextAlert } from './contextAlerts.ts';
import { isContextUnread, type ReadReceipts } from './smartExperience.ts';
import type { DueMedicationAlertItem } from './medicationReminders';
import type { NextDayAppointmentAlertItem, UpcomingVaccineAlertItem } from './vaccineAlerts';
import type { PushAlert } from '../types/zoovioPet';

export type PendingTaskPriority = 'alta' | 'media' | 'normal';
export type PendingTaskKind = 'cita' | 'vacuna' | 'medicamento' | 'seguimiento' | 'mensaje' | 'alerta';

export interface PendingTaskItem {
  id: string;
  kind: PendingTaskKind;
  priority: PendingTaskPriority;
  statusLabel: string;
  title: string;
  detail: string;
  petId?: string;
  targetAlertType?: PushAlert['alertType'];
  contextAlert?: ContextAlert;
}

const PRIORITY_RANK: Record<PendingTaskPriority, number> = {
  alta: 0,
  media: 1,
  normal: 2,
};

export function buildPendingTasks(params: {
  profile: 'owner' | 'vet';
  contextAlerts: readonly ContextAlert[];
  receipts: ReadReceipts;
  upcomingVaccineAlerts: readonly UpcomingVaccineAlertItem[];
  tomorrowAppointmentAlerts: readonly NextDayAppointmentAlertItem[];
  dueMedicationAlerts: readonly DueMedicationAlertItem[];
}): PendingTaskItem[] {
  const {
    profile,
    contextAlerts,
    receipts,
    upcomingVaccineAlerts,
    tomorrowAppointmentAlerts,
    dueMedicationAlerts,
  } = params;

  const items: PendingTaskItem[] = [];
  const seen = new Set<string>();
  const add = (task: PendingTaskItem) => {
    if (seen.has(task.id)) return;
    seen.add(task.id);
    items.push(task);
  };

  for (const med of dueMedicationAlerts) {
    add({
      id: `med:${med.alertKey}`,
      kind: 'medicamento',
      priority: 'alta',
      statusLabel: med.urgency === 'vencida' ? 'Dosis vencida' : 'Dosis pendiente',
      title: `${med.medicationName} · ${med.petName}`,
      detail: `${med.dosage}${med.scheduledTime ? ` · ${med.scheduledTime}` : ''}`,
      petId: med.petId,
      targetAlertType: 'medicamento_dosis',
    });
  }

  for (const appt of tomorrowAppointmentAlerts) {
    add({
      id: `appt:${appt.appointmentId}`,
      kind: 'cita',
      priority: 'alta',
      statusLabel: appt.status === 'confirmada' ? 'Confirmada próxima' : 'Por confirmar',
      title: `${appt.reason || 'Cita próxima'} · ${appt.petName}`,
      detail: [appt.requestedDate, appt.requestedTime, appt.clinicName].filter(Boolean).join(' · '),
      petId: appt.petId,
      targetAlertType: 'cita_proxima',
    });
  }

  for (const vac of upcomingVaccineAlerts) {
    const overdue = vac.daysRemaining < 0;
    add({
      id: `vac:${vac.alertKey}`,
      kind: 'vacuna',
      priority: overdue || vac.daysRemaining <= 3 ? 'alta' : 'media',
      statusLabel: overdue ? 'Vencida' : 'Próxima',
      title: `${vac.vaccineTitle} · ${vac.petName}`,
      detail: `Fecha: ${vac.nextDueDate}`,
      petId: vac.petId,
      targetAlertType: 'vacuna_proxima',
    });
  }

  for (const alert of contextAlerts) {
    if (!isContextUnread(alert, receipts)) continue;
    const priority: PendingTaskPriority =
      alert.priority === 'alta' ? 'alta' : alert.category === 'cita' ? 'media' : 'normal';
    const kind: PendingTaskKind =
      alert.category === 'mensaje'
        ? 'mensaje'
        : alert.category === 'cita'
        ? 'cita'
        : 'alerta';
    add({
      id: `ctx:${alert.id}`,
      kind,
      priority,
      statusLabel:
        alert.category === 'mensaje'
          ? 'Sin leer'
          : profile === 'vet'
          ? 'Pendiente clínica'
          : 'Por revisar',
      title: alert.title,
      detail: alert.body,
      petId: alert.petId,
      targetAlertType: alert.pushType,
      contextAlert: alert,
    });
  }

  return items.sort((a, b) => PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]);
}
