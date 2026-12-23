import { formatClinicalDate } from '../lib/zoovioDesign';
import React from 'react';
import { CalendarClock, ClockAlert, Stethoscope, Syringe } from 'lucide-react';
import type { UpcomingHealthItem } from '../lib/upcomingEvents';

interface UpcomingHealthCardProps {
  petName: string;
  items: UpcomingHealthItem[];
  canManageControls?: boolean;
  onInspectItem: (item: UpcomingHealthItem) => void;
  onOpenSchedule: () => void;
  onOpenNewVisit?: () => void;
}

export function UpcomingHealthCard({
  petName,
  items,
  canManageControls = false,
  onInspectItem,
  onOpenSchedule,
  onOpenNewVisit,
}: UpcomingHealthCardProps) {
  const pendingCount = items.filter((item) => item.isPending).length;

  return (
    <section className="card upcoming-section-card" aria-labelledby="upcomingHealthHeading">
      <div className="bar">
        <div>
          <h2 id="upcomingHealthHeading">Próximamente</h2>
          <p className="muted completeness-meta tabular-nums">
            Vacunas y controles médicos de {petName} en los próximos 30 días
            {items.length > 0
              ? ` · ${items.length} ${items.length === 1 ? 'programado' : 'programados'}${
                  pendingCount > 0
                    ? ` (${pendingCount} ${pendingCount === 1 ? 'pendiente' : 'pendientes'} primero)`
                    : ''
                }`
              : ''}
            .
          </p>
        </div>
        <div className="controls">
          <button type="button" className="pp-btn alt" onClick={onOpenSchedule}>
            <CalendarClock size={16} aria-hidden="true" />
            Ver citas
          </button>
          {canManageControls && onOpenNewVisit ? (
            <button type="button" className="pp-btn alt" onClick={onOpenNewVisit}>
              Registrar control
            </button>
          ) : null}
        </div>
      </div>

      {items.length === 0 ? (
        <div className="upcoming-empty">
          <p className="muted">
            No hay vacunas ni controles médicos programados para {petName} en los próximos 30 días.
          </p>
        </div>
      ) : (
        <ul className="upcoming-list">
          {items.map((item) => (
            <li
              key={item.key}
              className={`upcoming-row ${item.isPending ? 'is-pending' : ''}`}
            >
              <div
                className={`upcoming-icon ${
                  item.kind === 'vacuna' ? 'is-vaccine' : 'is-control'
                }`}
                aria-hidden="true"
              >
                {item.kind === 'vacuna' ? <Syringe size={16} /> : <Stethoscope size={16} />}
              </div>

              <div className="upcoming-body">
                <div className="upcoming-title-line">
                  <strong className="upcoming-title">{item.title}</strong>
                  {item.isPending ? (
                    <span className="upcoming-status-priority">
                      <ClockAlert size={14} aria-hidden="true" />
                      {item.statusLabel}
                    </span>
                  ) : (
                    <span className="upcoming-status-normal">{item.statusLabel}</span>
                  )}
                </div>

                <p className="upcoming-meta tabular-nums">
                  {[
                    item.kindLabel,
                    formatClinicalDate(item.dueDate),
                    item.timeLabel ? item.timeLabel : '',
                    item.relativeLabel,
                    item.clinic,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
              </div>

              <button
                type="button"
                className={`pp-btn ${item.isPending ? '' : 'alt'} upcoming-action-btn`}
                onClick={() => onInspectItem(item)}
              >
                {item.actionHint === 'appointment'
                  ? 'Ver cita'
                  : item.actionHint === 'attach'
                  ? 'Adjuntar'
                  : canManageControls && item.actionHint === 'edit'
                  ? 'Revisar'
                  : 'Ver registro'}
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
