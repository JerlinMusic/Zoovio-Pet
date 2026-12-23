import type { Clinic, ClinicMembership, VetClinicBranch, VetStaffMember } from '../types/zoovioPet';

type AgendaClinic = Pick<Clinic, 'id' | 'ownerId' | 'address' | 'city' | 'isActive'>;
type BranchOption = Pick<VetClinicBranch, 'id' | 'name' | 'city' | 'timezone' | 'isMain'>;
type RosterRecord = VetStaffMember | ClinicMembership;
const treatingRoles = new Set(['director_medico', 'medico_veterinario', 'especialista']);

export function resolveClinicAgendaDirectory({
  clinic, branches, staff, memberships, allowedBranchIds,
}: {
  clinic: AgendaClinic | null;
  branches: VetClinicBranch[];
  staff: VetStaffMember[];
  memberships: ClinicMembership[];
  allowedBranchIds?: string[];
}) {
  const inClinic = (entry: { clinicId: string; clinicOwnerId: string }) =>
    Boolean(clinic && clinic.isActive !== false && entry.clinicId === clinic.id && entry.clinicOwnerId === clinic.ownerId);
  const registered = branches.filter(inClinic);
  const primaryId = registered.find(branch => branch.isMain)?.id ??
    registered.find(branch => branch.id === 'main')?.id ?? 'main';
  const normalizeBranch = (id?: string) => !id || id === 'main' ? primaryId : id;
  const allowed = new Set(allowedBranchIds?.map(normalizeBranch));
  const activeBranches: BranchOption[] = registered.filter(branch => branch.isActive === true && typeof branch.name === 'string' && branch.name.trim());
  // A clinic with only its registration address still has the original main location.
  if (!registered.length && clinic?.isActive !== false && clinic?.address.trim()) {
    activeBranches.push({ id: 'main', name: 'Sede principal', city: clinic.city, timezone: 'America/Bogota', isMain: true });
  }
  const visibleBranches = activeBranches
    .filter(branch => !allowed.size || allowed.has(branch.id))
    .sort((a, b) => Number(b.isMain) - Number(a.isMain) || a.name.localeCompare(b.name, 'es'));
  const visibleIds = new Set(visibleBranches.map(branch => branch.id));

  const people = new Map<string, { record: RosterRecord; ids: string[] }>();
  // The institutional membership is authoritative, including when suspended or reassigned.
  for (const record of [...staff, ...memberships]) {
    if (!inClinic(record) || !record.id || !record.memberUid) continue;
    const previous = people.get(record.memberUid);
    people.set(record.memberUid, { record, ids: [...new Set([...(previous?.ids ?? []), record.id, record.memberUid])] });
  }
  const professionals = [...people.values()].flatMap(({ record, ids }) => {
    if (record.status !== 'activo' || !treatingRoles.has(record.role) || typeof record.fullName !== 'string' || !record.fullName.trim()) return [];
    const branchIds = [...new Set((Array.isArray(record.branchIds) ? record.branchIds : []).filter(id => typeof id === 'string' && id).map(normalizeBranch))];
    if (branchIds.length ? !branchIds.some(id => visibleIds.has(id)) : allowed.size > 0 && !visibleIds.size) return [];
    return [{
      id: record.id,
      name: record.fullName.trim(),
      specialty: typeof record.specialty === 'string' ? record.specialty.trim() : '',
      ids,
      branchIds,
    }];
  }).sort((a, b) => a.name.localeCompare(b.name, 'es'));

  return { branches: visibleBranches, professionals, normalizeBranch, allowedBranchIds: allowed };
}
