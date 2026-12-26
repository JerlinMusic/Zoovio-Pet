import test from 'node:test';
import assert from 'node:assert/strict';
import { buildZoovioAuthEmail } from './transactionalAuthEmail.ts';

test('verification email uses Zoovio PET identity and generated action link', () => {
  const message = buildZoovioAuthEmail('verification', 'tutor@example.com', 'https://auth.example/action?oobCode=abc');
  assert.match(message.subject, /Zoovio PET/);
  assert.match(message.html, /Confirma tu correo electrónico/);
  assert.match(message.html, /Verificar mi correo/);
  assert.match(message.html, /https:\/\/auth\.example\/action\?oobCode=abc/);
  assert.match(message.text, /tutor@example.com/);
});

test('password reset email explains the request and preserves the Firebase action link', () => {
  const message = buildZoovioAuthEmail('password-reset', 'tutor@example.com', 'https://auth.example/reset?oobCode=secret');
  assert.match(message.subject, /Recupera el acceso/);
  assert.match(message.html, /Crear nueva contraseña/);
  assert.match(message.text, /oobCode=secret/);
});

test('email content escapes user-controlled email and link text', () => {
  const message = buildZoovioAuthEmail('verification', 'x"><script>alert(1)</script>@example.com', 'https://example.com/?a=1&b=2');
  assert.doesNotMatch(message.html, /<script>alert/);
  assert.match(message.html, /&lt;script&gt;/);
  assert.match(message.html, /a=1&amp;b=2/);
});
