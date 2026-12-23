import test from 'node:test';
import assert from 'node:assert/strict';
import { VET_ROLES, roleHasVetPermission } from './zoovioVetPermissions.ts';

test('administrative assistant has only catalogue and scheduling permissions', () => {
  const role = 'auxiliar_administrativo';
  assert.equal(VET_ROLES[role].clinicalSigner,false);
  assert.deepEqual(VET_ROLES[role].permissions,['configure_catalog','manage_schedule']);
  for (const action of ['configure_catalog','manage_schedule'] as const) assert.equal(roleHasVetPermission(role,action),true);
  for (const action of ['manage_branches_staff','edit_consultation_draft','finalize_consultation','prescribe_medication','add_clinical_addendum','access_patient_emr','export_reports','view_audit'] as const) assert.equal(roleHasVetPermission(role,action),false);
});
