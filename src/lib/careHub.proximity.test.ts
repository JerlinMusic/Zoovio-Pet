import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateDistanceKm, getClinicDirectionsUrl, getValidCoordinates } from './careHub';

test('registered clinic coordinates and fresh device coordinates can be used without geocoding', () => {
  const point = getValidCoordinates({ lat: 4.65, lng: -74.08 });
  const near = getValidCoordinates({ lat: 4.651, lng: -74.081 });
  const far = getValidCoordinates({ lat: 4.71, lng: -74 });
  assert.ok(point && near && far);
  assert.ok(calculateDistanceKm(point.lat, point.lng, near.lat, near.lng)
    < calculateDistanceKm(point.lat, point.lng, far.lat, far.lng));
});

test('missing, incomplete or out-of-range clinic coordinates never produce a fabricated distance', () => {
  for (const value of [{}, {lat: 4}, {lng: -74}, {lat: NaN, lng: -74}, {lat: 91, lng: -74}, {lat: 4, lng: -181}]) {
    assert.equal(getValidCoordinates(value), null);
  }
  assert.deepEqual(getValidCoordinates({lat: 0, lng: 0}), {lat: 0, lng: 0});
});


test('clinic routes open Google Maps with a public destination and no supplied user origin', () => {
  const clinic = {id:'clinic-1', ownerId:'vet-1', address:'Calle 72 # 14-38, Chapinero', city:'Bogotá'};
  const result = getClinicDirectionsUrl(clinic);
  assert.ok(result);
  const url = new URL(result);
  assert.equal(url.origin, 'https://www.google.com');
  assert.equal(url.pathname, '/maps/dir/');
  assert.equal(url.searchParams.get('api'), '1');
  assert.equal(url.searchParams.get('destination'), 'Calle 72 # 14-38, Chapinero, Bogotá, Colombia');
  assert.equal(url.searchParams.has('origin'), false);
  assert.equal(url.searchParams.get('dir_action'), 'navigate');
  assert.notEqual(getClinicDirectionsUrl({...clinic, id:'clinic-2', address:'Calle 4, Bogotá'}), result);
  assert.equal(new URL(getClinicDirectionsUrl({...clinic, address:'Calle 4, Bogotá'})!).searchParams.get('destination'), 'Calle 4, Bogotá, Colombia');
});

test('missing addresses and fictional clinics do not open directions', () => {
  const clinic = {id:'clinic-1', ownerId:'vet-1', address:'Calle 12', city:'Bogotá'};
  assert.equal(getClinicDirectionsUrl({...clinic, address:'  '}), null);
  assert.equal(getClinicDirectionsUrl({...clinic, id:'demo_clinic_alba'}), null);
  assert.equal(getClinicDirectionsUrl({...clinic, ownerId:'guest_vet_bosque'}), null);
});


test('a consented origin opens directions with both points and no forced transport mode', () => {
  const clinic = {id:'clinic-1', ownerId:'vet-1', address:'Calle 72 # 14-38', city:'Bogotá'};
  const url = new URL(getClinicDirectionsUrl(clinic,{lat:4.651234,lng:-74.081239})!);
  assert.equal(url.searchParams.get('origin'), '4.65123,-74.08124');
  assert.equal(url.searchParams.get('destination'), 'Calle 72 # 14-38, Bogotá, Colombia');
  assert.equal(url.searchParams.has('travelmode'), false);
  assert.equal(url.searchParams.has('dir_action'), false);
  const invalid = new URL(getClinicDirectionsUrl(clinic,{lat:95,lng:-74})!);
  assert.equal(invalid.searchParams.has('origin'), false);
  assert.equal(invalid.searchParams.get('dir_action'), 'navigate');
});
