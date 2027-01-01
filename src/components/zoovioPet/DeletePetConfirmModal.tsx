import React, { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Trash2, X } from 'lucide-react';

export interface PetToDelete {
  id: string;
  name: string;
  species?: string;
}

interface DeletePetConfirmModalProps {
  pet: PetToDelete | null;
  onCancel: () => void;
  onConfirm: (petId: string) => Promise<void>;
}

export function DeletePetConfirmModal({
  pet,
  onCancel,
  onConfirm,
}: DeletePetConfirmModalProps) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState('');
  const cancelBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!pet) {
      setDeleting(false);
      setError('');
      return;
    }
    setDeleting(false);
    setError('');
    cancelBtnRef.current?.focus();
  }, [pet?.id]);

  useEffect(() => {
    if (!pet) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deleting) {
        event.preventDefault();
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pet, deleting, onCancel]);

  if (!pet) return null;

  const handleConfirm = async () => {
    setDeleting(true);
    setError('');
    try {
      await onConfirm(pet.id);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudo eliminar el perfil. Inténtalo de nuevo.',
      );
      setDeleting(false);
    }
  };

  return (
    <div
      className="pp-modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget && !deleting) onCancel();
      }}
    >
      <div
        className="pp-modal-panel zp-delete-pet-modal"
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="deletePetModalTitle"
        aria-describedby="deletePetModalDesc"
      >
        <div className="pp-modal-header">
          <div className="zp-delete-pet-modal-head">
            <span className="zp-delete-pet-icon" aria-hidden="true">
              <AlertTriangle size={20} />
            </span>
            <h2 id="deletePetModalTitle">Eliminar perfil de {pet.name}</h2>
          </div>
          <button
            type="button"
            className="pp-modal-close"
            aria-label="Cerrar confirmación"
            disabled={deleting}
            onClick={onCancel}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-modal-body zp-delete-pet-body">
          <p id="deletePetModalDesc">
            ¿Estás seguro de que deseas eliminar el perfil de{' '}
            <strong>{pet.name}</strong>
            {pet.species ? ` (${pet.species})` : ''}?
          </p>
          <p className="muted zp-delete-pet-note">
            El perfil dejará de aparecer en tu cuenta de Zoovio Pet. Esta acción no se puede deshacer desde aquí. Si prefieres conservar la ficha inactiva sin borrarla, puedes cambiar su estado en <em>Gestionar perfiles</em>.
          </p>
          {error ? (
            <p className="field-error" role="alert">
              {error}
            </p>
          ) : null}
        </div>

        <div className="pp-modal-footer zp-delete-pet-footer">
          <button
            ref={cancelBtnRef}
            type="button"
            className="pp-btn alt"
            disabled={deleting}
            onClick={onCancel}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="pp-btn zp-danger-btn"
            disabled={deleting}
            onClick={() => void handleConfirm()}
          >
            <Trash2 size={15} aria-hidden="true" />
            {deleting ? 'Eliminando…' : 'Sí, eliminar perfil'}
          </button>
        </div>
      </div>
    </div>
  );
}
