import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupAuthorizedSearch, indexAuthorizedSearch } from './excellenceExperience';
import { buildOwnerSearchSections, buildVetSearchSections } from './workspaceSearchSections';
import { ZOOVIO_PET_NAV_GROUPS, ZOOVIO_VET_NAV_GROUPS } from './workspaceNavigation';

test('every owner and clinic navigation title stays indexed; catalog actions stay scoped', () => {
  const routes: string[] = [];
  const owner = buildOwnerSearchSections(id => routes.push('tutor:' + id), () => routes.push('tutor:catalogo'));
  const vet = buildVetSearchSections(id => routes.push('clinica:' + id), () => routes.push('clinica:catalogo'));
  assert.equal(owner.length, ZOOVIO_PET_NAV_GROUPS.flatMap(group => group.items).length + 1);
  assert.equal(vet.length, ZOOVIO_VET_NAV_GROUPS.flatMap(group => group.items).length + 1);
  const ownerIndex = indexAuthorizedSearch(owner);
  const vetIndex = indexAuthorizedSearch(vet);
  for (const [sections, index] of [[owner, ownerIndex], [vet, vetIndex]] as const) {
    for (const section of sections) {
      const result = groupAuthorizedSearch(index,section.title);
      assert.equal(result.groups[0]?.items[0]?.id,section.id,section.title);
    }
    groupAuthorizedSearch(index,'catálogo').groups[0]?.items[0]?.action();
  }
  assert.deepEqual(routes,['tutor:catalogo','clinica:catalogo']);
  assert.ok(!buildVetSearchSections(() => {}).some(item => item.id === 'section:catalogo'));
  assert.equal(groupAuthorizedSearch(ownerIndex,'radiografías').total,0);
  assert.equal(groupAuthorizedSearch(vetIndex,'mascota perdida').groups[0]?.items[0]?.id,'section:red_extraviadas');
});
