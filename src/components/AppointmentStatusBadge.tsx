import { BadgeCheck, CalendarClock, CalendarOff, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { Appointment, ScheduleBlockEntry } from '../types/zoovioPet';
import './shell/workspace-feedback.css';

const states = {
  solicitada: { text: 'Pendiente por confirmar', Icon: Clock },
  confirmada: { text: 'Confirmada', Icon: CheckCircle2 },
  reprogramada: { text: 'Reprogramada', Icon: RotateCcw },
  completada: { text: 'Completada', Icon: BadgeCheck },
  cancelada: { text: 'Cancelada', Icon: XCircle },
} satisfies Record<Appointment['status'], { text: string; Icon: typeof Clock }>;

export const AGENDA_BLOCK_TYPE_LABELS = {
  bloqueo: 'Bloqueo operativo',
  vacaciones: 'Ausencia / Vacaciones',
  urgencias: 'Franja reservada para urgencias',
} satisfies Record<ScheduleBlockEntry['blockType'], string>;

export function AgendaBlockStatusBadge({ blockType }: { blockType: ScheduleBlockEntry['blockType'] }) {
  return (
    <span className="care-status-tag status-bloqueada zt-status-badge">
      <CalendarOff size={13} aria-hidden="true" />
      Bloqueada · {AGENDA_BLOCK_TYPE_LABELS[blockType] ?? 'Tipo no disponible'}
    </span>
  );
}

export function AppointmentStatusBadge({
  appointmentId,
  status,
}: { appointmentId?: string; status: Appointment['status'] }) {
  const previous = useRef({ appointmentId, status });
  const [showConfirmation, setShowConfirmation] = useState(false);

  useEffect(() => {
    const before = previous.current;
    previous.current = { appointmentId, status };
    setShowConfirmation(Boolean(
      appointmentId && appointmentId === before.appointmentId &&
      before.status !== status && status === 'confirmada' &&
      window.matchMedia('(prefers-reduced-motion: no-preference)').matches
    ));
  }, [appointmentId, status]);

  const { text, Icon } = states[status] ?? { text: 'Estado no disponible', Icon: CalendarClock };
  return (
    <span
      className={`care-status-tag status-${status} zt-status-badge`}
      data-confirmation-motion={status === 'confirmada' && showConfirmation ? '' : undefined}
      onAnimationEnd={(event) => {
        if (event.animationName === 'zv-workspace-check-in') setShowConfirmation(false);
      }}
    >
      <Icon size={13} aria-hidden="true" />{text}
    </span>
  );
}
