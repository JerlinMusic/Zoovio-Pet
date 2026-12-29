import type { PetBotRoleMode } from './petbot';
import type { PetBotTaskKind } from './petbotAgent';

/**
 * Evolución 7: Estados oficiales de tareas gestionadas por PetBot.
 */
export type PetBotTrackedTaskStatus =
  | 'pendiente'
  | 'en_proceso'
  | 'requiere_informacion'
  | 'requiere_aprobacion'
  | 'completada'
  | 'fallida'
  | 'cancelada';

export const PETBOT_TRACKED_TASK_STATUS_LABELS: Record<PetBotTrackedTaskStatus, string> = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  requiere_informacion: 'Requiere información',
  requiere_aprobacion: 'Requiere aprobación',
  completada: 'Completada',
  fallida: 'Fallida',
  cancelada: 'Cancelada',
};

export interface PetBotTrackedTask {
  id: string;
  userId: string;
  roleMode: PetBotRoleMode;
  title: string;
  detail: string;
  status: PetBotTrackedTaskStatus;
  dueDate?: string;
  assignee?: string;
  linkedKind?: PetBotTaskKind;
  seedValues?: Record<string, string>;
  createdAtIso: string;
  updatedAtIso: string;
}

const TASKS_KEY_PREFIX = 'zoovio:petbot-tasks:v1:';
const MAX_STORED_TASKS = 40;

export function getPetBotTasksStorageKey(userId: string, roleMode: PetBotRoleMode): string {
  return `${TASKS_KEY_PREFIX}${userId || 'anon'}:${roleMode}`;
}

export function loadPetBotTrackedTasks(userId: string, roleMode: PetBotRoleMode): PetBotTrackedTask[] {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return [];
    const raw = window.localStorage.getItem(getPetBotTasksStorageKey(userId, roleMode));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((t) => t && t.userId === (userId || 'anon') && t.roleMode === roleMode)
      : [];
  } catch {
    return [];
  }
}

export function savePetBotTrackedTasks(
  userId: string,
  roleMode: PetBotRoleMode,
  tasks: PetBotTrackedTask[]
): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    window.localStorage.setItem(
      getPetBotTasksStorageKey(userId, roleMode),
      JSON.stringify(tasks.slice(0, MAX_STORED_TASKS))
    );
  } catch {
    // Non-fatal storage error
  }
}

export function createPetBotTrackedTask(params: {
  userId: string;
  roleMode: PetBotRoleMode;
  title: string;
  detail?: string;
  dueDate?: string;
  assignee?: string;
  status?: PetBotTrackedTaskStatus;
  linkedKind?: PetBotTaskKind;
  seedValues?: Record<string, string>;
}): PetBotTrackedTask {
  const nowIso = new Date().toISOString();
  return {
    id: `pbtask_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: params.userId || 'anon',
    roleMode: params.roleMode,
    title: params.title.trim().slice(0, 120),
    detail: (params.detail || '').trim().slice(0, 400),
    status: params.status || 'pendiente',
    dueDate: params.dueDate && /^\d{4}-\d{2}-\d{2}$/.test(params.dueDate) ? params.dueDate : undefined,
    assignee: params.assignee ? params.assignee.trim().slice(0, 80) : undefined,
    linkedKind: params.linkedKind,
    seedValues: params.seedValues,
    createdAtIso: nowIso,
    updatedAtIso: nowIso,
  };
}

export function updatePetBotTrackedTaskStatus(
  tasks: PetBotTrackedTask[],
  taskId: string,
  status: PetBotTrackedTaskStatus,
  detailAppend?: string
): PetBotTrackedTask[] {
  const nowIso = new Date().toISOString();
  return tasks.map((task) => {
    if (task.id !== taskId) return task;
    return {
      ...task,
      status,
      detail: detailAppend ? `${task.detail}${task.detail ? ' · ' : ''}${detailAppend}`.slice(0, 400) : task.detail,
      updatedAtIso: nowIso,
    };
  });
}

export function isActiveTrackedTaskStatus(status: PetBotTrackedTaskStatus): boolean {
  return (
    status === 'pendiente' ||
    status === 'en_proceso' ||
    status === 'requiere_informacion' ||
    status === 'requiere_aprobacion'
  );
}

/**
 * Detecta creación rápida de tareas en lenguaje natural: "crea una tarea para..." / "agregar tarea..."
 */
export function parseCreateTaskIntent(input: string): { title: string; dueDate?: string } | null {
  const match = /(?:crea(?:r)?|agrega(?:r)?|anota(?:r)?|nueva)\s+(?:una\s+)?tarea(?:\s+(?:de|para))?\s+(.{3,120})/i.exec(input.trim());
  if (!match) return null;
  let title = match[1].trim().replace(/[.!?]+$/, '');
  const isoMatch = /\b(20\d{2}-\d{2}-\d{2})\b/.exec(title);
  let dueDate: string | undefined;
  if (isoMatch) {
    dueDate = isoMatch[1];
  } else if (/\bma[ñn]ana\b/i.test(title)) {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    dueDate = d.toISOString().slice(0, 10);
  } else if (/\bhoy\b/i.test(title)) {
    dueDate = new Date().toISOString().slice(0, 10);
  }
  title = title.slice(0, 120);
  return { title, dueDate };
}
