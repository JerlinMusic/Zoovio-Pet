import React, { useEffect, useState } from 'react';
import {
  applyActionCode,
  confirmPasswordReset,
  verifyPasswordResetCode,
} from 'firebase/auth';
import { auth, validatePasswordStrength } from '../lib/firebase';

type ActionMode = 'verifyEmail' | 'resetPassword';
type ActionPhase = 'checking' | 'ready' | 'working' | 'success' | 'error';

export function AuthActionHandler() {
  const params = new URLSearchParams(window.location.search);
  const mode = params.get('mode') as ActionMode | null;
  const oobCode = params.get('oobCode') || '';
  const isVerification = mode === 'verifyEmail';
  const [phase, setPhase] = useState<ActionPhase>('checking');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!oobCode || (mode !== 'verifyEmail' && mode !== 'resetPassword')) {
      setMessage('El enlace no es válido o está incompleto. Solicita uno nuevo desde Zoovio PET.');
      setPhase('error');
      return;
    }
    if (mode === 'verifyEmail') {
      setPhase('ready');
      return;
    }
    verifyPasswordResetCode(auth, oobCode)
      .then((resolvedEmail) => {
        setEmail(resolvedEmail);
        setPhase('ready');
      })
      .catch(() => {
        setMessage('Este enlace de recuperación venció o ya fue utilizado. Solicita uno nuevo.');
        setPhase('error');
      });
  }, [mode, oobCode]);

  const safeContinueUrl = () => {
    const value = params.get('continueUrl');
    if (!value) return '/';
    try {
      const parsed = new URL(value);
      return parsed.origin === window.location.origin ? parsed.toString() : '/';
    } catch {
      return '/';
    }
  };

  const handleVerify = async () => {
    if (!oobCode || phase === 'working') return;
    setPhase('working');
    setMessage('');
    try {
      await applyActionCode(auth, oobCode);
      await auth.currentUser?.reload().catch(() => {});
      setPhase('success');
      setMessage('Tu correo electrónico quedó verificado correctamente.');
    } catch {
      setPhase('error');
      setMessage('No pudimos verificar este correo. El enlace puede haber vencido o ya haber sido utilizado.');
    }
  };

  const handlePasswordReset = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!oobCode || phase === 'working') return;
    const passwordIssue = validatePasswordStrength(password);
    if (passwordIssue) {
      setMessage(passwordIssue);
      return;
    }
    if (password !== passwordConfirm) {
      setMessage('Las contraseñas no coinciden.');
      return;
    }
    setPhase('working');
    setMessage('');
    try {
      await confirmPasswordReset(auth, oobCode, password);
      setPassword('');
      setPasswordConfirm('');
      setPhase('success');
      setMessage('Tu contraseña fue actualizada. Ya puedes iniciar sesión en Zoovio PET.');
    } catch {
      setPhase('error');
      setMessage('No pudimos actualizar la contraseña. Solicita un enlace nuevo e inténtalo otra vez.');
    }
  };

  const continueToApp = () => window.location.assign(safeContinueUrl());

  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: '24px', background: 'var(--app-bg, #f4f6f8)' }}>
      <section aria-labelledby="zoovioAuthActionTitle" style={{ width: '100%', maxWidth: '480px', padding: '32px', borderRadius: '18px', background: 'var(--card-bg, #fff)', color: 'var(--text-primary, #182230)', boxShadow: '0 16px 48px rgba(20,43,74,.10)' }}>
        <div style={{ fontSize: '24px', fontWeight: 750, letterSpacing: '.2px', color: '#142b4a' }}>Zoovio <span style={{ color: '#176b62' }}>PET</span></div>
        <p style={{ margin: '8px 0 24px', fontSize: '12px', color: '#64748b' }}>SEGURIDAD DE TU CUENTA</p>
        <h1 id="zoovioAuthActionTitle" style={{ margin: '0 0 14px', fontSize: '25px', lineHeight: 1.25 }}>
          {isVerification ? 'Confirma tu correo electrónico' : 'Crea una nueva contraseña'}
        </h1>
        {phase === 'checking' ? <p role="status">Comprobando la validez del enlace…</p> : null}
        {phase === 'ready' && isVerification ? (
          <>
            <p style={{ lineHeight: 1.6, color: '#475569' }}>Para proteger tu cuenta, confirma esta acción. El correo solo se verificará cuando pulses el botón.</p>
            <button type="button" onClick={() => void handleVerify()} style={buttonStyle} disabled={phase === 'working'}>Confirmar mi correo</button>
          </>
        ) : null}
        {phase === 'ready' && !isVerification ? (
          <form onSubmit={(event) => void handlePasswordReset(event)} style={{ display: 'grid', gap: '14px' }}>
            <p style={{ lineHeight: 1.6, color: '#475569' }}>Estás actualizando la contraseña de <strong>{email}</strong>.</p>
            <label style={labelStyle}>Nueva contraseña
              <input type="password" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} style={inputStyle}/>
            </label>
            <label style={labelStyle}>Confirma la nueva contraseña
              <input type="password" autoComplete="new-password" required value={passwordConfirm} onChange={(event) => setPasswordConfirm(event.target.value)} style={inputStyle}/>
            </label>
            <button type="submit" style={buttonStyle}>Actualizar contraseña</button>
          </form>
        ) : null}
        {phase === 'working' ? <p role="status">Procesando de forma segura…</p> : null}
        {message ? <p role={phase === 'error' ? 'alert' : 'status'} style={{ marginTop: '18px', lineHeight: 1.6, color: phase === 'error' ? '#b42318' : '#176b62' }}>{message}</p> : null}
        {phase === 'success' ? <button type="button" onClick={continueToApp} style={{ ...buttonStyle, marginTop: '18px' }}>Continuar a Zoovio PET</button> : null}
        {phase === 'error' ? <button type="button" onClick={() => window.location.assign('/')} style={{ ...buttonStyle, marginTop: '18px' }}>Volver a Zoovio PET</button> : null}
        <p style={{ marginTop: '28px', fontSize: '12px', lineHeight: 1.6, color: '#94a3b8' }}>Si no solicitaste esta acción, puedes cerrar esta página. Nunca compartas los enlaces de seguridad de tu cuenta.</p>
      </section>
    </main>
  );
}

const buttonStyle: React.CSSProperties = {
  border: 0, borderRadius: '9px', padding: '13px 18px', background: '#176b62',
  color: '#fff', fontSize: '14px', fontWeight: 700, cursor: 'pointer',
};
const labelStyle: React.CSSProperties = { display: 'grid', gap: '7px', fontSize: '13px', fontWeight: 650 };
const inputStyle: React.CSSProperties = {
  width: '100%', boxSizing: 'border-box', border: '1px solid #cbd5e1',
  borderRadius: '8px', padding: '12px', font: 'inherit', background: '#fff', color: '#182230',
};
