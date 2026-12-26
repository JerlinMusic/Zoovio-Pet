/**
 * Correo transaccional propio de Zoovio Pet (backend).
 *
 * Contexto: Firebase Support (caso 10461253, 2026-12-08) confirmó que las
 * plantillas nativas de Firebase Auth no se desbloquean en general y
 * recomendó correo personalizado con Firebase Admin SDK + proveedor externo.
 * Firebase Auth sigue siendo la autoridad de identidad y de enlaces seguros;
 * aquí solo se genera el enlace con Admin SDK y se envía con el proveedor.
 *
 * Seguridad de activación: todo está apagado por defecto
 * (ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED distinto de "true"). Con la bandera
 * apagada, sin proveedor configurado o sin credenciales Admin, el servicio
 * responde mode:"native" y el cliente usa el flujo nativo de Firebase,
 * de modo que la autenticación nunca se interrumpe ni se pierden usuarios.
 * Nunca se registran enlaces de acción, claves ni correos completos en logs.
 */

export type TransactionalEmailKind =
  | 'verification'
  | 'password-reset'
  | 'change-email'
  | 'welcome'
  | 'clinic-invite'
  | 'security-notice';

export interface TransactionalEmailConfig {
  enabled: boolean;
  provider: 'resend' | 'brevo' | null;
  apiKey: string | null;
  from: string | null;
  replyTo: string | null;
  appUrl: string | null;
}

export function readTransactionalEmailConfig(
  env: Record<string, string | undefined> = process.env,
): TransactionalEmailConfig {
  const providerRaw = (env.ZOOVIO_EMAIL_PROVIDER || '').trim().toLowerCase();
  const provider = providerRaw === 'resend' || providerRaw === 'brevo' ? providerRaw : null;
  const apiKey =
    provider === 'resend'
      ? env.RESEND_API_KEY?.trim() || null
      : provider === 'brevo'
        ? env.BREVO_API_KEY?.trim() || null
        : null;
  return {
    enabled: (env.ZOOVIO_TRANSACTIONAL_EMAIL_ENABLED || '').trim().toLowerCase() === 'true',
    provider,
    apiKey,
    from: env.ZOOVIO_EMAIL_FROM?.trim() || null,
    replyTo: env.ZOOVIO_EMAIL_REPLY_TO?.trim() || null,
    appUrl: env.APP_URL?.trim() || null,
  };
}

/** Listo para enviar solo con bandera encendida, proveedor, clave y remitente. */
export function isTransactionalEmailReady(config: TransactionalEmailConfig): boolean {
  return Boolean(config.enabled && config.provider && config.apiKey && config.from);
}

export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

const BRAND = {
  purple: '#520077',
  teal: '#00cbb5',
  action: '#006e65',
  ink: '#172c31',
  muted: '#52676c',
  hero: '#e7f5f1',
  border: '#dfe6e7',
};

export function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

interface TemplateCopy {
  subject: string;
  heading: string;
  paragraphs: string[];
  ctaLabel: string | null;
  footerNote: string;
}

