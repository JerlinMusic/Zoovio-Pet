import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Bell,
  CalendarClock,
  CheckCircle2,
  ListChecks,
  MessageCircle,
  Pill,
  Syringe,
} from 'lucide-react';
import {
  buildPendingTasks,
  type PendingTaskItem,
  type PendingTaskPriority,
} from '../lib/pendingTasks';
import type { ContextAlert } from '../lib/contextAlerts';
import type { ReadReceipts } from '../lib/smartExperience';
import type { DueMedicationAlertItem } from '../lib/medicationReminders';
import type { NextDayAppointmentAlertItem, UpcomingVaccineAlertItem } from '../lib/vaccineAlerts';
import type { PushAlert } from '../types/zoovioPet';

interface PendingTasksPanelProps {
  profile: 'owner' | 'vet';
  contextAlerts: readonly ContextAlert[];
  receipts: ReadReceipts;
  upcomingVaccineAlerts: readonly UpcomingVaccineAlertItem[];
  tomorrowAppointmentAlerts: readonly NextDayAppointmentAlertItem[];
  dueMedicationAlerts: readonly DueMedicationAlertItem[];
  onOpenTask: (task: PendingTaskItem) => void;
}

const PRIORITY_LABEL: Record<PendingTaskPriority, string> = {
  alta: 'Alta',
  media: 'Media',
  normal: 'Normal',
};

function getTaskIcon(kind: PendingTaskItem['kind']) {
  if (kind === 'medicamento') return Pill;
  if (kind === 'vacuna') return Syringe;
  if (kind === 'cita') return CalendarClock;
  if (kind === 'mensaje') return MessageCircle;
  return Bell;
}

export function PendingTasksPanel({
  profile,
  contextAlerts,
  receipts,
  upcomingVaccineAlerts,
  tomorrowAppointmentAlerts,
  dueMedicationAlerts,
  onOpenTask,
}: PendingTasksPanelProps) {
  const [priorityFilter, setPriorityFilter] = useState<'all' | PendingTaskPriority>('all');

  const allTasks = useMemo(
    () =>
      buildPendingTasks({
        profile,
        contextAlerts,
        receipts,
        upcomingVaccineAlerts,
        tomorrowAppointmentAlerts,
        dueMedicationAlerts,
      }),
    [
      profile,
      contextAlerts,
      receipts,
      upcomingVaccineAlerts,
      tomorrowAppointmentAlerts,
      dueMedicationAlerts,
    ]
  );

  const highCount = allTasks.filter((t) => t.priority === 'alta').length;
  const visibleTasks = useMemo(
    () =>
      priorityFilter === 'all'
        ? allTasks
        : allTasks.filter((t) => t.priority === priorityFilter),
    [allTasks, priorityFilter]
  );

  return (
    <section className="zpt-panel" aria-label="Centro de tareas pendientes">
      <div className="zpt-head">
        <div>
          <h3 className="zpt-title">
            <ListChecks size={17} aria-hidden="true" />
            Centro de tareas pendientes
          </h3>
          <p className="muted zpt-subtitle">
            {profile === 'vet'
              ? 'Reúne citas, seguimientos y avisos prioritarios de la clínica en un solo lugar.'
              : 'Reúne citas, vacunas, dosis y avisos pendientes sin recorrer cada módulo.'}
          </p>
        </div>
        <div className="zpt-stats" aria-label="Resumen de pendientes">
          <span className="zpt-stat tabular-nums">
            <strong>{allTasks.length}</strong> pendientes
          </span>
          {highCount > 0 ? (
            <span className="zpt-stat is-high tabular-nums">
              <AlertTriangle size={12} aria-hidden="true" />
              <strong>{highCount}</strong> prioridad alta
            </span>
          ) : null}
        </div>
      </div>

      {allTasks.length > 0 ? (
        <div className="zpt-filters" role="group" aria-label="Filtrar tareas por prioridad">
          {(['all', 'alta', 'media', 'normal'] as const).map((level) => (
            <button
              key={level}
              type="button"
              className={`zpt-filter-btn${priorityFilter === level ? ' is-active' : ''}`}
              aria-pressed={priorityFilter === level}
              onClick={() => setPriorityFilter(level)}
            >
              {level === 'all' ? 'Todas' : PRIORITY_LABEL[level]}
            </button>
          ))}
        </div>
      ) : null}

      {visibleTasks.length === 0 ? (
        <div className="zpt-empty" role="status">
          <CheckCircle2 size={20} aria-hidden="true" />
          <span>
            {allTasks.length === 0
              ? 'Todo al día. No tienes tareas pendientes en este momento.'
              : 'No hay tareas en este nivel de prioridad.'}
          </span>
        </div>
      ) : (
        <ul className="zpt-list">
          {visibleTasks.slice(0, 8).map((task) => {
            const Icon = getTaskIcon(task.kind);
            return (
              <li key={task.id} className="zpt-item" data-priority={task.priority}>
                <span className="zpt-item-icon" aria-hidden="true">
                  <Icon size={16} />
                </span>
                <div className="zpt-item-copy">
                  <div className="zpt-item-meta">
                    <span className={`zpt-priority is-${task.priority}`}>
                      Prioridad {PRIORITY_LABEL[task.priority].toLowerCase()}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{task.statusLabel}</span>
                  </div>
                  <strong>{task.title}</strong>
                  {task.detail ? <small>{task.detail}</small> : null}
                </div>
                <button
                  type="button"
                  className="pp-btn alt zpt-open-btn"
                  onClick={() => onOpenTask(task)}
                  aria-label={`Abrir ${task.title}`}
                >
                  Ir <ArrowRight size={14} aria-hidden="true" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export type { PendingTaskItem, PushAlert };
