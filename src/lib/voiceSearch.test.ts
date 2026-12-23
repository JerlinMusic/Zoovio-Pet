import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mapSpeechRecognitionError,
  parseVoiceHistoryCommand,
} from './voiceSearch';

test('parseVoiceHistoryCommand extracts category filter from natural Spanish voice command', () => {
  const res = parseVoiceHistoryCommand('filtrar por vacunas');
  assert.equal(res.action, 'filter');
  assert.equal(res.typeFilter, 'Vacuna');
  assert.equal(res.filterQuery, '');
  assert.equal(res.displayQuery, 'Vacuna');
  assert.equal(res.facilityFilter, 'all');
});

test('parseVoiceHistoryCommand keeps specific keywords alongside category', () => {
  const res = parseVoiceHistoryCommand('buscar vacuna antirrábica en Bosque Verde');
  assert.equal(res.action, 'filter');
  assert.equal(res.typeFilter, 'Vacuna');
  assert.equal(res.filterQuery, 'antirrabica en bosque verde');
  assert.equal(res.displayQuery, 'Vacuna antirrabica en bosque verde');
});

test('parseVoiceHistoryCommand detects facility filters cleanly', () => {
  const res = parseVoiceHistoryCommand('mostrar exámenes en clínicas');
  assert.equal(res.action, 'filter');
  assert.equal(res.typeFilter, 'Examen');
  assert.equal(res.facilityFilter, 'clinica');
  assert.equal(res.filterQuery, '');
});

test('parseVoiceHistoryCommand handles clear/reset commands', () => {
  const res = parseVoiceHistoryCommand('Limpiar filtros');
  assert.equal(res.action, 'clear');
  assert.equal(res.displayQuery, '');
  assert.equal(res.filterQuery, '');
  assert.equal(res.typeFilter, '');
  assert.equal(res.facilityFilter, 'all');
});

test('parseVoiceHistoryCommand routes timeline commands cleanly', () => {
  const res = parseVoiceHistoryCommand('abrir línea de tiempo consultas de control');
  assert.equal(res.action, 'timeline');
  assert.equal(res.typeFilter, 'Consulta');
  assert.equal(res.filterQuery, 'control');
});

test('mapSpeechRecognitionError returns actionable Spanish messages', () => {
  assert.match(mapSpeechRecognitionError('not-allowed'), /micrófono/i);
  assert.match(mapSpeechRecognitionError('no-speech'), /voz/i);
  assert.equal(mapSpeechRecognitionError('aborted'), '');
});