function copyFor(
  kind: TransactionalEmailKind,
  params: { name?: string; clinicName?: string; detail?: string },
): TemplateCopy {
  const name = params.name?.trim();
  const greeting = name ? `Hola, ${name}:` : 'Hola:';
  switch (kind) {
    case 'verification':
      return {
        subject: 'Verifica tu correo en Zoovio Pet',
        heading: 'Verifica tu correo',
        paragraphs: [
          greeting,
          'Confirma que este correo es tuyo para habilitar tu cuenta en Zoovio Pet, tu plataforma privada de salud animal y coordinación veterinaria.',
          'El enlace es personal y vence pronto. Si no creaste esta cuenta, ignora este mensaje.',
        ],
        ctaLabel: 'Verificar mi correo',
        footerNote: 'Nunca te pediremos tu contraseña por correo.',
      };
    case 'password-reset':
      return {
        subject: 'Restablece tu contraseña de Zoovio Pet',
        heading: 'Restablece tu contraseña',
        paragraphs: [
          greeting,
          'Recibimos una solicitud para restablecer la contraseña de tu cuenta de Zoovio Pet.',
          'El enlace es personal y vence pronto. Si no fuiste tú, ignora este mensaje: tu contraseña actual sigue vigente.',
        ],
        ctaLabel: 'Crear una contraseña nueva',
        footerNote: 'Nunca te pediremos tu contraseña por correo.',
      };
    case 'change-email':
      return {
        subject: 'Confirma el cambio de correo en Zoovio Pet',
        heading: 'Confirma tu nuevo correo',
        paragraphs: [
          greeting,
          'Recibimos una solicitud para cambiar el correo de acceso de tu cuenta de Zoovio Pet a esta dirección.',
          'Confirma el cambio con el botón. Si no fuiste tú, ignora este mensaje y revisa la seguridad de tu cuenta.',
        ],
        ctaLabel: 'Confirmar el cambio de correo',
        footerNote: 'Nunca te pediremos tu contraseña por correo.',
      };
    case 'welcome':
      return {
        subject: 'Bienvenido a Zoovio Pet',
        heading: 'Bienvenido a Zoovio Pet',
        paragraphs: [
          greeting,
          'Tu cuenta quedó lista. Desde Zoovio Pet organizas la salud de tu mascota, coordinas con tu clínica veterinaria y llevas su historial en un solo lugar.',
          'Empieza registrando a tu mascota o revisando tu próxima cita.',
        ],
        ctaLabel: 'Entrar a Zoovio Pet',
        footerNote: 'Tu plataforma privada de salud animal y coordinación veterinaria.',
      };
    case 'clinic-invite':
      return {
        subject: params.clinicName
          ? `${params.clinicName} te invita a Zoovio Pet`
          : 'Te invitan a Zoovio Pet',
        heading: 'Invitación de tu clínica veterinaria',
        paragraphs: [
          greeting,
          params.clinicName
            ? `${params.clinicName} te invita a coordinar la atención de tu mascota en Zoovio Pet: citas, historial de salud y comunicación directa con la clínica.`
            : 'Tu clínica veterinaria te invita a coordinar la atención de tu mascota en Zoovio Pet: citas, historial de salud y comunicación directa con la clínica.',
          'Crea tu cuenta con este correo para aceptar la invitación.',
        ],
        ctaLabel: 'Aceptar la invitación',
        footerNote: 'Si no reconoces esta invitación, ignora este mensaje.',
      };
    case 'security-notice':
      return {
        subject: 'Aviso de seguridad de tu cuenta de Zoovio Pet',
        heading: 'Aviso de seguridad',
        paragraphs: [
          greeting,
          params.detail?.trim() ||
            'Detectamos un cambio importante en la seguridad de tu cuenta de Zoovio Pet.',
          'Si reconoces esta actividad, no tienes que hacer nada. Si no fuiste tú, entra a Zoovio Pet, cambia tu contraseña y escríbenos.',
        ],
        ctaLabel: 'Revisar mi cuenta',
        footerNote: 'Nunca te pediremos tu contraseña por correo.',
      };
  }
}

export function renderTransactionalEmail(
  kind: TransactionalEmailKind,
  params: { name?: string; clinicName?: string; detail?: string; actionUrl?: string | null },
): RenderedEmail {
  const copy = copyFor(kind, params);
  const actionUrl = params.actionUrl?.trim() || null;
  const paragraphsHtml = copy.paragraphs
    .map(p => `<p style="margin:0 0 14px;font-size:15px;line-height:1.65;color:${BRAND.ink};">${escapeHtml(p)}</p>`)
    .join('');
  const ctaHtml =
    copy.ctaLabel && actionUrl
      ? `<p style="margin:22px 0 8px;"><a href="${escapeHtml(actionUrl)}" style="display:inline-block;background:${BRAND.action};color:#ffffff;text-decoration:none;font-weight:600;font-size:15px;padding:13px 26px;border-radius:999px;">${escapeHtml(copy.ctaLabel)}</a></p>
         <p style="margin:0 0 14px;font-size:13px;line-height:1.6;color:${BRAND.muted};">Si el botón no funciona, copia este enlace en tu navegador:<br><span style="word-break:break-all;">${escapeHtml(actionUrl)}</span></p>`
      : '';
  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:${BRAND.hero};font-family:'Plus Jakarta Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',system-ui,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.hero};padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#ffffff;border:1px solid ${BRAND.border};border-radius:22px;overflow:hidden;">
        <tr><td style="padding:26px 32px 6px;">
          <span style="font-size:24px;font-weight:800;color:${BRAND.purple};">Zoovio</span><span style="font-size:24px;font-weight:800;color:${BRAND.teal};"> Pet</span>
        </td></tr>
        <tr><td style="padding:10px 32px 26px;">
          <h1 style="margin:0 0 16px;font-size:21px;line-height:1.35;color:${BRAND.ink};">${escapeHtml(copy.heading)}</h1>
          ${paragraphsHtml}
          ${ctaHtml}
          <p style="margin:18px 0 0;padding-top:16px;border-top:1px solid ${BRAND.border};font-size:13px;line-height:1.6;color:${BRAND.muted};">${escapeHtml(copy.footerNote)}</p>
        </td></tr>
      </table>
      <p style="margin:16px 0 0;font-size:12px;color:${BRAND.muted};">Zoovio Pet · Tu plataforma privada de salud animal y coordinación veterinaria</p>
    </td></tr>
  </table>
