/** Resolve only the explicit appointment and packet shared for this exact clinical context. */
type AppointmentSource={id:string;petId:string;ownerId:string;clinicId:string;clinicOwnerId:string;branchId?:string;packetId:string;reason:string;status:string};
type PacketSource={id:string;petId:string;ownerId:string;clinicId:string;clinicOwnerId:string;status:string;reason:string;summaryNotes:string};
export function resolveJourneyContext<A extends AppointmentSource,P extends PacketSource>(input:{
  appointmentId:string;petId:string;ownerId:string;clinicId:string;clinicOwnerId:string;branchId:string;
  allowedBranchIds?:readonly string[];canRead:boolean;appointments:readonly A[];packets:readonly P[];
}):{appointment:A;packet:P|undefined}|undefined {
  if(!input.canRead || !input.appointmentId || !input.petId || !input.ownerId || !input.clinicId || !input.clinicOwnerId) return;
  const aligned=(r:{petId:string;ownerId:string;clinicId:string;clinicOwnerId:string})=>
    r.petId===input.petId && r.ownerId===input.ownerId && r.clinicId===input.clinicId && r.clinicOwnerId===input.clinicOwnerId;
  const appointment=input.appointments.find(a=>a.id===input.appointmentId && aligned(a) &&
    ['solicitada','confirmada','reprogramada','en_espera','en_atencion'].includes(a.status) &&
    (!input.branchId || a.branchId===input.branchId) &&
    (!input.allowedBranchIds?.length || Boolean(a.branchId && input.allowedBranchIds.includes(a.branchId))));
  if(!appointment)return;
  const packet=appointment.packetId ? input.packets.find(p=>p.id===appointment.packetId && aligned(p) && ['activo','revisado'].includes(p.status)):undefined;
  return {appointment,packet};
}
