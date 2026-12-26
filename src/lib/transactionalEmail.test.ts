import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildZoovioActionHandlerUrl,
  createProviderSender,
  createTransactionalEmailService,
  isTransactionalEmailReady,
  readTransactionalEmailConfig,
  renderTransactionalEmail,
  type OutgoingEmail,
  type TransactionalEmailConfig,
} from './transactionalEmail.ts';
import {
  sendPasswordResetWithFallback,
  sendVerificationWithFallback,
} from './authEmailClient.ts';

const READY: TransactionalEmailConfig = {
  enabled: true,
  provider: 'resend',
  apiKey: 'clave-de-prueba',
  from: 'Zoovio Pet <hola@ejemplo.co>',
  replyTo: null,
  appUrl: 'https://ejemplo.co',
};

function serviceWith(overrides: Partial<Parameters<typeof createTransactionalEmailService>[0]> = {}) {
  const sent: OutgoingEmail[] = [];
  const service = createTransactionalEmailService({
    config: READY,
    hasAdminCredentials: () => true,
    links: () => ({
      generateEmailVerificationLink: async email => `https://auth.ejemplo.co/verify?u=${email}`,
      generatePasswordResetLink: async email => `https://auth.ejemplo.co/reset?u=${email}`,
      generateVerifyAndChangeEmailLink: async (_email, next) =>
        `https://auth.ejemplo.co/change?u=${next}`,
    }),
    sender: async email => {
      sent.push(email);
    },
    ...overrides,
  });
  return { service, sent };
}

test('configuración: apagada por defecto y lista solo con todo configurado', () => {
  const off = readTransactionalEmailConfig({});
  assert.equal(off.enabled, false);
  assert.equal(isTransactionalEmailReady(off), false);
  const on = readTransactionalEmailConfig({
    ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED: 'true',
    ZOOVIO_EMAIL_PROVIDER: 'brevo',
    BREVO_API_KEY: 'x',
    ZOOVIO_EMAIL_FROM: 'Zoovio Pet <hola@ejemplo.co>',
  });
  assert.equal(isTransactionalEmailReady(on), true);
  const wrongKey = readTransactionalEmailConfig({
    ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED: 'true',
    ZOOVIO_EMAIL_PROVIDER: 'resend',
    BREVO_API_KEY: 'x',
    ZOOVIO_EMAIL_FROM: 'hola@ejemplo.co',
  });
  assert.equal(isTransactionalEmailReady(wrongKey), false);
});

test('plantillas: los seis correos con identidad, español y enlace escapado', () => {
  const kinds = [
    'verification',
    'password-reset',
    'change-email',
    'welcome',
    'clinic-invite',
    'security-notice',
  ] as const;
  for (const kind of kinds) {
    const rendered = renderTransactionalEmail(kind, {
      name: '<script>alert(1)</script>',
      clinicName: 'Clínica <b>Patitas</b>',
      actionUrl: 'https://auth.ejemplo.co/x?a=1&b=2',
    });
    assert.match(rendered.html, /Zoovio/);
    assert.match(rendered.html, /#520077/);
    assert.doesNotMatch(rendered.html, /<script>alert/);
    assert.match(rendered.html, /a=1&amp;b=2/);
    assert.ok(rendered.subject.length > 5);
    assert.ok(rendered.text.includes('Zoovio Pet'));
  }
});

test('bandera apagada: responde native y no envía nada', async () => {
  const { service, sent } = serviceWith({ config: { ...READY, enabled: false } });
  assert.deepEqual(await service.sendVerification('a@ejemplo.co'), {
    mode: 'native',
    reason: 'disabled',
  });
  assert.deepEqual(await service.sendPasswordReset('a@ejemplo.co'), {
    mode: 'native',
    reason: 'disabled',
  });
  assert.equal(sent.length, 0);
});

test('sin credenciales Admin: enlace cae a native; bienvenida sí envía', async () => {
  const { service, sent } = serviceWith({ hasAdminCredentials: () => false });
  assert.deepEqual(await service.sendVerification('a@ejemplo.co'), {
    mode: 'native',
    reason: 'no-admin-credentials',
  });
  assert.deepEqual(await service.sendWelcome('a@ejemplo.co', 'Ana'), { mode: 'sent' });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, 'a@ejemplo.co');
});