</body></html>`;
  const textLines = [copy.heading, '', ...copy.paragraphs];
  if (copy.ctaLabel && actionUrl) textLines.push('', `${copy.ctaLabel}: ${actionUrl}`);
  textLines.push('', copy.footerNote, 'Zoovio Pet · Tu plataforma privada de salud animal y coordinación veterinaria');
  return { subject: copy.subject, html, text: textLines.join('\n') };
}

export interface OutgoingEmail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

export type EmailSender = (email: OutgoingEmail) => Promise<void>;

function parseFrom(from: string): { name: string; email: string } {
  const match = /^\s*(.*?)\s*<\s*([^<>\s]+@[^<>\s]+)\s*>\s*$/.exec(from);
  if (match) return { name: match[1] || 'Zoovio Pet', email: match[2] };
  return { name: 'Zoovio Pet', email: from.trim() };
}

/** Remitente intercambiable: Resend o Brevo por su API HTTP, sin SDK nuevo. */
export function createProviderSender(
  config: TransactionalEmailConfig,
  fetchImpl: typeof fetch = fetch,
): EmailSender {
  return async email => {
    if (!isTransactionalEmailReady(config)) throw new Error('EMAIL_NOT_CONFIGURED');
    const from = parseFrom(config.from as string);
    const timeout = AbortSignal.timeout(10_000);
    let response: Response;
    if (config.provider === 'resend') {
      response = await fetchImpl('https://api.resend.com/emails', {
        method: 'POST',
        redirect: 'error',
        signal: timeout,
        headers: {
          Authorization: `Bearer ${config.apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: `${from.name} <${from.email}>`,
          to: [email.to],
          subject: email.subject,
          html: email.html,
          text: email.text,
          ...(config.replyTo ? { reply_to: config.replyTo } : {}),
        }),
      });
    } else {
      response = await fetchImpl('https://api.brevo.com/v3/smtp/email', {
        method: 'POST',
        redirect: 'error',
        signal: timeout,
        headers: {
          'api-key': config.apiKey as string,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          sender: from,
          to: [{ email: email.to }],
          subject: email.subject,
          htmlContent: email.html,
          textContent: email.text,
          ...(config.replyTo ? { replyTo: { email: config.replyTo } } : {}),
        }),
      });
    }
    if (!response.ok) {
      // Solo el estado: el cuerpo puede traer datos del destinatario.
      throw new Error(`EMAIL_PROVIDER_${response.status}`);
    }
  };
}


/**
 * Reescribe el enlace de acción de Firebase hacia la página propia
 * /auth/action (rescatada del PR #27). La página exige confirmación
 * explícita, de modo que los escáneres automáticos de enlaces no consumen
 * el código al visitar la URL. Sin APP_URL válida o sin oobCode se devuelve
 * el enlace original de Firebase.
 */
export function buildZoovioActionHandlerUrl(firebaseLink: string, appUrl: string | null): string {
  if (!appUrl) return firebaseLink;
  try {
    const source = new URL(firebaseLink);
    const oobCode = source.searchParams.get('oobCode');
    const mode = source.searchParams.get('mode');
    if (!oobCode || !mode) return firebaseLink;
    const target = new URL('/auth/action', appUrl);
    target.searchParams.set('mode', mode);
    target.searchParams.set('oobCode', oobCode);
    const continueUrl = source.searchParams.get('continueUrl');
    if (continueUrl) target.searchParams.set('continueUrl', continueUrl);
    const lang = source.searchParams.get('lang');
    if (lang) target.searchParams.set('lang', lang);
    return target.toString();
  } catch {
    return firebaseLink;
  }
}

export interface AuthLinkGenerator {
  generateEmailVerificationLink(email: string, settings?: { url: string }): Promise<string>;
  generatePasswordResetLink(email: string, settings?: { url: string }): Promise<string>;
  generateVerifyAndChangeEmailLink(
    email: string,
    newEmail: string,
    settings?: { url: string },
  ): Promise<string>;
}

