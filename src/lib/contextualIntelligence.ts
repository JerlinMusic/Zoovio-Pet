import { patientReviewTasks } from './anticipatoryExperience';
import type { CareTask } from './proactiveCare';
import { isValidCareDate } from './intelligentContinuity';

type ReferenceScope = 'consultas' | 'alergias_antecedentes' | 'tratamientos_medicamentos' | 'examenes_laboratorio';
const referenceOrder: readonly (readonly ReferenceScope[])[] = [
  ['consultas','alergias_antecedentes','tratamientos_medicamentos','examenes_laboratorio'],
  ['alergias_antecedentes','examenes_laboratorio','consultas','tratamientos_medicamentos'],
  ['tratamientos_medicamentos','consultas','examenes_laboratorio','alergias_antecedentes'],
  ['consultas','alergias_antecedentes','tratamientos_medicamentos','examenes_laboratorio'],
];

/** Reorders only already permitted references; never grants access or modifies clinical data. */
export function orderConsultationReferences<T extends {scope:ReferenceScope}>(groups:readonly T[], step:number):T[] {
  const order=referenceOrder[step] ?? referenceOrder[0];
  return [...groups].sort((a,b)=>order.indexOf(a.scope)-order.indexOf(b.scope));
}

/** Explicit scope, with no fallback to other patients if the selected one has no tasks. */
export function contextualCareTasks(tasks:readonly CareTask[], petId:string, clinicWide:boolean):CareTask[] {
  if(!petId) return [...tasks];
  const current=patientReviewTasks(tasks,petId);
  return clinicWide ? [...current,...tasks.filter(t=>t.petId!==petId)] : current;
}

export interface DatedCareAction { kind:'appointment'|'follow-up'; date:string }
/** Chronological presentation, not medical triage; a real reservation precedes a control on the same day. */
export function orderDatedCareActions<T extends DatedCareAction>(actions:readonly T[]):T[] {
  return [...actions].sort((a,b)=>{
    const aDate=isValidCareDate(a.date)?a.date:'9999-99-99';
    const bDate=isValidCareDate(b.date)?b.date:'9999-99-99';
    return aDate.localeCompare(bDate) || Number(a.kind==='follow-up')-Number(b.kind==='follow-up');
  });
}

/** Partition existing notices for display only; the full input remains available to the calendar. */
export function partitionOwnerNotices<T extends {id:string;priority:'alta'|'media'|'baja';petId?:string}>(notices:readonly T[], activePetId:string | undefined) {
  const priorities = notices.filter(n => n.priority === 'alta');
  const featured = activePetId
    ? priorities.filter(n => !n.petId || n.petId === activePetId).slice(0,3)
    : [];
  const featuredIds = new Set(featured.map(n => n.id));
  const remaining = notices.filter(n => !featuredIds.has(n.id));
  return { featured, remaining, remainingHigh: remaining.filter(n => n.priority === 'alta') };
}
