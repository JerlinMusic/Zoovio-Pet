import React, { useEffect, useRef, useState } from 'react';
import { Save, UserRound, X } from 'lucide-react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';

interface OwnerProfileModalProps {
  open: boolean;
  displayName: string;
  email: string;
  phone: string;
  emailVerified: boolean;
  photoURL?: string;
  createdAtLabel?: string;
  saving?: boolean;
  onSave: (displayName: string) => Promise<void>;
  onClose: () => void;
}

export function OwnerProfileModal({
  open,
  displayName,
  email,
  phone,
  emailVerified,
  photoURL = '',
  createdAtLabel = '',
  saving = false,
  onSave,
  onClose,
}: OwnerProfileModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [name, setName] = useState(displayName);
  const [error, setError] = useState('');

  useAccessibleModal(open, panelRef, onClose);

  useEffect(() => {
    if (!open) return;
    setName(displayName);
    setError('');
  }, [open, displayName]);

  if (!open) return null;

  const normalizedName = name.trim().replace(/\\s+/g, ' ');
  const canSave = normalizedName.length >= 2 && normalizedName.length <= 80 &&
    normalizedName !== displayName.trim() && !saving;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (normalizedName.length < 2 || normalizedName.length > 80) {
      setError('Escribe un nombre de entre 2 y 80 caracteres.');
      return;
    }
    setError('');
    try {
      await onSave(normalizedName);
      onClose();
    } catch {
      setError('No se pudo actualizar el perfil. Verifica tu conexión e inténtalo de nuevo.');
    }
  };

  return (
    <div className="pp-modal-overlay" role="presentation" onClick={onClose}>
      <section
        ref={panelRef}
        id="ownerProfileModal"
        className="pp-modal-card pilot-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="ownerProfileTitle"
        tabIndex={-1}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <UserRound size={14} aria-hidden="true" />
              Perfil de propietario
            </span>
            <h2 id="ownerProfileTitle">Mi perfil</h2>
            <p className="muted">Administra tu nombre visible y consulta los datos asociados a tu acceso.</p>
          </div>
          <button type="button" className="header-icon-btn" aria-label="Cerrar perfil" onClick={onClose}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="owner-profile-summary" aria-label="Resumen de cuenta">
          <div className="owner-profile-avatar">
            {photoURL ? <img src={photoURL} alt="" referrerPolicy="no-referrer" /> : <UserRound size={22} aria-hidden="true" />}
          </div>
          <div className="owner-profile-summary-copy">
            <strong>{name.trim() || 'Propietario Zoovio'}</strong>
            <span>Cuenta de propietario</span>
            <span className={emailVerified ? 'owner-profile-verified' : 'owner-profile-pending'}>
              {emailVerified ? 'Correo verificado' : 'Correo pendiente de verificación'}
            </span>
            {createdAtLabel ? <span>Miembro desde {createdAtLabel}</span> : null}
          </div>
        </div>

        <form className="pilot-setup-form" onSubmit={(event) => void submit(event)}>
          <label className="pp-label" htmlFor="ownerProfileDisplayName">
            Nombre visible
            <input
              id="ownerProfileDisplayName"
              className="pp-input"
              type="text"
              autoComplete="name"
              maxLength={80}
              minLength={2}
              required
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Tu nombre"
            />
          </label>

          <label className="pp-label" htmlFor="ownerProfileEmail">
            Correo de acceso
            <input id="ownerProfileEmail" className="pp-input" type="email" value={email} readOnly />
          </label>

          <label className="pp-label" htmlFor="ownerProfilePhone">
            Teléfono asociado
            <input id="ownerProfilePhone" className="pp-input" type="text" value={phone || 'No registrado'} readOnly />
          </label>

          <p className="muted">
            El correo y el teléfono se gestionan mediante verificación de identidad. No se modifican desde este formulario.
          </p>

          {error ? <p className="auth-feedback-error" role="alert">{error}</p> : null}

          <div className="pilot-modal-actions">
            <span className="muted pilot-save-scope-note">Los cambios se sincronizan con tu perfil Zoovio.</span>
            <div className="pilot-modal-actions-right">
              <button type="button" className="pp-btn alt" onClick={onClose}>Cancelar</button>
              <button type="submit" className="pp-btn" disabled={!canSave}>
                <Save size={15} aria-hidden="true" />
                <span>{saving ? 'Guardando…' : 'Guardar perfil'}</span>
              </button>
            </div>
          </div>
        </form>
      </section>
    </div>
  );
}
