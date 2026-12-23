import assert from 'node:assert/strict';
import test from 'node:test';
import { clinicAgendaDate, clinicAgendaWeek } from './clinicAgendaDate';

test('agenda date uses clinic time rather than UTC or device time', () => {
  const now = new Date('2026-12-09T03:59:00Z');
  assert.equal(clinicAgendaDate('America/Bogota', now), '2026-12-08');
  assert.equal(clinicAgendaDate('America/Bogota (UTC-5)', now), '2026-12-08');
  assert.equal(clinicAgendaDate('invalid', now), '2026-12-08');
  assert.equal(clinicAgendaDate('Asia/Tokyo', now), '2026-12-09');
});

test('agenda week contains exactly Monday through Sunday', () => {
  const expected = { start: '2026-12-07', end: '2026-12-13' };
  assert.deepEqual(clinicAgendaWeek('2026-12-08'), expected);
  assert.deepEqual(clinicAgendaWeek('2026-12-13'), expected);
  assert.deepEqual(clinicAgendaWeek('2027-01-01'), { start: '2026-12-28', end: '2027-01-03' });
  assert.equal(clinicAgendaWeek('2026-02-30'), null);
  assert.equal(clinicAgendaWeek(''), null);
});
