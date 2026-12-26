import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDocFromServer,
  getDocsFromServer,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, PRIVACY_POLICY_VERSION } from '../../lib/firebase';
import type { AccountType } from '../../types/zoovioPet';

interface Props {
  user: User;
  initialRole: AccountType;
  onSignOut: () => void;
}

const ROLE_LABELS: Record<AccountType, string> = {
  owner: 'Propietario de mascota',
  vet: 'Clínica o establecimiento veterinario',
  store: 'Tienda · Socio Zoovio Market',
};

export function PilotAdmissionGate({ user, initialRole, onSignOut }: Props) {
  const [role, setRole] = useState<AccountType>(initialRole);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const inFlight = useRef(false);
  const email = (user.email || '').trim().toLowerCase();
  const verifiedEmail = Boolean(email && user.emailVerified);

  async function createPublicProfile() {
    if (inFlight.current || !verifiedEmail || !consent || auth.currentUser?.uid !== user.uid) return;
    inFlight.current = true;
    setBusy(true);
    setNotice('');
    setError('');

    try {
      const token = await user.getIdTokenResult(true);
      if (token.claims.email_verified !== true || auth.currentUser?.uid !== user.uid) {
        throw new Error('La sesión no tiene una verificación de correo vigente.');
      }

      const userRef = doc(db, 'users', user.uid);
      const current = await getDocFromServer(userRef);
      if (current.exists()) {
        window.location.reload();
        return;
      }

      let clinicInviteId: string | undefined;
      let vetApprovalStatus: 'none' | 'pendiente_revision' | 'aprobado' = 'none';
      if (role === 'vet') {
        const [registration, invites] = await Promise.all([
          getDocFromServer(doc(db, 'vetRegistrations', user.uid)),
          getDocsFromServer(query(collection(db, 'clinicInvites'), where('invitedEmail', '==', email))),
        ]);
        const applicationStatus = registration.exists()
          ? (registration.data() as { approvalStatus?: string }).approvalStatus
          : '';
        vetApprovalStatus = applicationStatus === 'aprobado' ? 'aprobado' : 'pendiente_revision';
        const invite = invites.docs.find((entry) =>
          entry.data().status === 'pendiente' ||
          (entry.data().status === 'aceptada' && entry.data().acceptedByUid === user.uid)
        );
        if (invite) clinicInviteId = invite.id;
      }

      if (auth.currentUser?.uid !== user.uid) {
        throw new Error('La sesión cambió durante la creación del perfil.');
      }

      const batch = writeBatch(db);
      batch.set(userRef, {
        uid: user.uid,
        displayName: (user.displayName || 'Usuario Zoovio PET').slice(0, 80),
        photoURL: (user.photoURL || '').slice(0, 500),
        preferredPortal: role,
        accountType: role,
        vetApprovalStatus,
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

      const confirmation = role === 'vet'
        ? vetApprovalStatus === 'aprobado'
          ? 'Tu perfil veterinario quedó vinculado a una aprobación vigente.'
          : 'Tu cuenta quedó creada. Completa la solicitud documental; el acceso clínico se habilitará solo después de la aprobación administrativa.'
        : role === 'store'
          ? 'Tu cuenta de tienda quedó creada. Completa el perfil comercial; la publicación de productos y servicios requiere aprobación.'
          : 'Tu cuenta de propietario quedó creada y ya puedes organizar el perfil de tus mascotas.';
      setNotice(confirmation);
      window.location.reload();
    } catch (err) {
      setError(err instanceof Error
        ? err.message
        : 'No fue posible crear el perfil. Comprueba tu correo verificado e inténtalo nuevamente.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="zoovio-main auth-verify-main" id="main-content">
      <section className="card auth-verify-screen-card" aria-labelledby="publicRegistrationTitle">
        <div className="zoovio-brand-lockup">
          <img src="/assets/zoovio-isotipo-transparent.png" alt="Zoovio PET" className="zoovio-brand-logo" referrerPolicy="no-referrer" />
          <span className="zoovio-brand"><span className="zoovio-brand-pet">Zoovio </span><span className="zoovio-brand-pass">Pet</span></span>
        </div>
        <h1 id="publicRegistrationTitle">Completa la creación de tu cuenta</h1>
        {!verifiedEmail ? (
          <p role="alert">Verifica el correo electrónico de tu cuenta antes de crear el perfil. Revisa el enlace enviado a tu bandeja de entrada.</p>
        ) : (
          <>
            <p>Correo verificado: <strong>{email}</strong>. Selecciona el espacio que corresponde a tu actividad.</p>
            <form className="auth-form-grid" onSubmit={(event) => { event.preventDefault(); void createPublicProfile(); }}>
              <label className="pp-label" htmlFor="publicProfileRole">Tipo de cuenta
                <select
                  id="publicProfileRole"
                  className="pp-input"
                  value={role}
                  disabled={busy}
                  onChange={(event) => setRole(event.target.value as AccountType)}
                >
                  <option value="owner">Propietario</option>
                  <option value="vet">Clínica o establecimiento veterinario</option>
                  <option value="store">Tienda · Socio Zoovio Market</option>
                </select>
              </label>
              <div className="auth-staging-notice">
                <strong>{ROLE_LABELS[role]}</strong>
                {role === 'vet' ? (
                  <p>La creación de la cuenta no habilita el acceso clínico. Deberás aportar los datos y documentos del establecimiento y esperar la aprobación administrativa.</p>
                ) : role === 'store' ? (
                  <p>Podrás completar el perfil de tu negocio. La publicación comercial queda sujeta a revisión y aprobación.</p>
                ) : (
                  <p>Podrás crear y administrar el espacio de tus mascotas. Los historiales compartidos con clínicas permanecen sujetos a permisos.</p>
                )}
              </div>
              <label className="wizard-checkbox-row auth-policy-check">
                <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} disabled={busy} />
                <span>He leído y acepto la <a href="/legal/politica-tratamiento-datos-v1.html" target="_blank" rel="noopener noreferrer">Política de Tratamiento de Datos Personales (versión 1.0)</a>.</span>
              </label>
              <button type="submit" className="pp-btn" disabled={busy || !consent}>
                {busy ? 'Creando perfil…' : 'Crear mi perfil'}
              </button>
            </form>
          </>
        )}
        {error ? <p role="alert" aria-live="assertive">{error}</p> : null}
        {notice ? <p role="status" aria-live="polite">{notice}</p> : null}
        <button className="pp-btn alt" type="button" disabled={busy} onClick={onSignOut}>Cerrar sesión</button>
      </section>
    </main>
  );
}
