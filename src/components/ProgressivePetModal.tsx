import { SafeImage } from './SafeImage';
import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronLeft, ChevronRight, Save } from 'lucide-react';
import {
  captureVideoFrameAsDataUrl,
  processPetPhotoFile,
} from '../lib/files';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import { detectDuplicatePetCandidates } from '../lib/zoovioPet';
import type {
  PetBirthPrecision,
  PetProfileStatus,
  PetSizeCategory,
  PetSpecies,
} from '../types/zoovioPet';

export interface ProgressivePetDraft {
  petId?: string;
  name: string;
  species: PetSpecies;
  photoUrl: string;
  breed: string;
  sex: 'Hembra' | 'Macho';
  birthDate: string;
  birthDatePrecision?: PetBirthPrecision;
  size?: PetSizeCategory;
  color?: string;
  profileStatus?: PetProfileStatus;
  weightKg: string;
  microchip: string;
  neutered: boolean;
  habitualClinicName: string;
  habitualClinicPhone: string;
  allergiesText: string;
  noKnownAllergies: boolean;
  chronicConditionsText: string;
  permanentMedicationsText: string;
  physicalTraits: string;
  emergencyContactName: string;
  emergencyContactRelation: string;
  emergencyContactPhone: string;
  ownerDisplayName: string;
  authorizedContactNote: string;
  notes: string;
}

interface ExistingPetSummaryForDup {
  id: string;
  name: string;
  species: PetSpecies;
  microchip?: string;
  birthDate?: string;
}

interface ProgressivePetModalProps {
  open: boolean;
  mode: 'create' | 'edit';
  initialStep: 1 | 2 | 3;
  initialDraft: ProgressivePetDraft;
  existingPets: ExistingPetSummaryForDup[];
  saving: boolean;
  canEditWeight?: boolean;
  onClose: () => void;
  onSave: (draft: ProgressivePetDraft, savedStep: 1 | 2 | 3) => Promise<void>;
}

const STEP_TITLES: Record<1 | 2 | 3, { title: string; subtitle: string }> = {
  1: {
    title: 'Paso 1 de 3 · Registro rápido',
    subtitle: 'Solo necesitas el nombre y la especie para empezar. Puedes completar el resto cuando quieras.',
  },
  2: {
    title: 'Paso 2 de 3 · Identificación y veterinaria',
    subtitle: 'Añade raza, sexo, edad aproximada, microchip y clínica habitual.',
  },
  3: {
    title: 'Paso 3 de 3 · Salud base y emergencia',
    subtitle: 'Registra alergias, condiciones crónicas, medicación permanente y contactos clave.',
  },
};

