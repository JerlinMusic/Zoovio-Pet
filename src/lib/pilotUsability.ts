/** Observer-operated, anonymous usability study. No clinical content or identifiers. */
export type StudyRole = 'owner' | 'vet';
export type StudyOutcome = 'independent' | 'assisted' | 'not_completed';
export const STUDY_TASKS = [
  { id: 'owner_calendar', role: 'owner', label: 'Consultar calendario', instruction: 'Desde el inicio, encuentra el calendario de tu mascota.', targetClicks: 1 },
  { id: 'owner_next_care', role: 'owner', label: 'Encontrar el próximo cuidado', instruction: 'Desde el resumen de Luna Demo, identifica el siguiente cuidado indicado por el veterinario y abre la indicación en el expediente. Distingue un control de una cita reservada.', targetClicks: 1 },
  { id: 'owner_appointment', role: 'owner', label: 'Encontrar una cita', instruction: 'Encuentra la próxima cita y señala su fecha y clínica.', targetClicks: null },
  { id: 'owner_history', role: 'owner', label: 'Encontrar el historial', instruction: 'Encuentra un registro sanitario verificado de la mascota seleccionada.', targetClicks: null },
  { id: 'vet_patient', role: 'vet', label: 'Encontrar un paciente', instruction: 'Busca un paciente de demostración y abre su historia autorizada.', targetClicks: null },
  { id: 'vet_consultation', role: 'vet', label: 'Completar consulta ficticia', instruction: 'Abre modo consulta, registra una atención ficticia, revisa los datos y finalízala en la demo aislada. No uses información real.', targetClicks: null },
  { id: 'owner_preparation', role: 'owner', label: 'Preparar consulta', instruction: 'Abre la preparación de consulta de Luna Demo y reúne un motivo ficticio sin enviar datos reales.', targetClicks: null },
  { id: 'vet_agenda', role: 'vet', label: 'Localizar la agenda', instruction: 'Localiza la cita ficticia de Luna Demo e identifica su estado antes de abrir una atención.', targetClicks: null },
  { id: 'vet_resume', role: 'vet', label: 'Retomar consulta', instruction: 'Sal de una consulta con borrador ficticio, vuelve al mismo paciente y recupera el contenido.', targetClicks: null },
] as const;
export type StudyTaskId = typeof STUDY_TASKS[number]['id'];
export interface StudyResult {
  taskId: StudyTaskId;
  outcome: StudyOutcome;
  elapsedSeconds: number;
  clicks: number;
  errors: number;
}
export function summarizeStudy(results: readonly StudyResult[]) {
  return STUDY_TASKS.map(task => {
    const rows = results.filter(r => r.taskId === task.id);
    const independent = rows.filter(r => r.outcome === 'independent').length;
    const completed = rows.filter(r => r.outcome !== 'not_completed').length;
    const durations = rows.map(r => r.elapsedSeconds).sort((a,b)=>a-b);
    const mid = Math.floor(durations.length/2);
    return { ...task, attempts: rows.length, independent, completed,
      independentPercent: rows.length ? Math.round(independent/rows.length*100) : null,
      medianSeconds: rows.length ? Math.round((durations[mid]+durations[(durations.length-1)>>1])/2) : null,
      errorCount: rows.reduce((sum,r)=>sum+r.errors,0) };
  });
}
export function buildStudyCsv(results: readonly StudyResult[]): string {
  const header = 'version,role,task,outcome,elapsed_seconds,observed_clicks,observed_errors';
  return [header,...results.map(r => ['1',STUDY_TASKS.find(t=>t.id===r.taskId)?.role,r.taskId,r.outcome,r.elapsedSeconds,r.clicks,r.errors].join(','))].join('\r\n');
}
