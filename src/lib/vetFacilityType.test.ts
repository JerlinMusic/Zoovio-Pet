import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyVetFacilityTypeTag,
  extractVetFacilityTypeTag,
  matchesVetFacilityFilter,
  resolveVetFacilityType,
  stripVetFacilityTypeTag,
} from './vetFacilityType';

test('resolveVetFacilityType distinguishes clínica vs consultorio accurately from tags and names', () => {
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Clínica Veterinaria Bosque Verde' }),
    'clinica'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Hospital Veterinario del Norte' }),
    'clinica'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Consultorio Veterinario San Martín' }),
    'consultorio'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Dra. Camila Restrepo' }),
    'consultorio'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Dr. Julián Méndez · MVZ' }),
    'consultorio'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: 'Veterinaria de ejemplo' }),
    'clinica'
  );
  assert.equal(
    resolveVetFacilityType({ clinicName: '' }),
    'sin_especificar'
  );
});

test('explicit [TipoVet:...] tag overrides inferred name and strips cleanly for UI display', () => {
  const taggedNotes = applyVetFacilityTypeTag(
    'Control postoperatorio sin novedades.',
    'consultorio',
    700
  );
  assert.equal(extractVetFacilityTypeTag(taggedNotes), 'consultorio');
  assert.equal(
    resolveVetFacilityType({
      clinicName: 'Clínica Central',
      notes: taggedNotes,
    }),
    'consultorio'
  );
  assert.equal(
    stripVetFacilityTypeTag(taggedNotes),
    'Control postoperatorio sin novedades.'
  );

  // Re-tagging replaces prior tag without duplicating
  const retagged = applyVetFacilityTypeTag(taggedNotes, 'clinica', 700);
  assert.equal(extractVetFacilityTypeTag(retagged), 'clinica');
  assert.equal(
    stripVetFacilityTypeTag(retagged),
    'Control postoperatorio sin novedades.'
  );

  // Filtering helper
  assert.equal(matchesVetFacilityFilter('clinica', 'all'), true);
  assert.equal(matchesVetFacilityFilter('clinica', 'clinica'), true);
  assert.equal(matchesVetFacilityFilter('clinica', 'consultorio'), false);
  assert.equal(matchesVetFacilityFilter('sin_especificar', 'clinica'), false);
});

test('resolveVetFacilityType uses directory clinic specialty when establishment name is generic', () => {
  const result = resolveVetFacilityType({
    clinicName: 'Huellas Sur',
    directoryClinics: [
      { name: 'Huellas Sur', specialty: 'Consultorio veterinario felino' },
    ],
  });
  assert.equal(result, 'consultorio');
});
