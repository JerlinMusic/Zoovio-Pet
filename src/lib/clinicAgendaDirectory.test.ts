import assert from 'node:assert/strict';
import test from 'node:test';
import { resolveClinicAgendaDirectory } from './clinicAgendaDirectory';
import type { ClinicMembership, VetClinicBranch, VetStaffMember } from '../types/zoovioPet';

const clinic = { id: 'clinic-a', ownerId: 'clinic-owner', isActive: true, address: 'Calle de prueba', city: 'Bogotá' };
const identity = { clinicId: clinic.id, clinicOwnerId: clinic.ownerId };
const branch = (id: string, more: Partial<VetClinicBranch> = {}): VetClinicBranch => ({
  ...identity, id, name: id, city: clinic.city, address: 'Prueba', phone: '', hours: '',
  timezone: 'America/Bogota', isMain: false, isActive: true, createdAtIso: '', ...more,
});
const member = (id: string, more: Partial<ClinicMembership> = {}): ClinicMembership => ({
  ...identity, id, memberUid: id, fullName: id, memberEmail: '', role: 'medico_veterinario',
  specialty: '', professionalLicense: '', branchIds: [], status: 'activo', createdAtIso: '', updatedAtIso: '',
  ...more,
});
const legacy = (id: string, more: Partial<VetStaffMember> = {}): VetStaffMember => ({
  ...member(id), email: '', ...more,
});

test('active branches and treating professionals are scoped to this clinic and authorized branches', () => {
  const result = resolveClinicAgendaDirectory({
    clinic,
    branches: [branch('principal', { isMain: true }), branch('norte'), branch('cerrada', { isActive: false }), branch('ajena', { clinicId: 'clinic-b' })],
    allowedBranchIds: ['main'],
    staff: [legacy('Auxiliar', { role: 'auxiliar' }), legacy('Recepción', { role: 'recepcion' })],
    memberships: [
      member('Dra. Alba', { role: 'especialista', branchIds: ['main'] }),
      member('Dr. Bruno', { branchIds: ['norte'] }),
      member('Dr. César', { clinicOwnerId: 'another-owner' }),
      member('Dr. Diego', { branchIds: ['cerrada'] }),
      member('Dr. Eliseo', { role: 'director_medico' }),
      member('Solo lectura', { role: 'consulta_profesional' }),
    ],
  });
  assert.deepEqual(result.branches.map(b => b.id), ['principal']);
  assert.deepEqual(result.professionals.map(p => p.name), ['Dr. Eliseo', 'Dra. Alba']);
  assert.equal(result.normalizeBranch(undefined), 'principal');
});

test('institutional membership wins over legacy roster while preserving known assignment IDs', () => {
  const result = resolveClinicAgendaDirectory({
    clinic, branches: [branch('norte')],
    staff: [legacy('old-1', { memberUid: 'doc-1' }), legacy('old-2', { memberUid: 'doc-2' })],
    memberships: [
      member('mem-1', { memberUid: 'doc-1', fullName: 'Ana Actual', role: 'especialista', branchIds: ['norte'] }),
      member('mem-2', { memberUid: 'doc-2', status: 'suspendido' }),
    ],
  });
  assert.deepEqual(result.professionals, [{
    id: 'mem-1', name: 'Ana Actual', specialty: '', branchIds: ['norte'], ids: ['old-1', 'doc-1', 'mem-1'],
  }]);
});

test('registration address supports the original main branch, but never reinstates a disabled branch', () => {
  const args = { clinic, staff: [], memberships: [], branches: [] };
  assert.deepEqual(resolveClinicAgendaDirectory(args).branches.map(branch => branch.id), ['main']);
  assert.deepEqual(resolveClinicAgendaDirectory({ ...args, branches: [branch('principal', { isMain: true, isActive: false })] }).branches, []);
  assert.deepEqual(resolveClinicAgendaDirectory({ ...args, clinic: null }).branches, []);
});
