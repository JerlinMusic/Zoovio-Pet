/** Operational reminders derived only from existing records, never clinical inference. */
export type CareKind = 'past-appointment' | 'lab-open' | 'lab-uninterpreted' | 'active-treatment';
type Scoped = {id:string;petId:string;clinicId?:string;branchId?:string;status:string};
export interface CareTask {kind:CareKind;petId:string;count:number}
export function buildProactiveCareTasks(input:{
  clinicId:string; branchId:string; today:string;
  appointments:readonly (Scoped & {requestedDate:string})[];
  labs:readonly (Scoped & {clinicalInterpretation:string;results:readonly unknown[]})[];
  treatments:readonly Scoped[];
  canRead:(petId:string,kind:CareKind)=>boolean;
}): CareTask[] {
  if (!input.clinicId) return [];
  const groups = new Map<string,CareTask>();
  const seen = new Set<string>();
  const add = (record:Scoped,kind:CareKind) => {
    if (!record.id || !record.petId || record.clinicId !== input.clinicId ||
      (input.branchId && record.branchId !== input.branchId) || !input.canRead(record.petId,kind)) return;
    const unique = JSON.stringify([kind,record.id,record.petId]);
    if(seen.has(unique)) return;
    seen.add(unique);
    const key=JSON.stringify([kind,record.petId]);
    const previous=groups.get(key);
    groups.set(key,{kind,petId:record.petId,count:(previous?.count||0)+1});
  };
  for (const a of input.appointments) {
    if (['confirmada','reprogramada','solicitada','en_espera','en_atencion'].includes(a.status) &&
      /^\d{4}-\d{2}-\d{2}$/.test(a.requestedDate) && a.requestedDate < input.today) add(a,'past-appointment');
  }
  for (const l of input.labs) {
    if (['solicitado','muestra_tomada','en_proceso'].includes(l.status)) add(l,'lab-open');
    if (l.status==='completado' && (l.results?.length ?? 0)>0 && !l.clinicalInterpretation?.trim()) add(l,'lab-uninterpreted');
  }
  for (const t of input.treatments) if (t.status==='activo') add(t,'active-treatment');
  return [...groups.values()];
}
