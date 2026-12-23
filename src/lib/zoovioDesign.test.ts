import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatClinicalDate, DEFAULT_DASHBOARD_QUICK_LINKS, MAX_DASHBOARD_QUICK_LINKS, normalizeDashboardPreferences, matchesSearch, calendarDates, moveCalendarDate, nextPatientAppointment } from './zoovioDesign';
test('dashboard preferences keep quick links visible and fixed, preserving the editable card order', () => {
  assert.deepEqual(normalizeDashboardPreferences({
    order: ['pets', 'pets', 'quick', 'unknown'], hidden: ['bad', 'quick', 'alerts'],
  }), { order: ['quick', 'pets', 'alerts'], hidden: ['alerts'], quickLinks: DEFAULT_DASHBOARD_QUICK_LINKS });
});

test('legacy favorites migrate without duplicating shortcuts and do not exceed nine', () => {
  const result = normalizeDashboardPreferences({
    hidden: ['quick'], favorites: ['nutrition', 'nutricion', 'nutricion', 'tratamientos', 'extraviada', 'pasaporte', 'resumen'],
  });
  assert.deepEqual(result.hidden, []);
  assert.equal(result.quickLinks.length, MAX_DASHBOARD_QUICK_LINKS);
  assert.ok((['expediente', 'prevencion', 'peso_bienestar', 'calendario', 'reservas_chat', 'mascotas'] as const).every(link => result.quickLinks.includes(link)));
  assert.deepEqual(result.quickLinks.slice(0, 3), ['nutricion', 'tratamientos', 'extraviada']);
});

test('new shortcut selections retain removals, exclude unknown routes and cap old or malformed values', () => {
  assert.deepEqual(normalizeDashboardPreferences({ quickLinks: [] }).quickLinks, []);
  assert.deepEqual(normalizeDashboardPreferences({ quickLinks: ['pasaporte', 'pasaporte', 3, 'resumen', 'unknown'] }).quickLinks, ['pasaporte']);
  const result = normalizeDashboardPreferences({ quickLinks: [...DEFAULT_DASHBOARD_QUICK_LINKS, 'calendario', 'nutricion', 'extraviada', 'pasaporte', 'documentos_seguros'] });
  assert.equal(result.quickLinks.length, MAX_DASHBOARD_QUICK_LINKS);
  assert.equal(result.quickLinks.includes('pasaporte'), false);
});

test('search ignores case and accents and matches multiple words',()=>{
  assert.equal(matchesSearch('VACUNACION luna','Luna','Vacunación'),true);
  assert.equal(matchesSearch('Luna Milo','Luna','Vacunas'),false);
});
test('calendar respects Monday start, leap month and date boundaries',()=>{
  assert.equal(calendarDates('2024-02-29','month').length,29);
  assert.deepEqual(calendarDates('2026-12-03','week').slice(0,2),['2026-11-30','2026-12-01']);
  assert.equal(moveCalendarDate('2026-12-31','month',1),'2027-01-01');
});

test('next appointment is patient-specific, local-day inclusive, chronological and excludes closed records', () => {
  const appt = (petId: string, requestedDate: string, requestedTime: string, status = 'confirmada') => ({petId, requestedDate, requestedTime, status});
  const expected = appt('luna','2026-12-03','17:00');
  const records = [appt('milo','2026-12-03','08:00'), appt('luna','2026-12-04','09:00'), appt('luna','2026-12-03','10:00','cancelada'), appt('luna','2026-12-03','11:00','completada'), appt('luna','2026-12-02','09:00'), expected];
  const original = [...records];
  assert.equal(nextPatientAppointment(records,'luna','2026-12-03'), expected);
  assert.equal(nextPatientAppointment(records,'unknown','2026-12-03'), undefined);
  assert.deepEqual(records, original);
});

test('Colombian clinical dates preserve civil days and invalid values', () => {
  assert.equal(formatClinicalDate('2026-12-10'), '10 dic. 2026');
  assert.equal(formatClinicalDate('2027-01-01'), '1 ene. 2027');
  assert.equal(formatClinicalDate('2024-02-29'), '29 feb. 2024');
  assert.equal(formatClinicalDate('2026-02-29'), '2026-02-29');
  assert.equal(formatClinicalDate(''), '');
  assert.equal(formatClinicalDate(undefined), '');
});
