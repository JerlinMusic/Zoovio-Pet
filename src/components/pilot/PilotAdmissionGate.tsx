import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, getDocFromServer, getDocsFromServer, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { auth, db, isVerifiedAuthUser, PRIVACY_POLICY_VERSION } from '../../lib/firebase';
import { clearPendingPilotCode } from '../../lib/pilotAdmission';
import type { AccountType } from '../../types/zoovioPet';

interface Props { user: User; initialRole: AccountType; onSignOut: () => void; }

function readPendingSignupRole(email: string, fallback: AccountType): AccountType {
  try {
    const raw = sessionStorage.getItem('zoovio_pending_signup_role');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as { email?: string; role?: AccountType };
    if (parsed.email && parsed.email === email && (parsed.role === 'owner' || parsed.role === 'vet' || parsed.role === 'store')) {
      return parsed.role;
    }
  } catch {
    // ignore storage errors
  }
  return fallback;
}

function clearPendingSignupRole() {
  try {
    sessionStorage.removeItem('zoovio_pending_signup_role');
  } catch {
    // ignore storage errors
  }
}

export function PilotAdmissionGate({ user, initialRole, onSignOut }: Props) {
  const email = (user.email || '').trim().toLowerCase();
  const [role, setRole] = useState<AccountType>(() => readPendingSignupRole(email, initialRole));
  const [displayName, setDisplayName] = useState(user.displayName || '');
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const verifiedIdentity = isVerifiedAuthUser(user);

  async function activateAccount(institutional: boolean) {
    if (inFlight.current || !verifiedIdentity || !consent || auth.currentUser?.uid !== user.uid) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    try {
      const token = await user.getIdTokenResult(true);
      const isPhoneVerified =
        token.claims.firebase?.sign_in_provider === 'phone' &&
        typeof token.claims.phone_number === 'string' &&
        token.claims.phone_number.length >= 8;
      if (token.claims.email_verified !== true && !isPhoneVerified) {
        throw new Error('IDENTITY_NOT_VERIFIED');
      }
      if (auth.currentUser?.uid !== user.uid) throw new Error('SESSION_CHANGED');

      const userRef = doc(db, 'users', user.uid);
      const current = await getDocFromServer(userRef);
      if (current.exists()) {
        clearPendingPilotCode();
        clearPendingSignupRole();
        window.location.reload();
        return;
      }

      const batch = writeBatch(db);
      let targetRole: AccountType = institutional ? 'vet' : role;
      let clinicInviteId: string | undefined;

      if (institutional && email) {
        targetRole = 'vet';
        const invites = await getDocsFromServer(query(collection(db, 'clinicInvites'), where('invitedEmail', '==', email)));
        const invite = invites.docs.find(
          (v) => v.data().status === 'pendiente' || (v.data().status === 'aceptada' && v.data().acceptedByUid === user.uid)
        );
        if (invite) clinicInviteId = invite.id;
      }

      const cleanName = (displayName.trim() || user.displayName || 'Usuario Zoovio Pet').slice(0, 80);
      batch.set(userRef, {
        uid: user.uid,
        displayName: cleanName,
        photoURL: (user.photoURL || '').slice(0, 500),
        preferredPortal: targetRole,
        accountType: targetRole,
        vetApprovalStatus: targetRole === 'vet' ? 'pendiente_revision' : 'none',
        privacyPolicyAccepted: true,
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
        authProvider: (user.providerData[0]?.providerId || 'password').slice(0, 40),
        ...(clinicInviteId ? { clinicInviteId } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
        uid: user.uid,
        email: email.slice(0, 160),
        phone: (user.phoneNumber || '').slice(0, 40),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      clearPendingPilotCode();
      clearPendingSignupRole();
      setNotice('Cuenta activada. Preparando tu espacio…');
      if (auth.currentUser?.uid === user.uid) window.location.reload();
    } catch {
      setNotice('No se pudo activar tu cuenta en este momento. Verifica tu conexión e inténtalo nuevamente.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="zoovio-main auth-verify-main" id="main-content">
      <section className="card auth-verify-screen-card" aria-labelledby="pilotAdmissionTitle">
        <div className="zoovio-brand-lockup">
          <img src="/assets/zoovio-isotipo-transparent.png" alt="Zoovio Pet" className="zoovio-brand-logo" referrerPolicy="no-referrer" />
          <span className="zoovio-brand">
            <span className="zoovio-brand-pet">Zoovio </span>
            <span className="zoovio-brand-pass">Pet</span>
          </span>
        </div>
        <h1 id="pilotAdmissionTitle">Activa tu perfil en Zoovio Pet</h1>
        <p>El registro está abierto para propietarios, clínicas veterinarias y tiendas aliadas. Confirma tu perfil para ingresar a tu espacio.</p>
        {!verifiedIdentity ? (
          <p role="alert">Verifica primero tu correo electrónico o número celular para activar tu cuenta.</p>
        ) : (
          <form className="auth-form-grid" onSubmit={(e) => { e.preventDefault(); void activateAccount(false); }}>
            <p>
              Cuenta verificada:{' '}
              <strong>{email || user.phoneNumber || user.uid}</strong>
            </p>
            <label className="pp-label" htmlFor="onboardingDisplayName">
              Nombre o razón social *
              <input
                id="onboardingDisplayName"
                type="text"
                className="pp-input"
                maxLength={80}
                required
                disabled={busy}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Ej. Laura Pérez o Clínica Bosque Verde"
              />
            </label>
            <label className="pp-label" htmlFor="onboardingAccountRole">
              Tipo de perfil
              <select
                id="onboardingAccountRole"
                className="pp-input"
                value={role}
                disabled={busy}
                onChange={(e) => setRole(e.target.value as AccountType)}
              >
                <option value="owner">Propietario de mascota</option>
                <option value="vet">Clínica veterinaria (requiere aprobación administrativa)</option>
                <option value="store">Tienda · Socio Market</option>
              </select>
            </label>
            <label>
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={busy} />{' '}
              Confirmo la aceptación del aviso de tratamiento de datos personales.
            </label>
            <button type="submit" className="pp-btn" disabled={busy || !consent || displayName.trim().length < 2}>
              {busy ? 'Activando cuenta…' : 'Activar mi cuenta'}
            </button>
            <button type="button" className="pp-btn alt" disabled={busy || !consent || !email} onClick={() => void activateAccount(true)}>
              Tengo una invitación institucional de clínica
            </button>
          </form>
        )}
        {notice && <p role="status" aria-live="polite">{notice}</p>}
        <button className="pp-btn alt" type="button" disabled={busy} onClick={() => { clearPendingPilotCode(); clearPendingSignupRole(); onSignOut(); }}>
          Cerrar sesión
        </button>
      </section>
    </main>
  );
}