export function ProgressivePetModal({
  open,
  mode,
  initialStep,
  initialDraft,
  existingPets,
  saving,
  canEditWeight = false,
  onClose,
  onSave,
}: ProgressivePetModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const photoFileRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackRef = useRef<HTMLInputElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const cameraRequestIdRef = useRef(0);

  const [step, setStep] = useState<1 | 2 | 3>(initialStep);
  const [draft, setDraft] = useState<ProgressivePetDraft>(initialDraft);
  const [errorMsg, setErrorMsg] = useState('');
  const [duplicateConfirmed, setDuplicateConfirmed] = useState(false);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);

  const stopCameraStream = () => {
    cameraRequestIdRef.current += 1;
    if (cameraStreamRef.current) {
      cameraStreamRef.current.getTracks().forEach((track) => track.stop());
      cameraStreamRef.current = null;
    }
    if (cameraVideoRef.current) {
      cameraVideoRef.current.srcObject = null;
    }
    setCameraStream(null);
    setCameraOpen(false);
    setCameraLoading(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      if (dialog.open) return;
      setStep(initialStep);
      setDraft(initialDraft);
      setErrorMsg('');
      setDuplicateConfirmed(false);
      dialog.showModal();
    } else {
      stopCameraStream();
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [open, initialStep, initialDraft]);

  useEffect(() => {
    if (!cameraOpen || !cameraStream || !cameraVideoRef.current) return;
    const video = cameraVideoRef.current;
    video.srcObject = cameraStream;
    void video.play().catch(() => {
      // Ignore autoplay promise rejection
    });
  }, [cameraOpen, cameraStream]);

  useEffect(() => {
    return () => {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
    };
  }, []);

  const duplicateMatches = detectDuplicatePetCandidates(
    {
      petId: draft.petId,
      name: draft.name,
      species: draft.species,
      microchip: draft.microchip,
      birthDate: draft.birthDate,
    },
    existingPets
  );
  const duplicatePet = duplicateMatches[0]
    ? existingPets.find((p) => p.id === duplicateMatches[0].petId)
    : undefined;

  const validateStep1 = (): boolean => {
    const cleanName = draft.name.trim();
    if (!cleanName) {
      setErrorMsg('Escribe el nombre de la mascota para continuar.');
      return false;
    }
    if (duplicatePet && !duplicateConfirmed) {
      setErrorMsg(
        `Ya existe una mascota llamada "${duplicatePet.name}" (${duplicatePet.species}). Marca la casilla de confirmación si deseas registrarla como un perfil distinto.`
      );
      return false;
    }
    setErrorMsg('');
    return true;
  };

  const validateStep2 = (): boolean => {
    const rawWeight = draft.weightKg.trim().replace(',', '.');
    if (rawWeight) {
      const num = Number(rawWeight);
      if (!Number.isFinite(num) || num <= 0 || num > 250) {
        setErrorMsg('Ingresa un peso válido entre 0.01 y 250 kg.');
        return false;
      }
    }
    setErrorMsg('');
    return true;
  };

  const handleNext = () => {
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((prev) => (prev < 3 ? ((prev + 1) as 1 | 2 | 3) : 3));
  };

  const handleSaveNow = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!validateStep1()) {
      setStep(1);
      return;
    }
    if (!validateStep2()) {
      setStep(2);
      return;
    }
    stopCameraStream();
    try {
      await onSave(draft, step);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
    }
  };

  const startCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setErrorMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallbackRef.current?.click();
      return;
    }
    stopCameraStream();
    const requestId = ++cameraRequestIdRef.current;
    setCameraOpen(true);
    setCameraLoading(true);
    setCameraFacing(facing);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (cameraRequestIdRef.current !== requestId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      cameraStreamRef.current = stream;
      setCameraStream(stream);
    } catch {
      if (cameraRequestIdRef.current === requestId) {
        stopCameraStream();
        setErrorMsg('No se pudo abrir la cámara. Sube una imagen desde tu dispositivo.');
      }
    } finally {
      if (cameraRequestIdRef.current === requestId) {
        setCameraLoading(false);
      }
    }
  };

  const handleCaptureCameraPhoto = async () => {
    if (!cameraVideoRef.current) return;
    setErrorMsg('');
    setProcessingPhoto(true);
    try {
      const capturedUrl = await captureVideoFrameAsDataUrl(cameraVideoRef.current);
      setDraft((prev) => ({ ...prev, photoUrl: capturedUrl }));
      stopCameraStream();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo capturar la foto.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handlePhotoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setProcessingPhoto(true);
    try {
      const compressed = await processPetPhotoFile(file);
      setDraft((prev) => ({ ...prev, photoUrl: compressed }));
      stopCameraStream();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la imagen.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const stepMeta = STEP_TITLES[step];

  return (
    <dialog
      ref={dialogRef}
      className="pp-dialog pp-dialog-wide"
      id="progressivePetDialog"
      aria-labelledby="progressivePetTitle"
      onCancel={(e) => {
        e.preventDefault();
        stopCameraStream();
        onClose();
      }}
    >
      <form onSubmit={(e) => void handleSaveNow(e)} noValidate>
        <div className="wizard-header">
          <h2 id="progressivePetTitle">
            {mode === 'create' ? 'Registrar mascota' : `Completar expediente de ${draft.name || 'mascota'}`}
          </h2>
          <p className="muted wizard-step-label">{stepMeta.title}</p>
          <p className="muted wizard-step-sub">{stepMeta.subtitle}</p>
        </div>

        {/* Interactive step selector (progress indicator) */}
        <div className="wizard-steps-nav" role="tablist" aria-label="Pasos del registro progresivo">
          {([1, 2, 3] as const).map((s) => (
            <button
              key={s}
              type="button"
              role="tab"
              aria-selected={step === s}
              className={`wizard-step-btn ${step === s ? 'active' : step > s ? 'done' : ''}`}
              onClick={() => {
                if (s > 1 && !validateStep1()) return;
                setStep(s);
              }}
            >
              <span className="wizard-step-num" aria-hidden="true">
                {step > s ? <Check size={14} /> : s}
              </span>
              <span>
                {s === 1 ? 'Básico' : s === 2 ? 'Identificación' : 'Salud y contacto'}
              </span>
            </button>
          ))}
        </div>

        {step === 1 ? (
          <div className="wizard-panel">
            <label className="pp-label">
              Nombre de la mascota *
              <input
                className="pp-input"
                name="petName"
                required
                maxLength={60}
                placeholder="Ej. Luna"
                value={draft.name}
                onChange={(e) => {
                  setDuplicateConfirmed(false);
                  setDraft((prev) => ({ ...prev, name: e.target.value }));
                }}
              />
            </label>

            <label className="pp-label">
              Especie *
              <select
                className="pp-select"
                name="species"
                value={draft.species}
                onChange={(e) => {
                  setDuplicateConfirmed(false);
                  setDraft((prev) => ({ ...prev, species: e.target.value as PetSpecies }));
                }}
              >
                <option value="Perro">Perro</option>
                <option value="Gato">Gato</option>
                <option value="Conejo">Conejo</option>
                <option value="Otro">Otra</option>
              </select>
            </label>

            {duplicatePet ? (
              <div className="wizard-warning-box" role="status">
                <p>
                  Ya tienes registrada una mascota llamada <strong>{duplicatePet.name}</strong> ({duplicatePet.species}).
                </p>
                <label className="wizard-checkbox-row">
                  <input
                    type="checkbox"
                    checked={duplicateConfirmed}
                    onChange={(e) => setDuplicateConfirmed(e.target.checked)}
                  />
                  <span>Confirmo que es una mascota distinta y deseo crear otro perfil</span>
                </label>
              </div>
            ) : null}

            <div className="pet-photo-field">
              <span className="pet-photo-title">Fotografía (opcional)</span>
              <input
                ref={photoFileRef}
                className="pet-photo-input-hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp,image/*"
                onChange={handlePhotoFileChange}
              />
              <input
                ref={cameraFallbackRef}
                className="pet-photo-input-hidden"
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handlePhotoFileChange}
              />
              <div className="controls">
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={processingPhoto}
                  onClick={() => photoFileRef.current?.click()}
                >
                  Subir imagen
                </button>
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={processingPhoto || cameraLoading}
                  onClick={() => void startCamera(cameraFacing)}
                >
                  {cameraLoading ? 'Abriendo cámara…' : 'Tomar foto'}
                </button>
              </div>
              {cameraOpen ? (
                <div className="camera-box">
                  <video ref={cameraVideoRef} className="camera-video" autoPlay playsInline muted />
                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn"
                      disabled={cameraLoading || processingPhoto}
                      onClick={() => void handleCaptureCameraPhoto()}
                    >
                      Capturar
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={cameraLoading}
                      onClick={() =>
                        void startCamera(cameraFacing === 'environment' ? 'user' : 'environment')
                      }
                    >
                      Cambiar cámara
                    </button>
                    <button type="button" className="pp-btn alt" onClick={stopCameraStream}>
                      Cancelar cámara
                    </button>
                  </div>
                </div>
              ) : draft.photoUrl ? (
                <div className="pet-photo-preview-row">
                  <img
                    src={draft.photoUrl}
                    alt="Vista previa de la mascota"
                    className="pet-photo-preview"
                  />
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => setDraft((prev) => ({ ...prev, photoUrl: '' }))}
                  >
                    Quitar foto
                  </button>
                </div>
              ) : <SafeImage alt={draft.name || 'Mascota'} className="pet-photo-preview" />}
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="wizard-panel">
            <div className="wizard-two-col">
              <label className="pp-label">
                Raza o tipo
                <input
                  className="pp-input"
                  maxLength={80}
                  placeholder="Ej. Labrador Mestizo"
                  value={draft.breed}
                  onChange={(e) => setDraft((prev) => ({ ...prev, breed: e.target.value }))}
                />
              </label>

              <label className="pp-label">
                Sexo
                <select
                  className="pp-select"
                  value={draft.sex}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, sex: e.target.value as 'Hembra' | 'Macho' }))
                  }
                >
                  <option value="Hembra">Hembra</option>
                  <option value="Macho">Macho</option>
                </select>
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Nacimiento aproximado
                <input
                  className="pp-input"
                  type="month"
                  value={draft.birthDate}
                  onChange={(e) => setDraft((prev) => ({ ...prev, birthDate: e.target.value }))}
                />
              </label>

              <label className="pp-label">
                Peso actual (kg)
                <input
                  className={`pp-input${!canEditWeight ? ' is-permission-locked' : ''}`}
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="250"
                  disabled={!canEditWeight}
                  readOnly={!canEditWeight}
                  placeholder={canEditWeight ? 'Ej. 12.5' : 'Solo clínica veterinaria'}
                  value={draft.weightKg}
                  onChange={(e) => {
                    if (!canEditWeight) return;
                    setDraft((prev) => ({ ...prev, weightKg: e.target.value }));
                  }}
                />
                {!canEditWeight ? (
                  <ClinicalPermissionAlert
                    compact
                    title="Peso bloqueado para propietarios"
                    message="Solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso."
                  />
                ) : null}
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Tamaño / contextura
                <select
                  className="pp-select"
                  value={draft.size || 'mediano'}
                  onChange={(e) =>
                    setDraft((prev) => ({
                      ...prev,
                      size: e.target.value as PetSizeCategory,
                    }))
                  }
                >
                  <option value="toy">Toy / Miniatura</option>
                  <option value="pequeno">Pequeño</option>
                  <option value="mediano">Mediano</option>
                  <option value="grande">Grande</option>
                  <option value="gigante">Gigante</option>
                </select>
              </label>

              <label className="pp-label">
                Color o patrón del pelaje
                <input
                  className="pp-input"
                  maxLength={80}
                  placeholder="Ej. Dorado / Blanco y negro"
                  value={draft.color || ''}
                  onChange={(e) => setDraft((prev) => ({ ...prev, color: e.target.value }))}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Microchip / identificador
                <input
                  className="pp-input"
                  maxLength={40}
                  placeholder="Ej. 900118000492175"
                  value={draft.microchip}
                  onChange={(e) => setDraft((prev) => ({ ...prev, microchip: e.target.value }))}
                />
              </label>

              <label className="pp-label">
                Señas físicas distintivas
                <input
                  className="pp-input"
                  maxLength={240}
                  placeholder="Ej. Mancha blanca en pata derecha"
                  value={draft.physicalTraits}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, physicalTraits: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="wizard-checkbox-row">
              <input
                type="checkbox"
                checked={draft.neutered}
                onChange={(e) => setDraft((prev) => ({ ...prev, neutered: e.target.checked }))}
              />
              <span>Esterilizado / castrado</span>
            </label>

            <div className="wizard-two-col">
              <label className="pp-label">
                Veterinaria habitual
                <input
                  className="pp-input"
                  maxLength={120}
                  placeholder="Ej. Clínica Bosque Verde"
                  value={draft.habitualClinicName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, habitualClinicName: e.target.value }))
                  }
                />
              </label>
              <label className="pp-label">
                Teléfono de veterinaria
                <input
                  className="pp-input"
                  maxLength={60}
                  placeholder="Ej. 601 555 0194"
                  value={draft.habitualClinicPhone}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, habitualClinicPhone: e.target.value }))
                  }
                />
              </label>
            </div>
          </div>
        ) : null}

        {step === 3 ? (
          <div className="wizard-panel">
            <label className="wizard-checkbox-row">
              <input
                type="checkbox"
                checked={draft.noKnownAllergies}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, noKnownAllergies: e.target.checked }))
                }
              />
              <span>Sin alergias conocidas hasta la fecha</span>
            </label>

            {!draft.noKnownAllergies ? (
              <label className="pp-label">
                Alergias relevantes (separadas por coma o salto de línea)
                <textarea
                  className="pp-textarea"
                  placeholder="Ej. Proteína de pollo, Amoxicilina"
                  value={draft.allergiesText}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, allergiesText: e.target.value }))
                  }
                />
              </label>
            ) : null}

            <div className="wizard-two-col">
              <label className="pp-label">
                Enfermedades crónicas (separadas por coma)
                <input
                  className="pp-input"
                  placeholder="Ej. Dermatitis atópica"
                  value={draft.chronicConditionsText}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, chronicConditionsText: e.target.value }))
                  }
                />
              </label>
              <label className="pp-label">
                Medicamentos permanentes (separados por coma)
                <input
                  className="pp-input"
                  placeholder="Ej. Apoquel 5.4 mg diario"
                  value={draft.permanentMedicationsText}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, permanentMedicationsText: e.target.value }))
                  }
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Contacto de emergencia (nombre)
                <input
                  className="pp-input"
                  maxLength={80}
                  placeholder="Ej. Andrés Gómez"
                  value={draft.emergencyContactName}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, emergencyContactName: e.target.value }))
                  }
                />
              </label>
              <label className="pp-label">
                Teléfono de emergencia
                <input
                  className="pp-input"
                  maxLength={40}
                  placeholder="Ej. 310 555 0142"
                  value={draft.emergencyContactPhone}
                  onChange={(e) =>
                    setDraft((prev) => ({ ...prev, emergencyContactPhone: e.target.value }))
                  }
                />
              </label>
            </div>

            <label className="pp-label">
              Notas de manejo o comportamiento (opcional)
              <textarea
                className="pp-textarea"
                maxLength={500}
                placeholder="Ej. Se pone nerviosa en sala de espera; responde bien con premios."
                value={draft.notes}
                onChange={(e) => setDraft((prev) => ({ ...prev, notes: e.target.value }))}
              />
            </label>
          </div>
        ) : null}

        {errorMsg ? (
          <p role="alert" className="wizard-error">
            {errorMsg}
          </p>
        ) : null}

        <div className="wizard-actions-bar">
          <div className="controls">
            {step > 1 ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3) : 1))}
              >
                <ChevronLeft size={16} aria-hidden="true" />
                Anterior
              </button>
            ) : null}
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => {
                stopCameraStream();
                onClose();
              }}
            >
              Cancelar
            </button>
          </div>

          <div className="controls">
            <button
              type="button"
              className="pp-btn alt"
              disabled={saving || processingPhoto}
              onClick={() => void handleSaveNow()}
            >
              <Save size={16} aria-hidden="true" />
              {saving ? 'Guardando…' : 'Guardar y continuar después'}
            </button>

            {step < 3 ? (
              <button type="button" className="pp-btn" onClick={handleNext}>
                Siguiente paso
                <ChevronRight size={16} aria-hidden="true" />
              </button>
            ) : (
              <button type="submit" className="pp-btn" disabled={saving || processingPhoto}>
                {saving ? 'Guardando…' : 'Finalizar y guardar'}
              </button>
            )}
          </div>
        </div>
      </form>
    </dialog>
  );
}
