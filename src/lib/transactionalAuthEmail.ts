export type ZoovioAuthEmailKind = 'verification' | 'password-reset';
export interface ZoovioAuthEmailMessage { subject: string; html: string; text: string; }

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character] || character);
}

export function buildZoovioAuthEmail(kind: ZoovioAuthEmailKind, email: string, actionLink: string): ZoovioAuthEmailMessage {
  const safeEmail = escapeHtml(email);
  const safeLink = escapeHtml(actionLink);
  const verification = kind === 'verification';
  const title = verification ? 'Confirma tu correo electrónico' : 'Restablece tu contraseña';
  const intro = verification
    ? 'Confirma que esta dirección de correo te pertenece para habilitar las funciones protegidas de Zoovio PET.'
    : 'Recibimos una solicitud para crear una nueva contraseña de tu cuenta Zoovio PET.';
  const action = verification ? 'Verificar mi correo' : 'Crear nueva contraseña';
  const subject = verification ? 'Confirma tu correo | Zoovio PET' : 'Recupera el acceso a Zoovio PET';
  const expiry = verification
    ? 'Si no creaste esta cuenta, puedes ignorar este mensaje.'
    : 'Si no solicitaste este cambio, ignora este mensaje. Tu contraseña actual seguirá siendo válida.';
  const html = '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;background:#f4f6f8;font-family:Arial,Helvetica,sans-serif;color:#182230"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f6f8;padding:32px 12px"><tr><td align="center"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:16px;overflow:hidden"><tr><td style="padding:28px 32px;background:#142b4a;color:#fff"><div style="font-size:24px;font-weight:700;letter-spacing:.2px">Zoovio <span style="color:#8fd1c3">PET</span></div><div style="font-size:12px;margin-top:6px;color:#d7e1ed">Tu plataforma privada de salud animal y coordinación veterinaria</div></td></tr><tr><td style="padding:36px 32px"><p style="font-size:13px;color:#64748b;margin:0 0 10px">SEGURIDAD DE TU CUENTA</p><h1 style="font-size:24px;line-height:1.3;margin:0 0 16px;color:#172b45">' + title + '</h1><p style="font-size:15px;line-height:1.65;color:#475569;margin:0 0 12px">' + intro + '</p><p style="font-size:14px;color:#475569;margin:0 0 24px">Cuenta: <strong>' + safeEmail + '</strong></p><p style="margin:0 0 26px"><a href="' + safeLink + '" style="display:inline-block;padding:14px 22px;background:#176b62;color:#fff;text-decoration:none;border-radius:9px;font-weight:700;font-size:14px">' + action + '</a></p><p style="font-size:13px;line-height:1.6;color:#64748b;margin:0 0 12px">' + expiry + '</p><p style="font-size:12px;line-height:1.6;color:#94a3b8;margin:0">Si el botón no funciona, copia este enlace en tu navegador:<br><a href="' + safeLink + '" style="color:#176b62;word-break:break-all">' + safeLink + '</a></p></td></tr><tr><td style="padding:20px 32px;background:#f8fafc;border-top:1px solid #e8edf2;font-size:12px;line-height:1.6;color:#64748b">Este mensaje fue enviado automáticamente por Zoovio PET. No respondas a este correo. Si necesitas ayuda, utiliza los canales oficiales de soporte de la plataforma.</td></tr></table></td></tr></table></body></html>';
  const text = 'ZOOVIO PET — ' + title + '\n\n' + intro + '\n\nCuenta: ' + email + '\n\n' + action + ': ' + actionLink + '\n\n' + expiry + '\n\nEste mensaje fue enviado automáticamente por Zoovio PET.';
  return { subject, html, text };
}

export function buildZoovioActionHandlerUrl(firebaseActionLink: string, appUrl: string): string {
  const source = new URL(firebaseActionLink);
  const target = new URL('/auth/action', appUrl);
  for (const key of ['mode', 'oobCode', 'apiKey', 'lang', 'continueUrl']) {
    const value = source.searchParams.get(key);
    if (value) target.searchParams.set(key, value);
  }
  if (!target.searchParams.get('mode') || !target.searchParams.get('oobCode') || !target.searchParams.get('apiKey')) {
    throw new Error('INVALID_FIREBASE_ACTION_LINK');
  }
  return target.toString();
}

export async function sendZoovioAuthEmail(input: {
  apiKey: string; from: string; to: string; message: ZoovioAuthEmailMessage;
}): Promise<void> {
  const response = await fetch('https://api.resend.com/emails', {
    method: 'POST', redirect: 'error', cache: 'no-store',
    headers: { Authorization: 'Bearer ' + input.apiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      from: input.from, to: [input.to], subject: input.message.subject,
      html: input.message.html, text: input.message.text,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('AUTH_EMAIL_PROVIDER_REJECTED');
}
