import React, { useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { collection, doc, getDocFromServer, getDocsFromServer, query, serverTimestamp, where, writeBatch } from 'firebase/firestore';
import { auth, db, PRIVACY_POLICY_VERSION } from '../../lib/firebase';
import { clearPendingPilotCode, normalizeAdmissionCode, readPendingPilotCode, validAdmissionCode } from '../../lib/pilotAdmission';
import type { AccountType } from '../../types/zoovioPet';

interface Props { user: User; initialRole: AccountType; onSignOut: () => void; }
export function PilotAdmissionGate({ user, initialRole, onSignOut }: Props) {
  const [role, setRole] = useState<AccountType>(initialRole);
  const [code, setCode] = useState(() => readPendingPilotCode(user.email || '', initialRole));
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const inFlight = useRef(false);
  const email = (user.email || '').trim().toLowerCase();
  const verifiedEmail = Boolean(email && user.emailVerified);

  async function admit(institutional: boolean) {
    if (inFlight.current || !verifiedEmail || !consent || auth.currentUser?.uid !== user.uid) return;
    if (!institutional && !validAdmissionCode(code, role)) return;
    inFlight.current = true; setBusy(true); setNotice('');
    try {
      const token = await user.getIdTokenResult(true);
      if (token.claims.email_verified !== true || auth.currentUser?.uid !== user.uid) throw new Error('ADMISSION_DENIED');
      const userRef = doc(db, 'users', user.uid);
      const current = await getDocFromServer(userRef);
      if (current.exists()) return;
      const batch = writeBatch(db);
      let targetRole = role;
      let clinicInviteId: string | undefined;
      if (institutional) {
        targetRole = 'vet';
        const invites = await getDocsFromServer(query(collection(db, 'clinicInvites'), where('invitedEmail', '==', email)));
        const invite = invites.docs.find(v => v.data().status === 'pendiente' || (v.data().status === 'aceptada' && v.data().acceptedByUid === user.uid));
        if (invite) clinicInviteId = invite.id;
        // Existing pre-provisioned approved clinics and bootstrap administrators
        // are validated by the rules even without an institutional invitation.
      } else {
        const enrollment = await getDocFromServer(doc(db, 'pilotEnrollment', email));
        const participantId = enrollment.data()?.participantId;
        if (typeof participantId !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(participantId)) throw new Error('ADMISSION_DENIED');
        batch.set(doc(db, 'pilotAdmissions', user.uid), {
          participantId, code: normalizeAdmissionCode(code), role, createdAt: serverTimestamp(),
        });
        batch.update(doc(db, 'pilotParticipants', participantId), {
          uid: user.uid, updatedAt: serverTimestamp(), updatedAtIso: new Date().toISOString(),
        });
      }
      if (auth.currentUser?.uid !== user.uid) throw new Error('ADMISSION_DENIED');
      batch.set(userRef, {
        uid: user.uid, displayName: (user.displayName || 'Usuario Zoovio Pet').slice(0, 80),
        photoURL: (user.photoURL || '').slice(0, 500), preferredPortal: targetRole === 'vet' ? 'vet' : 'owner',
        accountType: targetRole, vetApprovalStatus: 'none', privacyPolicyAccepted: true,
        privacyPolicyVersion: PRIVACY_POLICY_VERSION,
        authProvider: (user.providerData[0]?.providerId || 'password').slice(0, 40),
        ...(clinicInviteId ? { clinicInviteId } : {}),
        createdAt: serverTimestamp(), updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'users', user.uid, 'private', 'info'), {
        uid: user.uid, email: email.slice(0, 160), phone: (user.phoneNumber || '').slice(0, 40), updatedAt: serverTimestamp(),
      });
      await batch.commit();
      clearPendingPilotCode();
      setCode('');
      setNotice('Admisión confirmada. Preparando tu espacio…');
      // Restart previously denied listeners only after the atomic server commit.
      if (auth.currentUser?.uid === user.uid) window.location.reload();
    } catch {
      setNotice('No se pudo confirmar la admisión. Comprueba tu invitación, correo y perfil o solicita una invitación vigente al administrador.');
    } finally { inFlight.current = false; setBusy(false); }
  }

  return (
    <main className="zoovio-main auth-verify-main" id="main-content">
      <section className="card auth-verify-screen-card" aria-labelledby="pilotAdmissionTitle">
        <div className="zoovio-brand-lockup"><img src="/assets/zoovio-isotipo-transparent.png" alt="Zoovio Pet" className="zoovio-brand-logo" referrerPolicy="no-referrer" /><span className="zoovio-brand"><span className="zoovio-brand-pet">Zoovio </span><span className="zoovio-brand-pass">Pet</span></span></div>
        <h1 id="pilotAdmissionTitle">Acceso por invitación al piloto</h1>
        <p>El registro público permanece cerrado. Para acceder a un espacio real necesitas una invitación vigente vinculada a tu correo verificado.</p>
        {!verifiedEmail ? <p role="alert">Las cuentas nuevas requieren un correo electrónico verificado. El teléfono por sí solo no permite ingresar al piloto.</p> : <form className="auth-form-grid" onSubmit={e => { e.preventDefault(); void admit(false); }}>
          <p>Correo verificado: <strong>{email}</strong></p>
          <label className="pp-label">Perfil de invitación
            <select className="pp-input" value={role} disabled={busy} onChange={e => { const next = e.target.value as AccountType; setRole(next); setCode(readPendingPilotCode(email, next)); }}>
              <option value="owner">Propietario</option><option value="vet">Veterinaria</option><option value="store">Tienda · Socio Market</option>
            </select>
          </label>
          <label className="pp-label">Código de invitación *
            <input id="pilotAdmissionCode" type="text" className="pp-input" value={code} onChange={e => setCode(e.target.value.toUpperCase())} autoComplete="off" maxLength={24} required disabled={busy} />
          </label>
          <label><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} disabled={busy} /> Confirmo la aceptación del aviso de tratamiento de datos personales.</label>
          <button type="submit" className="pp-btn" disabled={busy || !consent || !validAdmissionCode(code, role)}>{busy ? 'Comprobando…' : 'Validar invitación'}</button>
          <button type="button" className="pp-btn alt" disabled={busy || !consent} onClick={() => void admit(true)}>Tengo una invitación institucional</button>
        </form>}
        {notice && <p role="status" aria-live="polite">{notice}</p>}
        <button className="pp-btn alt" type="button" disabled={busy} onClick={() => { clearPendingPilotCode(); onSignOut(); }}>Cerrar sesión</button>
      </section>
    </main>
  );
}