export type SendOutcome =
  | { mode: 'sent' }
  | { mode: 'native'; reason: 'disabled' | 'not-configured' | 'no-admin-credentials' | 'provider-error' };

export interface TransactionalEmailServiceDeps {
  config: TransactionalEmailConfig;
  hasAdminCredentials: () => boolean;
  links: () => AuthLinkGenerator;
  sender?: EmailSender;
  log?: (event: string, fields: Record<string, string>) => void;
}

export function createTransactionalEmailService(deps: TransactionalEmailServiceDeps) {
  const sender = deps.sender ?? createProviderSender(deps.config);
  const log = deps.log ?? (() => {});

  function readiness(kind: TransactionalEmailKind, needsLink: boolean): SendOutcome | null {
    if (!deps.config.enabled) return { mode: 'native', reason: 'disabled' };
    if (!isTransactionalEmailReady(deps.config)) return { mode: 'native', reason: 'not-configured' };
    if (needsLink && !deps.hasAdminCredentials()) {
      log('transactional_email_native_fallback', { kind, reason: 'no-admin-credentials' });
      return { mode: 'native', reason: 'no-admin-credentials' };
    }
    return null;
  }

  async function deliver(
    kind: TransactionalEmailKind,
    to: string,
    params: { name?: string; clinicName?: string; detail?: string; actionUrl?: string | null },
  ): Promise<SendOutcome> {
    try {
      const rendered = renderTransactionalEmail(kind, params);
      await sender({ to, ...rendered });
      log('transactional_email_sent', { kind, provider: deps.config.provider ?? '' });
      return { mode: 'sent' };
    } catch (error) {
      const code = error instanceof Error ? error.message : 'EMAIL_UNKNOWN';
      log('transactional_email_native_fallback', { kind, reason: code.slice(0, 60) });
      return { mode: 'native', reason: 'provider-error' };
    }
  }

  const settings = deps.config.appUrl ? { url: deps.config.appUrl } : undefined;

  return {
    async sendVerification(email: string, name?: string): Promise<SendOutcome> {
      const blocked = readiness('verification', true);
      if (blocked) return blocked;
      let link: string;
      try {
        link = await deps.links().generateEmailVerificationLink(email, settings);
      } catch {
        return { mode: 'native', reason: 'provider-error' };
      }
      return deliver('verification', email, { name, actionUrl: buildZoovioActionHandlerUrl(link, deps.config.appUrl) });
    },

    async sendPasswordReset(email: string, name?: string): Promise<SendOutcome> {
      const blocked = readiness('password-reset', true);
      if (blocked) return blocked;
      let link: string;
      try {
        link = await deps.links().generatePasswordResetLink(email, settings);
      } catch (error) {
        const code = (error as { code?: string } | null)?.code;
        // Sin enumeración de cuentas: si no existe, se responde como enviado.
        if (code === 'auth/user-not-found') return { mode: 'sent' };
        return { mode: 'native', reason: 'provider-error' };
      }
      return deliver('password-reset', email, { name, actionUrl: buildZoovioActionHandlerUrl(link, deps.config.appUrl) });
    },

    async sendChangeEmail(email: string, newEmail: string, name?: string): Promise<SendOutcome> {
      const blocked = readiness('change-email', true);
      if (blocked) return blocked;
      let link: string;
      try {
        link = await deps.links().generateVerifyAndChangeEmailLink(email, newEmail, settings);
      } catch {
        return { mode: 'native', reason: 'provider-error' };
      }
      return deliver('change-email', newEmail, { name, actionUrl: buildZoovioActionHandlerUrl(link, deps.config.appUrl) });
    },

    async sendWelcome(email: string, name?: string): Promise<SendOutcome> {
      const blocked = readiness('welcome', false);
      if (blocked) return blocked;
      return deliver('welcome', email, { name, actionUrl: deps.config.appUrl });
    },

    async sendClinicInvite(
      email: string,
      params: { name?: string; clinicName?: string } = {},
    ): Promise<SendOutcome> {
      const blocked = readiness('clinic-invite', false);
      if (blocked) return blocked;
      return deliver('clinic-invite', email, { ...params, actionUrl: deps.config.appUrl });
    },

    async sendSecurityNotice(
      email: string,
      params: { name?: string; detail?: string } = {},
    ): Promise<SendOutcome> {
      const blocked = readiness('security-notice', false);
      if (blocked) return blocked;
      return deliver('security-notice', email, { ...params, actionUrl: deps.config.appUrl });
    },
  };
}

export type TransactionalEmailService = ReturnType<typeof createTransactionalEmailService>;
