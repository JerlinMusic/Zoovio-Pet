import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DEFAULT_CLINIC_TIME_ZONE, formatClinicTimeZone, getCountryTimeZoneOptions } from './countryTimeZones';

test('Colombia has its requested display label without inventing a stored timezone', () => {
  const options = getCountryTimeZoneOptions(new Date('2026-12-04T15:00:00Z'));
  assert.equal(DEFAULT_CLINIC_TIME_ZONE, 'America/Bogota');
  assert.equal(options.find(x => x.countryCode === 'CO')?.value, DEFAULT_CLINIC_TIME_ZONE);
  assert.equal(formatClinicTimeZone(DEFAULT_CLINIC_TIME_ZONE, options), '(UTC-05:00) Bogotá, Lima, Quito, Rio Branco');
  assert.ok(!options.some(x => x.value === 'America/Colombia'));
  assert.equal(new Intl.DateTimeFormat('en', {timeZone: DEFAULT_CLINIC_TIME_ZONE, hour: 'numeric', hourCycle: 'h23'}).format(new Date('2026-12-04T15:00:00Z')), '10');
});

test('country list covers international regions and uses valid, unique timezone values', () => {
  const options = getCountryTimeZoneOptions(new Date('2026-12-04T15:00:00Z'));
  assert.ok(options.length > 300);
  assert.ok(new Set(options.map(x => x.countryCode)).size > 230);
  assert.equal(new Set(options.map(x => x.value)).size, options.length);
  for (const option of options) {
    assert.doesNotThrow(() => new Intl.DateTimeFormat('es-CO', { timeZone: option.value }));
  }
  assert.equal(formatClinicTimeZone('America/Lima', options), '(UTC-05:00) Lima');
  assert.equal(formatClinicTimeZone('Europe/Madrid', options), '(UTC+01:00) Madrid');
  assert.equal(formatClinicTimeZone('Atlantic/Canary', options), '(UTC+00:00) Islas Canarias');
  assert.equal(formatClinicTimeZone('Pacific/Galapagos', options), '(UTC-06:00) Galápagos');
  assert.equal(formatClinicTimeZone('UTC', options), '(UTC+00:00) Tiempo universal coordinado');
  assert.equal(formatClinicTimeZone('Legacy/Unknown', options), 'Legacy/Unknown');
});

test('offsets incorporate daylight saving and fractional time zones', () => {
  const summer = getCountryTimeZoneOptions(new Date('2026-07-01T12:00:00Z'));
  assert.match(formatClinicTimeZone('America/New_York', summer), /^\(UTC-04:00\)/);
  assert.match(formatClinicTimeZone('Asia/Kathmandu', summer), /^\(UTC\+05:45\)/);
  assert.equal(formatClinicTimeZone('America/Colombia', summer), '(UTC-05:00) Bogotá, Lima, Quito, Rio Branco');
});
