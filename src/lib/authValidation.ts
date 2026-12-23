export interface EmailValidationResult {
  valid: boolean;
  error: string | null;
}

export interface PasswordCriterion {
  id: 'minLength' | 'uppercase' | 'lowercase' | 'number' | 'special';
  label: string;
  met: boolean;
}

export type PasswordStrengthLevel = 'empty' | 'weak' | 'medium' | 'strong' | 'very_strong';

export interface PasswordSecurityEvaluation {
  valid: boolean;
  score: number;
  maxScore: number;
  level: PasswordStrengthLevel;
  levelLabel: string;
  firstError: string | null;
  criteria: PasswordCriterion[];
}

const STRICT_EMAIL_REGEX =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)+$/;

export function validateEmailFormat(rawEmail: string): EmailValidationResult {
  const email = rawEmail.trim();
  if (!email) {
    return { valid: false, error: 'Ingresa un correo electrónico.' };
  }
  if (email.length > 160) {
    return { valid: false, error: 'El correo no puede superar 160 caracteres.' };
  }
  if (/\s/.test(email)) {
    return { valid: false, error: 'El correo no debe contener espacios.' };
  }
  const atIndex = email.indexOf('@');
  if (atIndex <= 0 || email.indexOf('@', atIndex + 1) !== -1) {
    return { valid: false, error: 'El correo debe incluir exactamente un símbolo @.' };
  }
  const localPart = email.slice(0, atIndex);
  const domainPart = email.slice(atIndex + 1);
  if (localPart.includes('..') || domainPart.includes('..')) {
    return { valid: false, error: 'El correo contiene puntos consecutivos inválidos.' };
  }
  const tld = domainPart.split('.').pop() || '';
  if (!domainPart.includes('.') || tld.length < 2) {
    return {
      valid: false,
      error: 'Incluye un dominio completo válido (ej. nombre@correo.com).',
    };
  }
  if (!STRICT_EMAIL_REGEX.test(email)) {
    return {
      valid: false,
      error: 'El formato del correo electrónico no es válido.',
    };
  }
  return { valid: true, error: null };
}

export function evaluatePasswordSecurity(password: string): PasswordSecurityEvaluation {
  const minLength = password.length >= 8;
  const uppercase = /[A-Z]/.test(password);
  const lowercase = /[a-z]/.test(password);
  const number = /\d/.test(password);
  const special = /[^A-Za-z0-9\s]/.test(password);

  const criteria: PasswordCriterion[] = [
    { id: 'minLength', label: 'Mínimo 8 caracteres', met: minLength },
    { id: 'uppercase', label: 'Al menos 1 letra mayúscula (A–Z)', met: uppercase },
    { id: 'lowercase', label: 'Al menos 1 letra minúscula (a–z)', met: lowercase },
    { id: 'number', label: 'Al menos 1 número (0–9)', met: number },
    { id: 'special', label: 'Al menos 1 carácter especial (!@#$%…)', met: special },
  ];

  const score = criteria.filter((c) => c.met).length;
  const valid = score === criteria.length;

  let level: PasswordStrengthLevel = 'empty';
  let levelLabel = 'Sin contraseña';
  if (password.length > 0) {
    if (score <= 2) {
      level = 'weak';
      levelLabel = 'Débil';
    } else if (score <= 4) {
      level = 'medium';
      levelLabel = 'Media';
    } else if (password.length >= 12) {
      level = 'very_strong';
      levelLabel = 'Muy segura';
    } else {
      level = 'strong';
      levelLabel = 'Segura';
    }
  }

  let firstError: string | null = null;
  if (!minLength) {
    firstError = 'La contraseña debe tener al menos 8 caracteres.';
  } else if (!uppercase) {
    firstError = 'Incluye al menos una letra mayúscula en tu contraseña.';
  } else if (!lowercase) {
    firstError = 'Incluye al menos una letra minúscula en tu contraseña.';
  } else if (!number) {
    firstError = 'Incluye al menos un número en tu contraseña.';
  } else if (!special) {
    firstError = 'Incluye al menos un carácter especial (ej. !@#$%*) en tu contraseña.';
  }

  return {
    valid,
    score,
    maxScore: criteria.length,
    level,
    levelLabel,
    firstError,
    criteria,
  };
}

export interface PhoneValidationResult {
  valid: boolean;
  normalized: string;
  error: string | null;
}

export function normalizeE164PhoneNumber(rawPhone: string): string {
  const trimmed = rawPhone.trim();
  if (!trimmed) return '';
  const hasPlus = trimmed.startsWith('+');
  const digits = trimmed.replace(/\D/g, '');
  if (!digits) return '';
  return hasPlus ? `+${digits}` : digits;
}

export function validateE164PhoneNumber(rawPhone: string): PhoneValidationResult {
  const normalized = normalizeE164PhoneNumber(rawPhone);
  if (!normalized) {
    return {
      valid: false,
      normalized: '',
      error: 'Ingresa tu número celular con indicativo de país (ej. +573001234567).',
    };
  }
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    return {
      valid: false,
      normalized,
      error:
        'El número debe incluir el signo + y el indicativo de país en formato internacional (ej. +573001234567).',
    };
  }
  return { valid: true, normalized, error: null };
}

