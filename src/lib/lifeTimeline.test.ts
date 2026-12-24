import assert from 'node:assert/strict';
import test from 'node:test';
import { buildVisualLifeTimeline, formatAgeAtDate } from './lifeTimeline.ts';
import type { TimelineEvent } from './timeline.ts';

function ev(id: string, date: string, category: TimelineEvent['category'], title: string): TimelineEvent {
  return {
    id,
    sourceType: 'record',
    sourceId: id,
    date,
    year: date.slice(0, 4),
    yearMonth: date.slice(0, 7),
    category,
    categoryLabel: category,
    title,
    description: '',
    clinicName: 'Clínica Norte',
    professionalName: 'Dra. Ruiz',
    relatedDocuments: [],
    verificationStatus: 'registro_clinico_verificado',
    verificationLabel: 'Verificado',
  };
}

test('formatAgeAtDate calculates readable age progression in Spanish', () => {
  assert.equal(formatAgeAtDate('2023-01-10', '2023-05-15'), '4 meses');
  assert.equal(formatAgeAtDate('2023-01-10', '2024-01-15'), '1 año');
  assert.equal(formatAgeAtDate('2023-01-10', '2025-04-15'), '2 a 3 m');
});

test('buildVisualLifeTimeline marks birth, first consultation, surgeries, vaccines, and diagnoses chronologically', () => {
  const data = buildVisualLifeTimeline({
    petName: 'Luna',
    birthDate: '2024-02-01',
    events: [
      ev('e3', '2025-06-10', 'cirugia', 'Esterilización'),
      ev('e2', '2024-04-20', 'vacuna', 'Polivalente'),
      ev('e1', '2024-03-05', 'consulta', 'Revisión inicial cachorro'),
      ev('e4', '2026-01-12', 'diagnostico', 'Alergia alimentaria leve'),
    ],
  });

  assert.equal(data.summary.firstConsultDate, '2024-03-05');
  assert.equal(data.summary.cirugias, 1);
  assert.equal(data.summary.vacunas, 1);
  assert.equal(data.summary.diagnosticos, 1);
  assert.deepEqual(data.years, ['2024', '2025', '2026']);
  assert.equal(data.chapters[0].milestones[0].kind, 'nacimiento');
  assert.equal(data.chapters[0].milestones[1].kind, 'primera_consulta');
});
