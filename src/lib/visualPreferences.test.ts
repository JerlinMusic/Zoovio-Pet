import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_VISUAL_PREFERENCES,
  formatContextualGreeting,
  normalizeVisualPreferences,
} from './visualPreferences.ts';

test('normalizeVisualPreferences sanitizes unknown values safely', () => {
  assert.deepEqual(normalizeVisualPreferences(null), DEFAULT_VISUAL_PREFERENCES);
  assert.deepEqual(normalizeVisualPreferences({ density: 'dense', focusMode: 'yes' }), DEFAULT_VISUAL_PREFERENCES);
  assert.deepEqual(normalizeVisualPreferences({ density: 'compact', focusMode: true }), {
    density: 'compact',
    focusMode: true,
  });
});

test('formatContextualGreeting adapts to time of day and active role', () => {
  assert.equal(formatContextualGreeting('Jerlin Murillo', 9, 'owner'), 'Buenos días, Jerlin · Cuidado de tus mascotas');
  assert.equal(formatContextualGreeting('Dra. Ana', 15, 'vet'), 'Buenas tardes, Dra. · Jornada clínica');
  assert.equal(formatContextualGreeting('NutriPatas Demo', 21, 'store'), 'Buenas noches, NutriPatas · Gestión comercial');
  assert.equal(formatContextualGreeting('correo@ejemplo.com', 10, 'owner'), 'Buenos días · Cuidado de tus mascotas');
});
