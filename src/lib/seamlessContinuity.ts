/** Deterministic identity and stale-context guard for appointment-linked clinical records. */
type AppointmentIdentity={id:string;petId:string;ownerId:string;clinicId:string;clinicOwnerId:string;requestedDate:string;requestedTime:string;status:string;branchId?:string};
export function appointmentClinicalRecordId(appointmentId:string):string {
  const id='rec_appt_'+appointmentId;
  if(!appointmentId || !/^[a-zA-Z0-9_-]+$/.test(id) || id.length>128) throw new Error('Identificador de cita inválido.');
  return id;
}
export function assertAppointmentClosure(
  expected:AppointmentIdentity, current:AppointmentIdentity|undefined,
  context:{clinicId:string;clinicOwnerId:string;branchId:string;allowedBranchIds?:readonly string[]}
):void {
  if(!current || current.id!==expected.id || current.petId!==expected.petId || current.ownerId!==expected.ownerId ||
    current.clinicId!==expected.clinicId || current.clinicOwnerId!==expected.clinicOwnerId ||
    current.clinicId!==context.clinicId || current.clinicOwnerId!==context.clinicOwnerId) {
    throw new Error('La cita no corresponde al contexto de atención.');
  }
  if(!['confirmada','reprogramada','solicitada'].includes(current.status)) throw new Error('La cita ya está cerrada o no admite cierre. Revisa el historial antes de repetir la atención.');
  if(current.requestedDate!==expected.requestedDate || current.requestedTime!==expected.requestedTime ||
    (current.branchId||'')!==(expected.branchId||'') ||
    (context.branchId && current.branchId!==context.branchId) ||
    (context.allowedBranchIds?.length && (!current.branchId || !context.allowedBranchIds.includes(current.branchId)))) {
    throw new Error('La cita cambió de horario o sede. Abre nuevamente la atención.');
  }
}
