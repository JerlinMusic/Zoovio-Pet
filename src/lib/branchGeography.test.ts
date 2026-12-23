import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCountryTimeZoneOptions } from './countryTimeZones';
import { getBranchCities, getBranchCountries, getBranchLocationDefaults, getBranchTimeZones, isValidBranchLocation } from './branchGeography';

const zones = getCountryTimeZoneOptions(new Date('2026-12-05T12:00:00Z'));
test('Colombia and Bogotá are selected by default and Colombian cities are available', () => {
  assert.deepEqual(getBranchLocationDefaults('CO', zones), { countryCode:'CO', city:'Bogotá', timezone:'America/Bogota' });
  assert.ok(getBranchCities('CO').includes('Medellín'));
  assert.ok(getBranchCities('CO').includes('Quibdó'));
  assert.ok(!getBranchCities('CO').includes('A Coruña'));
  assert.equal(getBranchTimeZones('CO', zones)[0].label, '(UTC-05:00) Bogotá, Lima, Quito, Rio Branco');
});
test('changing country selects its capital and correct timezone and replaces cities', () => {
  for (const [country, city, timezone] of [
    ['ES','Madrid','Europe/Madrid'], ['MX','Ciudad de México','America/Mexico_City'],
    ['US','Washington D. C.','America/New_York'], ['BR','Brasília','America/Sao_Paulo'],
    ['AU','Canberra','Australia/Sydney'], ['CA','Ottawa','America/Toronto'],
    ['AR','Buenos Aires','America/Argentina/Buenos_Aires'], ['PE','Lima','America/Lima'],
  ]) {
    assert.deepEqual(getBranchLocationDefaults(country, zones), {countryCode:country, city, timezone});
    assert.equal(getBranchCities(country)[0], city);
    assert.ok(getBranchTimeZones(country,zones).some(z => z.value === timezone));
  }
});
test('all listed countries have a capital, at least one supported timezone, and unique cities', () => {
  const countries = getBranchCountries();
  assert.ok(countries.length > 230);
  for (const {code} of countries) {
    const cities = getBranchCities(code);
    const defaults = getBranchLocationDefaults(code,zones);
    assert.equal(defaults.city, cities[0], code);
    assert.equal(new Set(cities).size, cities.length, code);
    assert.ok(isValidBranchLocation(code, defaults.city, defaults.timezone, zones), code);
  }
});
test('custom municipalities are preserved without accepting incompatible zone or country', () => {
  assert.ok(isValidBranchLocation('CO','Mi municipio','America/Bogota',zones));
  assert.equal(isValidBranchLocation('CO','', 'America/Bogota',zones),false);
  assert.equal(isValidBranchLocation('CO','Bogotá', 'Europe/Madrid',zones),false);
  assert.equal(isValidBranchLocation('XX','Bogotá', 'America/Bogota',zones),false);
});