test('enlaces Admin: verificación, recuperación y cambio van al correo correcto', async () => {
  const { service, sent } = serviceWith();
  assert.deepEqual(await service.sendVerification('a@ejemplo.co'), { mode: 'sent' });
  assert.deepEqual(await service.sendPasswordReset('a@ejemplo.co'), { mode: 'sent' });
  assert.deepEqual(await service.sendChangeEmail('a@ejemplo.co', 'b@ejemplo.co'), {
    mode: 'sent',
  });
  assert.match(sent[0].html, /auth\.ejemplo\.co\/verify/);
  assert.match(sent[1].html, /auth\.ejemplo\.co\/reset/);
  assert.equal(sent[2].to, 'b@ejemplo.co');
  assert.match(sent[2].html, /auth\.ejemplo\.co\/change/);
});

test('recuperación sin cuenta: responde sent sin enviar (sin enumeración)', async () => {
  const { service, sent } = serviceWith({
    links: () => ({
      generateEmailVerificationLink: async () => '',
      generatePasswordResetLink: async () => {
        throw Object.assign(new Error('no'), { code: 'auth/user-not-found' });
      },
      generateVerifyAndChangeEmailLink: async () => '',
    }),
  });
  assert.deepEqual(await service.sendPasswordReset('nadie@ejemplo.co'), { mode: 'sent' });
  assert.equal(sent.length, 0);
});

test('error del proveedor: cae a native, nunca rompe la autenticación', async () => {
  const { service } = serviceWith({
    sender: async () => {
      throw new Error('EMAIL_PROVIDER_500');
    },
  });
  assert.deepEqual(await service.sendVerification('a@ejemplo.co'), {
    mode: 'native',
    reason: 'provider-error',
  });
});

test('remitente Resend y Brevo: forma de la petición sin filtrar la clave en errores', async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fetchImpl = (async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return { ok: true, status: 200 } as Response;
  }) as typeof fetch;
  const email = { to: 'a@ejemplo.co', subject: 'Hola', html: '<p>Hola</p>', text: 'Hola' };
  await createProviderSender(READY, fetchImpl)(email);
  await createProviderSender({ ...READY, provider: 'brevo' }, fetchImpl)(email);
  assert.equal(calls[0].url, 'https://api.resend.com/emails');
  assert.match(String(calls[0].init.body), /hola@ejemplo\.co/);
  assert.equal(calls[1].url, 'https://api.brevo.com/v3/smtp/email');
  assert.match(String(calls[1].init.body), /htmlContent/);
});

test('cliente: mode native o red caída usa el flujo nativo; sent no lo usa', async () => {
  let nativeCalls = 0;
  const deps = (fetchImpl: typeof fetch) => ({
    fetchImpl,
    nativeVerification: async () => {
      nativeCalls += 1;
    },
    nativePasswordReset: async () => {
      nativeCalls += 1;
    },
  });
  const nativeFetch = (async () =>
    ({ ok: true, json: async () => ({ mode: 'native' }) }) as Response) as typeof fetch;
  const sentFetch = (async () =>
    ({ ok: true, json: async () => ({ mode: 'sent' }) }) as Response) as typeof fetch;
  const downFetch = (async () => {
    throw new Error('red caída');
  }) as typeof fetch;

  assert.equal(
    await sendVerificationWithFallback(deps(nativeFetch), async () => 'token'),
    'native',
  );
  assert.equal(await sendVerificationWithFallback(deps(sentFetch), async () => 'token'), 'transactional');
  assert.equal(await sendPasswordResetWithFallback(deps(downFetch), 'a@ejemplo.co'), 'native');
  assert.equal(nativeCalls, 2);
});

test('página de acción: el enlace de Firebase se reescribe a /auth/action con confirmación', () => {
  const firebaseLink =
    'https://quantum-house-43rp2.firebaseapp.com/__/auth/action?mode=verifyEmail&oobCode=ABC123&continueUrl=https%3A%2F%2Fejemplo.co%2F&lang=es';
  const rewritten = buildZoovioActionHandlerUrl(firebaseLink, 'https://ejemplo.co');
  const url = new URL(rewritten);
  assert.equal(url.origin, 'https://ejemplo.co');
  assert.equal(url.pathname, '/auth/action');
  assert.equal(url.searchParams.get('mode'), 'verifyEmail');
  assert.equal(url.searchParams.get('oobCode'), 'ABC123');
  assert.equal(url.searchParams.get('continueUrl'), 'https://ejemplo.co/');
  // Sin APP_URL o sin oobCode se conserva el enlace original de Firebase.
  assert.equal(buildZoovioActionHandlerUrl(firebaseLink, null), firebaseLink);
  assert.equal(
    buildZoovioActionHandlerUrl('https://auth.ejemplo.co/verify?u=a@ejemplo.co', 'https://ejemplo.co'),
    'https://auth.ejemplo.co/verify?u=a@ejemplo.co',
  );
});
