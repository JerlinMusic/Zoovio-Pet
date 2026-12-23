import React, { useEffect, useState } from 'react';
import { doc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import { Upload, X } from 'lucide-react';
import { processUploadedFile, sanitizeDocId } from '../lib/files';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import {
  ASSETS,
  FIELD_LIMITS,
  type Pet,
  type PetSex,
  type PetSpecies,
} from '../types/zoovioPet';
import { ClinicalPermissionAlert } from './ClinicalPermissionAlert';
import { SafeImage } from './SafeImage';

interface PetFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerId: string;
  editingPet?: Pet | null;
  canEditWeight?: boolean;
  onSaved?: (petId: string) => void;
}

export function PetFormModal({
  isOpen,
  onClose,
  ownerId,
  editingPet,
  canEditWeight = false,
  onSaved,
}: PetFormModalProps) {
  const [name, setName] = useState('');
  const [species, setSpecies] = useState<PetSpecies>('Perro');
  const [breed, setBreed] = useState('');
  const [birthDate, setBirthDate] = useState('2022-01-15');
  const [weightKg, setWeightKg] = useState('12.5');
  const [sex, setSex] = useState<PetSex>('Hembra');
  const [microchip, setMicrochip] = useState('');
  const [neutered, setNeutered] = useState(true);
  const [photoUrl, setPhotoUrl] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    if (editingPet) {
      setName(editingPet.name);
      setSpecies(editingPet.species);
      setBreed(editingPet.breed);
      setBirthDate(editingPet.birthDate);
      setWeightKg(String(editingPet.weightKg));
      setSex(editingPet.sex);
      setMicrochip(editingPet.microchip);
      setNeutered(editingPet.neutered);
      setPhotoUrl(editingPet.photoUrl);
      setEmergencyContact(editingPet.emergencyContact);
      setNotes(editingPet.notes);
    } else {
      setName('');
      setSpecies('Perro');
      setBreed('');
      setBirthDate('2023-05-10');
      setWeightKg('10');
      setSex('Hembra');
      setMicrochip('');
      setNeutered(true);
      setPhotoUrl(ASSETS.LUNA_AVATAR);
      setEmergencyContact('');
      setNotes('');
    }
    setErrorMsg(null);
  }, [isOpen, editingPet]);

  if (!isOpen) return null;

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      if (!file.type.startsWith('image/')) {
        throw new Error('Selecciona una imagen JPG o PNG para la foto de perfil.');
      }
      const processed = await processUploadedFile(file, FIELD_LIMITS.PET_PHOTO_URL_MAX - 10000);
      setPhotoUrl(processed.fileDataUrl);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo procesar la foto.');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const trimmedName = name.trim().slice(0, FIELD_LIMITS.PET_NAME_MAX);
    const trimmedBreed = breed.trim().slice(0, FIELD_LIMITS.BREED_MAX);
    const parsedWeight = Number.parseFloat(weightKg);

    if (!trimmedName) {
      setErrorMsg('Escribe el nombre de la mascota.');
      return;
    }
    if (!trimmedBreed) {
      setErrorMsg('Indica la raza o tipo (por ejemplo: Mestizo, Criollo, Labrador).');
      return;
    }
    if (!Number.isFinite(parsedWeight) || parsedWeight <= 0 || parsedWeight > 250) {
      setErrorMsg('Ingresa un peso válido en kilogramos (mayor a 0 y menor a 250).');
      return;
    }

    setSaving(true);
    try {
      const defaultAvatar = species === 'Gato' ? ASSETS.MILO_AVATAR : ASSETS.LUNA_AVATAR;
      const finalPhoto = (photoUrl || defaultAvatar).slice(0, FIELD_LIMITS.PET_PHOTO_URL_MAX);

      if (editingPet) {
        const path = `pets/${editingPet.id}`;
        try {
          await updateDoc(doc(db, 'pets', editingPet.id), {
            name: trimmedName,
            species,
            breed: trimmedBreed,
            birthDate: birthDate || '2022-01-01',
            weightKg: parsedWeight,
            sex,
            microchip: microchip.trim().slice(0, 40),
            neutered,
            photoUrl: finalPhoto,
            emergencyContact: emergencyContact.trim().slice(0, 100),
            notes: notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, path);
        }
        onSaved?.(editingPet.id);
      } else {
        const newPetId = sanitizeDocId('pet');
        const path = `pets/${newPetId}`;
        try {
          await setDoc(doc(db, 'pets', newPetId), {
            ownerId,
            name: trimmedName,
            species,
            breed: trimmedBreed,
            birthDate: birthDate || '2022-01-01',
            weightKg: parsedWeight,
            sex,
            microchip: microchip.trim().slice(0, 40),
            neutered,
            photoUrl: finalPhoto,
            emergencyContact: emergencyContact.trim().slice(0, 100),
            notes: notes.trim().slice(0, FIELD_LIMITS.NOTES_MAX),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, path);
        }
        onSaved?.(newPetId);
      }
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar el perfil.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label={editingPet ? 'Editar perfil de mascota' : 'Registrar nueva mascota'}
    >
      <div className="bg-white border border-slate-200 rounded-2xl max-w-xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
          <h2 className="text-lg font-semibold text-slate-900">
            {editingPet ? `Editar perfil · ${editingPet.name}` : 'Registrar nueva mascota'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar formulario"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:bg-slate-100"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
          {errorMsg ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {errorMsg}
            </div>
          ) : null}

          <div className="flex items-center gap-4">
            <SafeImage
              src={photoUrl}
              alt={name || 'Mascota'}
              className="w-16 h-16 rounded-2xl object-cover shrink-0 border border-slate-200"
              fallbackType="pet"
            />
            <div className="space-y-1.5">
              <label className="inline-flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700 hover:bg-slate-50 cursor-pointer transition-colors">
                <Upload className="w-4 h-4" />
                Subir foto de perfil
                <input type="file" accept="image/*" onChange={handlePhotoChange} className="sr-only" />
              </label>
              <p className="text-xs text-slate-500">Se ajusta automáticamente para celular y web.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Nombre *</label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.PET_NAME_MAX}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Luna"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Especie *</label>
              <select
                value={species}
                onChange={(e) => setSpecies(e.target.value as PetSpecies)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="Perro">Perro</option>
                <option value="Gato">Gato</option>
                <option value="Conejo">Conejo</option>
                <option value="Otro">Otro</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Raza o tipo *</label>
              <input
                type="text"
                required
                maxLength={FIELD_LIMITS.BREED_MAX}
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder="Ej. Criollo / Mestizo"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Sexo *</label>
              <select
                value={sex}
                onChange={(e) => setSex(e.target.value as PetSex)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-teal-700"
              >
                <option value="Hembra">Hembra</option>
                <option value="Macho">Macho</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Fecha aprox. de nacimiento *
              </label>
              <input
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Peso actual (kg) *</label>
              <input
                type="number"
                step="0.1"
                min="0.1"
                max="250"
                required={canEditWeight}
                disabled={!canEditWeight}
                readOnly={!canEditWeight}
                value={weightKg}
                onChange={(e) => {
                  if (!canEditWeight) return;
                  setWeightKg(e.target.value);
                }}
                className={`w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm tabular-nums focus:outline-none focus:ring-2 focus:ring-teal-700${!canEditWeight ? ' is-permission-locked' : ''}`}
              />
              {!canEditWeight ? (
                <ClinicalPermissionAlert
                  compact
                  title="Peso bloqueado para propietarios"
                  message="Solo las clínicas veterinarias autorizadas pueden registrar o actualizar el peso."
                />
              ) : null}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">Microchip (opcional)</label>
              <input
                type="text"
                maxLength={40}
                value={microchip}
                onChange={(e) => setMicrochip(e.target.value)}
                placeholder="Número de identificación"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Familiar / contacto de respaldo
              </label>
              <input
                type="text"
                maxLength={100}
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="Ej. Hermano Andrés · 310 555 0142"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
              />
            </div>
          </div>

          <label className="flex items-center gap-2.5 min-h-[44px] text-sm text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={neutered}
              onChange={(e) => setNeutered(e.target.checked)}
              className="w-4 h-4 accent-teal-700 rounded"
            />
            Esterilizado / castrado
          </label>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Notas de manejo o comportamiento en consulta
            </label>
            <textarea
              rows={2}
              maxLength={FIELD_LIMITS.NOTES_MAX}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej. Se estresa con ruidos fuertes; responde bien con premios."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-teal-700"
            />
          </div>

          <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 min-h-[44px] rounded-xl border border-slate-200 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 min-h-[44px] rounded-xl bg-teal-700 text-white text-sm font-semibold hover:bg-teal-800 disabled:opacity-60"
            >
              {saving ? 'Guardando...' : editingPet ? 'Guardar cambios' : 'Crear perfil'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
