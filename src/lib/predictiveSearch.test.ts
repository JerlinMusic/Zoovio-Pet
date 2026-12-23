import test from 'node:test';
import assert from 'node:assert/strict';
import {
  findHighlightRanges,
  normalizeSearchText,
  searchActivePetHistory,
  type PredictiveHistoryItem,
} from './predictiveSearch';

const SAMPLE_ITEMS: PredictiveHistoryItem[] = [
  {
    key: 'doc_1',
    id: 'doc_1',
    source: 'document',
    petId: 'pet_luna',
    petName: 'Luna',
    kind: 'documento',
    kindLabel: 'Documento clínico',
    title: 'Vacuna antirrábica anual',
    typeLabel: 'Vacuna',
    categoryLabel: 'Vacunación',
    date: '2026-03-14',
    clinic: 'Clínica Bosque Verde',
    notes: 'Refuerzo anual sin reacciones adversas.',
    followUp: '2027-03-14',
    statusLabel: 'Archivo disponible',
    hasFile: true,
    fileName: 'carne-rabia-luna-2026.pdf',
    fileDataUrl: 'data:application/pdf;base64,AAAA',
  },
  {
    key: 'rec_1',
    id: 'rec_1',
    source: 'record',
    petId: 'pet_luna',
    petName: 'Luna',
    kind: 'registro',
    kindLabel: 'Registro de salud',
    title: 'Consulta dermatológica por prurito',
    typeLabel: 'Consulta',
    categoryLabel: 'Consulta',
    date: '2026-04-02',
    clinic: 'Dra. Camila Restrepo · Centro Vet Norte',
    notes: 'Se indica baño medicado semanal y control en 15 días.',
    followUp: '2026-04-17',
    weightKg: 14.2,
    statusLabel: 'Registrada por el tutor',
    hasFile: false,
  },
  {
    key: 'doc_2',
    id: 'doc_2',
    source: 'document',
    petId: 'pet_luna',
    petName: 'Luna',
    kind: 'documento',
    kindLabel: 'Documento clínico',
    title: 'Hemograma y perfil bioquímico',
    typeLabel: 'Examen',
    categoryLabel: 'Examen',
    date: '2026-02-19',
    clinic: 'Laboratorio PetLab',
    notes: 'Valores hepáticos y renales dentro de rango normal.',
    followUp: '',
    statusLabel: 'Archivo disponible',
    hasFile: true,
    fileName: 'hemograma-feb-2026.png',
    fileDataUrl: 'data:image/png;base64,BBBB',
  },
];

test('normalizeSearchText strips accents and collapses whitespace', () => {
  assert.equal(normalizeSearchText('  Clínica   Antirrábica  '), 'clinica antirrabica');
});

test('searchActivePetHistory matches across accents, notes, clinics, and files in real time', () => {
  const byAccentFreeTitle = searchActivePetHistory(SAMPLE_ITEMS, 'dermatologica');
  assert.equal(byAccentFreeTitle.totalMatches, 1);
  assert.equal(byAccentFreeTitle.matches[0].item.id, 'rec_1');

  const byFileName = searchActivePetHistory(SAMPLE_ITEMS, 'carne-rabia');
  assert.equal(byFileName.totalMatches, 1);
  assert.equal(byFileName.matches[0].item.id, 'doc_1');
  assert.equal(byFileName.matches[0].matchedField, 'archivo');

  const multiToken = searchActivePetHistory(SAMPLE_ITEMS, 'petlab 2026-02');
  assert.equal(multiToken.totalMatches, 1);
  assert.equal(multiToken.matches[0].item.id, 'doc_2');
});

test('searchActivePetHistory prioritizes title prefix matches above secondary matches', () => {
  const result = searchActivePetHistory(SAMPLE_ITEMS, 'vacuna');
  assert.equal(result.matches[0].item.id, 'doc_1');
  assert.ok(result.matches[0].titleHighlights.length > 0);
});

test('findHighlightRanges preserves original accented character offsets', () => {
  const text = 'Clínica Antirrábica';
  const ranges = findHighlightRanges(text, ['clinica', 'rabica']);
  assert.deepEqual(ranges, [
    { start: 0, end: 7 },
    { start: 13, end: 19 },
  ]);
  assert.equal(text.slice(ranges[0].start, ranges[0].end), 'Clínica');
  assert.equal(text.slice(ranges[1].start, ranges[1].end), 'rábica');
});
