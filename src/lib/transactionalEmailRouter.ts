import express from 'express';
import type { TransactionalEmailService } from './transactionalEmail.ts';

/**
 * Rutas de correo transaccional. Responden siempre { mode: "sent" | "native" }:
 * con "native" el cliente usa el flujo nativo de Firebase Auth, así la
 * autenticación no se interrumpe con la bandera apagada o sin proveedor.
 *
 * Verificación y cambio de correo exigen ID token válido (la verificación
 * debe funcionar con el correo aún sin verificar, por eso no se usa el
 * requireAuth general, que exige cuenta verificada y admitida al piloto).
 * Recuperación es pública con límite por IP y por correo, y respuesta
 * genérica para no enumerar cuentas.
 */

export interface AuthEmailCaller {
  uid: string;
  email?: string;
  name?: string;
  emailVerified: boolean;
  admin: boolean;
}

export interface TransactionalEmailRouterDeps {
  service: TransactionalEmailService;
  verifyIdToken: (authorization: string | undefined) => Promise<AuthEmailCaller>;
  checkRateLimit: (key: string, limit: number, windowMs: number) => boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 && EMAIL_RE.test(value.trim());
}

export function createTransactionalEmailRouter(deps: TransactionalEmailRouterDeps) {
  const router = express.Router();
  router.use(express.json({ limit: '16kb' }));

  async function caller(req: express.Request, res: express.Response): Promise<AuthEmailCaller | null> {
    try {
      return await deps.verifyIdToken(req.headers.authorization);
    } catch {
      res.status(401).json({ error: 'Unauthorized: Invalid token' });
      return null;
    }
  }

  router.post('/verification', async (req, res) => {
    const user = await caller(req, res);
    if (!user) return;
    if (!user.email) return res.json({ mode: 'native', reason: 'not-configured' });
    if (user.emailVerified) return res.json({ mode: 'sent' });
    if (!deps.checkRateLimit(`auth-email:verify:${user.uid}`, 3, 15 * 60_000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    const outcome = await deps.service.sendVerification(user.email, user.name);
    return res.json(outcome);
  });

  router.post('/password-reset', async (req, res) => {
    const email = (req.body as { email?: unknown } | undefined)?.email;
    if (!validEmail(email)) return res.status(400).json({ error: 'Invalid email' });
    const normalized = email.trim().toLowerCase();
    const ip = req.ip || 'unknown';
    if (
      !deps.checkRateLimit(`auth-email:reset-ip:${ip}`, 10, 15 * 60_000) ||
      !deps.checkRateLimit(`auth-email:reset:${normalized}`, 3, 15 * 60_000)
    ) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    const outcome = await deps.service.sendPasswordReset(normalized);
    // Respuesta genérica: no revela si la cuenta existe.
    return res.json(outcome.mode === 'sent' ? { mode: 'sent' } : outcome);
  });

  router.post('/change-email', async (req, res) => {
    const user = await caller(req, res);
    if (!user) return;
    const newEmail = (req.body as { newEmail?: unknown } | undefined)?.newEmail;
    if (!user.email || !validEmail(newEmail)) {
      return res.status(400).json({ error: 'Invalid email' });
    }
    if (!deps.checkRateLimit(`auth-email:change:${user.uid}`, 3, 15 * 60_000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    const outcome = await deps.service.sendChangeEmail(
      user.email,
      newEmail.trim().toLowerCase(),
      user.name,
    );
    return res.json(outcome);
  });

  router.post('/welcome', async (req, res) => {
    const user = await caller(req, res);
    if (!user) return;
    if (!user.email) return res.json({ mode: 'native', reason: 'not-configured' });
    if (!deps.checkRateLimit(`auth-email:welcome:${user.uid}`, 2, 60 * 60_000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    return res.json(await deps.service.sendWelcome(user.email, user.name));
  });

  router.post('/security-notice', async (req, res) => {
    const user = await caller(req, res);
    if (!user) return;
    if (!user.email) return res.json({ mode: 'native', reason: 'not-configured' });
    if (!deps.checkRateLimit(`auth-email:security:${user.uid}`, 5, 60 * 60_000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    const detail = (req.body as { detail?: unknown } | undefined)?.detail;
    return res.json(
      await deps.service.sendSecurityNotice(user.email, {
        name: user.name,
        detail: typeof detail === 'string' ? detail.slice(0, 280) : undefined,
      }),
    );
  });

  // Invitar a terceros es acción administrativa: sin claim admin, denegado.
  router.post('/clinic-invite', async (req, res) => {
    const user = await caller(req, res);
    if (!user) return;
    if (!user.admin) return res.status(403).json({ error: 'Forbidden' });
    const body = (req.body ?? {}) as { email?: unknown; name?: unknown; clinicName?: unknown };
    if (!validEmail(body.email)) return res.status(400).json({ error: 'Invalid email' });
    if (!deps.checkRateLimit(`auth-email:invite:${user.uid}`, 30, 60 * 60_000)) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    return res.json(
      await deps.service.sendClinicInvite(body.email.trim().toLowerCase(), {
        name: typeof body.name === 'string' ? body.name.slice(0, 80) : undefined,
        clinicName: typeof body.clinicName === 'string' ? body.clinicName.slice(0, 120) : undefined,
      }),
    );
  });

  return router;
}
