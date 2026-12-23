import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  addMonthsToIsoDate,
  getVaccineProtocolsForSpecies,
  inferVaccineProtocolId,
  suggestNextVaccineDose,
} from './vaccineSchedule.ts';

test('addMonthsToIsoDate handles annual booster and Feb 29 leap year clamping cleanly', () => {
  assert.equal(addMonthsToIsoDate('2026-11-21', 12), '2027-11-21');
  assert.equal(addMonthsToIsoDate('2024-02-29', 12), '2025-02-28');
  assert.equal(addDaysToIsoDate('2026-11-21', 21), '2026-12-12');
});

test('inferVaccineProtocolId matches canine and feline clinical vaccine names', () => {
  assert.equal(inferVaccineProtocolId('Vacuna Antirrábica 2026', 'Perro'), 'rabia');
  assert.equal(inferVaccineProtocolId('Séxtuple refuerzo anual', 'Perro'), 'polivalente_canina');
  assert.equal(inferVaccineProtocolId('Triple felina FVRCP', 'Gato'), 'triple_felina');
  assert.equal(inferVaccineProtocolId('Bordetella intranasal', 'Perro'), 'tos_perreras');
  assert.equal(inferVaccineProtocolId('Leucemia felina FeLV', 'Gato'), 'leucemia_felina');
});

test('suggestNextVaccineDose returns standard annual and primary puppy/kitten intervals', () => {
  const rabies = suggestNextVaccineDose({
    protocolId: 'rabia',
    applicationDate: '2026-11-21',
    regimen: 'estandar',
  });
  assert.equal(rabies.suggestedDate, '2027-11-21');
  assert.equal(rabies.hasPrimaryOption, false);

  const puppyCombo = suggestNextVaccineDose({
    protocolId: 'polivalente_canina',
    applicationDate: '2026-11-21',
    regimen: 'primovacunacion',
  });
  assert.equal(puppyCombo.suggestedDate, '2026-12-12');
  assert.equal(puppyCombo.standardDate, '2027-11-21');
  assert.equal(puppyCombo.hasPrimaryOption, true);
});

test('getVaccineProtocolsForSpecies prioritizes species-appropriate vaccines first', () => {
  const catList = getVaccineProtocolsForSpecies('Gato');
  assert.equal(catList[0].id, 'triple_felina');
  assert.equal(catList[1].id, 'leucemia_felina');
});
