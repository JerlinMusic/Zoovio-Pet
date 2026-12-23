import { isValidCareDate } from './intelligentContinuity';
import type { CareTask, CareKind } from './proactiveCare';

/** Only operational ordering, not clinical urgency. */
const order: Record<CareKind,number> = {'lab-uninterpreted':0,'lab-open':1,'past-appointment':2,'active-treatment':3};
export function patientReviewTasks(tasks:readonly CareTask[], petId:string):CareTask[] {
  return tasks.filter(t=>Boolean(petId)&&t.petId===petId&&t.count>0).sort((a,b)=>order[a.kind]-order[b.kind]);
}

/** Date proximity only; no assumption about clinical importance or urgency. */
export function isUpcomingVisit(date:string,today:string):boolean {
  if(!isValidCareDate(date)||!isValidCareDate(today)) return false;
  const days=(Date.parse(date+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/86400000;
  return days>=0&&days<=2;
}
