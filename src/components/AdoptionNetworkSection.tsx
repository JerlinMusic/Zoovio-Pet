import React, { useEffect, useMemo, useRef, useState } from 'react';
import './adoption-network.css';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentSnapshot,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import {
  ArrowLeftRight,
  Building2,
  Camera,
  Check,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  PawPrint,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { db } from '../lib/firebase';
import {
  ADOPTION_PHOTO_TARGET_DATA_URL_LENGTH,
  buildAdoptionMailtoHref,
  buildWhatsappHref,
  canDisplayEmailContact,
  canDisplayWhatsappContact,
  filterAdoptionListings,
  MAX_ADOPTION_FILE_BYTES,
  MAX_ADOPTION_PHOTO_DATA_URL_LENGTH,
  MAX_ADOPTION_PHOTOS,
  promotePrimaryPhoto,
  resolveEffectiveAdoptionContacts,
  validateAdoptionDraft,
  validateAdoptionPhotoFile,
  validateAdoptionPrivateContact,
  type AdoptionListing,
  type AdoptionListingDraft,
  type AdoptionPrivateContact,
  type AdoptionPublisherType,
  type AdoptionStatus,
} from '../lib/adoptionNetwork';
import type { PetSex, PetSpecies } from '../types/zoovioPet';

interface AdoptionNetworkSectionProps {
  userUid: string;
  publisherType: AdoptionPublisherType;
  publisherName: string;
  clinicId?: string;
  clinicOwnerUid?: string;
  canPublish?: boolean;
  onContactByChat?: (listing: AdoptionListing) => Promise<{ ok: boolean; error?: string }>;
}

const SPECIES_OPTIONS: PetSpecies[] = ['Perro', 'Gato', 'Conejo', 'Otro'];
const SEX_OPTIONS: PetSex[] = ['Hembra', 'Macho', 'No especificado'];
const SIZE_OPTIONS: AdoptionListing['size'][] = ['Pequeño', 'Mediano', 'Grande', 'No especificado'];

const EMPTY_DRAFT: AdoptionListingDraft = {
  publisherType: 'owner',
  publisherName: '',
  petName: '',
  species: 'Perro',
  breed: '',
  ageText: '',
  sex: 'No especificado',
  size: 'No especificado',
  city: '',
  department: '',
  description: '',
  healthSummary: '',
  photoUrls: [],
  whatsappConsent: false,
  whatsappPhone: '',
  emailConsent: false,
  contactEmail: '',
};

const STATUS_LABELS: Record<AdoptionStatus, string> = {
  disponible: 'Disponible',
  en_proceso: 'En proceso de adopción',
  adoptada: 'Adoptada',
  retirada: 'Retirada',
};

async function compressAdoptionImage(file: File): Promise<string> {
  const fileCheck = validateAdoptionPhotoFile(file);
  if (!fileCheck.valid) {
    throw new Error(fileCheck.error || 'Archivo de imagen no válido.');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No fue posible leer la imagen seleccionada.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('No se pudo procesar la fotografía seleccionada.'));
    image.src = rawDataUrl;
  });

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Tu navegador no permite optimizar imágenes en este momento.');

  let maxDim = 800;
  let quality = 0.78;
  let output = '';

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const scale = Math.min(1, maxDim / Math.max(img.width, img.height, 1));
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    output = canvas.toDataURL('image/jpeg', quality);
    if (output.length <= ADOPTION_PHOTO_TARGET_DATA_URL_LENGTH - 4000) break;
    quality = Math.max(0.42, quality - 0.09);
    maxDim = Math.round(maxDim * 0.8);
  }

  if (output.length > MAX_ADOPTION_PHOTO_DATA_URL_LENGTH) {
    throw new Error('La fotografía es demasiado pesada tras optimizarla. Prueba con otra imagen.');
  }
  return output;
}

function mapListing(snapshot: QueryDocumentSnapshot<DocumentData>): AdoptionListing {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    publisherType: data.publisherType,
    publisherUid: data.publisherUid,
    clinicId: data.clinicId || '',
    clinicOwnerUid: data.clinicOwnerUid || '',
    publisherName: data.publisherName || 'Responsable',
    petName: data.petName || 'Mascota',
    species: data.species,
    breed: data.breed || '',
    ageText: data.ageText || '',
    sex: data.sex || 'No especificado',
    size: data.size || 'No especificado',
    city: data.city || '',
    department: data.department || '',
    description: data.description || '',
    healthSummary: data.healthSummary || '',
    photoUrls: Array.isArray(data.photoUrls) ? data.photoUrls.slice(0, MAX_ADOPTION_PHOTOS) : [],
    contactConsent: data.contactConsent === true,
    contactPhone: typeof data.contactPhone === 'string' ? data.contactPhone : '',
    contactMethod: data.contactMethod || 'none',
    externalContact: typeof data.externalContact === 'string' ? data.externalContact : '',
    status: data.status || 'disponible',
    createdAtIso: data.createdAtIso || '',
    updatedAtIso: data.updatedAtIso || '',
  };
}

function mapPrivateContact(snapshot: DocumentSnapshot<DocumentData>): AdoptionPrivateContact | null {
  if (!snapshot.exists()) return null;
  const data = snapshot.data();
  return {
    listingId: data.listingId || snapshot.id,
    publisherUid: data.publisherUid || '',
    clinicId: data.clinicId || '',
    clinicOwnerUid: data.clinicOwnerUid || '',
    whatsappConsent: data.whatsappConsent === true,
    whatsappPhone: typeof data.whatsappPhone === 'string' ? data.whatsappPhone : '',
    emailConsent: data.emailConsent === true,
    contactEmail: typeof data.contactEmail === 'string' ? data.contactEmail : '',
    createdAtIso: data.createdAtIso || '',
    updatedAtIso: data.updatedAtIso || '',
  };
}

function formatLocation(city: string, department: string): string {
  const parts = [city.trim(), department.trim()].filter(Boolean);
  return parts.join(', ');
}

function formatPublishedDate(iso: string): string {
  if (!iso) return '';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

export function AdoptionNetworkSection({
  userUid,
  publisherType,
  publisherName,
  clinicId = '',
  clinicOwnerUid = '',
  canPublish = true,
  onContactByChat,
}: AdoptionNetworkSectionProps) {
  const [listings, setListings] = useState<AdoptionListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState('');

  // Search & filters
  const [queryText, setQueryText] = useState('');
  const [species, setSpecies] = useState<PetSpecies | 'todas'>('todas');
  const [sizeFilter, setSizeFilter] = useState<AdoptionListing['size'] | 'todos'>('todos');
  const [cityFilter, setCityFilter] = useState('');

  // Publish form
  const [formOpen, setFormOpen] = useState(false);
  const [mobileStep, setMobileStep] = useState<1 | 2 | 3 | 4>(1);
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [dragActive, setDragActive] = useState(false);
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);
  const [draft, setDraft] = useState<AdoptionListingDraft>({
    ...EMPTY_DRAFT,
    publisherType,
    publisherName,
  });
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);

  // Detail modal state
  const [selectedListingId, setSelectedListingId] = useState<string>('');
  const [galleryIndex, setGalleryIndex] = useState(0);
  const [privateContact, setPrivateContact] = useState<AdoptionPrivateContact | null>(null);
  const [contactLoading, setContactLoading] = useState(false);
  const [chatOpening, setChatOpening] = useState(false);
  const [detailError, setDetailError] = useState('');

  // Edit private contact consent inside detail modal
  const [editingContacts, setEditingContacts] = useState(false);
  const [savingContacts, setSavingContacts] = useState(false);
  const [contactDraft, setContactDraft] = useState({
    whatsappConsent: false,
    whatsappPhone: '',
    emailConsent: false,
    contactEmail: '',
  });

  // In-app status confirmation modal (no window.confirm)
  const [confirmAction, setConfirmAction] = useState<{
    listing: AdoptionListing;
    targetStatus: 'adoptada' | 'retirada';
  } | null>(null);
  const [statusUpdating, setStatusUpdating] = useState(false);

  const selectedListing = useMemo(
    () => listings.find((item) => item.id === selectedListingId) || null,
    [listings, selectedListingId]
  );

  useEffect(() => {
    setDraft((current) => ({ ...current, publisherType, publisherName }));
  }, [publisherType, publisherName]);

  // Real-time catalog subscription (available & in_proceso only)
  useEffect(() => {
    setLoading(true);
    const activeQuery = query(
      collection(db, 'adoptionListings'),
      where('status', 'in', ['disponible', 'en_proceso']),
      limit(60)
    );
    return onSnapshot(
      activeQuery,
      (snapshot) => {
        setListings(snapshot.docs.map(mapListing));
        setLoading(false);
        setError('');
      },
      () => {
        setLoading(false);
        setError('No fue posible cargar las adopciones. Verifica tu sesión e inténtalo nuevamente.');
      }
    );
  }, [userUid, reloadNonce]);

  // Live subscription to separated private contact document for the open detail modal
  useEffect(() => {
    setPrivateContact(null);
    setEditingContacts(false);
    setDetailError('');
    setContactDraft({
      whatsappConsent: false,
      whatsappPhone: '',
      emailConsent: false,
      contactEmail: '',
    });
    if (!selectedListing) {
      setContactLoading(false);
      return;
    }
    const targetId = selectedListing.id;
    let active = true;
    setContactLoading(true);
    const contactRef = doc(db, 'adoptionPrivateContacts', targetId);
    const unsub = onSnapshot(
      contactRef,
      (snap) => {
        if (!active) return;
        const mapped = mapPrivateContact(snap);
        if (mapped && mapped.listingId !== targetId) return;
        setPrivateContact(mapped);
        setContactDraft({
          whatsappConsent: mapped?.whatsappConsent === true,
          whatsappPhone: mapped?.whatsappConsent ? mapped.whatsappPhone : '',
          emailConsent: mapped?.emailConsent === true,
          contactEmail: mapped?.emailConsent ? mapped.contactEmail : '',
        });
        setContactLoading(false);
      },
      () => {
        if (!active) return;
        setPrivateContact(null);
        setContactLoading(false);
      }
    );
    return () => {
      active = false;
      unsub();
    };
  }, [selectedListing?.id]);

  // Keyboard Escape handling for modals
  useEffect(() => {
    if (!selectedListing && !confirmAction && !formOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      if (confirmAction) {
        if (!statusUpdating) setConfirmAction(null);
      } else if (selectedListing) {
        setSelectedListingId('');
      } else if (formOpen && !saving) {
        setFormOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedListing, confirmAction, formOpen, saving, statusUpdating]);

  // Lock background scroll while publish dialog is open
  useEffect(() => {
    if (!formOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [formOpen]);

  const visibleListings = useMemo(
    () => filterAdoptionListings(listings, { query: queryText, species, size: sizeFilter, city: cityFilter }),
    [listings, queryText, species, sizeFilter, cityFilter]
  );

  const availableCount = useMemo(
    () => listings.filter((item) => item.status === 'disponible').length,
    [listings]
  );
  const inProcessCount = useMemo(
    () => listings.filter((item) => item.status === 'en_proceso').length,
    [listings]
  );
  const hasFilters = Boolean(queryText.trim() || cityFilter.trim() || species !== 'todas' || sizeFilter !== 'todos');

  const updateDraft = <K extends keyof AdoptionListingDraft>(key: K, value: AdoptionListingDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const handleAddPhotos = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    const remainingSlots = MAX_ADOPTION_PHOTOS - draft.photoUrls.length;
    if (remainingSlots <= 0) {
      setPhotoError(`Ya cargaste el máximo de ${MAX_ADOPTION_PHOTOS} fotografías.`);
      return;
    }
    setUploadingPhotos(true);
    setPhotoError('');
    try {
      const selected = Array.from(fileList).slice(0, remainingSlots);
      const uploaded: string[] = [];
      for (const file of selected) {
        uploaded.push(await compressAdoptionImage(file));
      }
      setDraft((current) => ({
        ...current,
        photoUrls: [...current.photoUrls, ...uploaded].slice(0, MAX_ADOPTION_PHOTOS),
      }));
      if (fileList.length > remainingSlots) {
        setPhotoError(`Se agregaron ${remainingSlots} foto(s) para respetar el límite de ${MAX_ADOPTION_PHOTOS}.`);
      }
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudieron procesar las fotografías.');
    } finally {
      setUploadingPhotos(false);
      if (photoInputRef.current) photoInputRef.current.value = '';
    }
  };

  const handleReplacePhoto = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0 || replaceIndex === null) return;
    setUploadingPhotos(true);
    setPhotoError('');
    try {
      const dataUrl = await compressAdoptionImage(fileList[0]);
      const targetIndex = replaceIndex;
      setDraft((current) => ({
        ...current,
        photoUrls: current.photoUrls.map((url, idx) => (idx === targetIndex ? dataUrl : url)),
      }));
    } catch (err) {
      setPhotoError(err instanceof Error ? err.message : 'No se pudo reemplazar la fotografía.');
    } finally {
      setUploadingPhotos(false);
      setReplaceIndex(null);
      if (replaceInputRef.current) replaceInputRef.current.value = '';
    }
  };

  const triggerReplace = (index: number) => {
    setReplaceIndex(index);
    replaceInputRef.current?.click();
  };

  const handleMakePrimary = (index: number) => {
    setDraft((current) => ({
      ...current,
      photoUrls: promotePrimaryPhoto(current.photoUrls, index),
    }));
  };

  const handleRemovePhoto = (index: number) => {
    setDraft((current) => ({
      ...current,
      photoUrls: current.photoUrls.filter((_, idx) => idx !== index),
    }));
    setPhotoError('');
  };

  const handlePublish = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setFeedback('');

    const prepared: AdoptionListingDraft = {
      ...draft,
      publisherType,
      publisherName: publisherName.trim() || 'Responsable',
      petName: draft.petName.trim(),
      breed: draft.breed.trim(),
      ageText: draft.ageText.trim(),
      city: draft.city.trim(),
      department: draft.department.trim(),
      description: draft.description.trim(),
      healthSummary: draft.healthSummary.trim(),
      photoUrls: draft.photoUrls.filter(Boolean).slice(0, MAX_ADOPTION_PHOTOS),
      whatsappPhone: draft.whatsappConsent ? draft.whatsappPhone.trim() : '',
      contactEmail: draft.emailConsent ? draft.contactEmail.trim() : '',
    };

    const validation = validateAdoptionDraft(prepared);
    if (!validation.valid) {
      setError(validation.error || 'Revisa los datos del formulario antes de publicar.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();
      const targetClinicId = publisherType === 'clinic' ? clinicId : '';
      const targetClinicOwnerUid = publisherType === 'clinic' ? clinicOwnerUid : '';

      // Atomic commit: public adoption listing (NO personal contact fields) + optional private contact doc
      const batch = writeBatch(db);
      const listingRef = doc(collection(db, 'adoptionListings'));
      batch.set(listingRef, {
        publisherType,
        publisherUid: userUid,
        clinicId: targetClinicId,
        clinicOwnerUid: targetClinicOwnerUid,
        publisherName: prepared.publisherName,
        petName: prepared.petName,
        species: prepared.species,
        breed: prepared.breed,
        ageText: prepared.ageText,
        sex: prepared.sex,
        size: prepared.size,
        city: prepared.city,
        department: prepared.department,
        description: prepared.description,
        healthSummary: prepared.healthSummary,
        photoUrls: prepared.photoUrls,
        status: 'disponible',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (prepared.whatsappConsent || prepared.emailConsent) {
        batch.set(doc(db, 'adoptionPrivateContacts', listingRef.id), {
          listingId: listingRef.id,
          publisherUid: userUid,
          clinicId: targetClinicId,
          clinicOwnerUid: targetClinicOwnerUid,
          whatsappConsent: prepared.whatsappConsent,
          whatsappPhone: prepared.whatsappConsent ? prepared.whatsappPhone : '',
          emailConsent: prepared.emailConsent,
          contactEmail: prepared.emailConsent ? prepared.contactEmail : '',
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      setDraft({ ...EMPTY_DRAFT, publisherType, publisherName });
      setPhotoError('');
      setFormOpen(false);
      setFeedback(`¡Listo! ${prepared.petName} ya aparece en Zoovio Adopta.`);
    } catch {
      setError('No se pudo publicar la mascota. Verifica tu sesión e inténtalo nuevamente.');
    } finally {
      setSaving(false);
    }
  };

  const isPublisherOf = (listing: AdoptionListing) =>
    listing.publisherUid === userUid
    || (listing.publisherType === 'clinic' && Boolean(clinicOwnerUid) && listing.clinicOwnerUid === clinicOwnerUid);

  const handleSavePrivateContacts = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedListing) return;
    setDetailError('');

    const payload = {
      whatsappConsent: contactDraft.whatsappConsent,
      whatsappPhone: contactDraft.whatsappConsent ? contactDraft.whatsappPhone.trim() : '',
      emailConsent: contactDraft.emailConsent,
      contactEmail: contactDraft.emailConsent ? contactDraft.contactEmail.trim() : '',
    };
    const check = validateAdoptionPrivateContact(payload);
    if (!check.valid) {
      setDetailError(check.error || 'Revisa los canales de contacto antes de guardar.');
      return;
    }

    setSavingContacts(true);
    try {
      const nowIso = new Date().toISOString();
      const contactRef = doc(db, 'adoptionPrivateContacts', selectedListing.id);
      if (privateContact) {
        await updateDoc(contactRef, {
          ...payload,
          updatedAtIso: nowIso,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(contactRef, {
          listingId: selectedListing.id,
          publisherUid: selectedListing.publisherUid,
          clinicId: selectedListing.clinicId || '',
          clinicOwnerUid: selectedListing.clinicOwnerUid || '',
          ...payload,
          createdAtIso: nowIso,
          updatedAtIso: nowIso,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }
      setEditingContacts(false);
      setFeedback('Preferencias de contacto y consentimiento actualizadas.');
    } catch {
      setDetailError('No fue posible actualizar los datos de contacto. Verifica tus permisos.');
    } finally {
      setSavingContacts(false);
    }
  };

  const handleChangeStatus = async (listing: AdoptionListing, targetStatus: 'en_proceso' | 'adoptada' | 'retirada') => {
    setStatusUpdating(true);
    setDetailError('');
    try {
      await updateDoc(doc(db, 'adoptionListings', listing.id), {
        status: targetStatus,
        updatedAtIso: new Date().toISOString(),
        updatedAt: serverTimestamp(),
      });
      setConfirmAction(null);
      if (targetStatus === 'adoptada' || targetStatus === 'retirada') {
        setSelectedListingId('');
      }
      setFeedback(
        targetStatus === 'adoptada'
          ? `${listing.petName} fue marcada como adoptada y ya no aparece en el catálogo disponible.`
          : targetStatus === 'retirada'
            ? `La publicación de ${listing.petName} fue retirada del catálogo.`
            : `${listing.petName} ahora aparece en proceso de adopción.`
      );
    } catch {
      setDetailError('No se pudo actualizar el estado de la publicación.');
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleOpenDetail = (listing: AdoptionListing) => {
    setSelectedListingId(listing.id);
    setGalleryIndex(0);
    setEditingContacts(false);
    setDetailError('');
  };

  const handleStartChat = async (listing: AdoptionListing) => {
    if (!onContactByChat) {
      setDetailError('El chat interno no está disponible en esta vista.');
      return;
    }
    setChatOpening(true);
    setDetailError('');
    try {
      const result = await onContactByChat(listing);
      if (result.ok) {
        setSelectedListingId('');
      } else {
        setDetailError(result.error || 'No fue posible abrir el chat interno.');
      }
    } finally {
      setChatOpening(false);
    }
  };

  const effectiveContacts = selectedListing
    ? resolveEffectiveAdoptionContacts(selectedListing, privateContact)
    : { whatsappPhone: '', contactEmail: '', legacyPhoneOnly: '' };

  const showWhatsappButton = Boolean(
    selectedListing && (canDisplayWhatsappContact(privateContact) || effectiveContacts.whatsappPhone)
  );
  const showEmailButton = Boolean(
    selectedListing && (canDisplayEmailContact(privateContact) || effectiveContacts.contactEmail)
  );
  const activePhotos = selectedListing?.photoUrls || [];
  const safeGalleryIndex = activePhotos.length > 0 ? Math.min(galleryIndex, activePhotos.length - 1) : 0;
  const maxMbLabel = Math.round(MAX_ADOPTION_FILE_BYTES / (1024 * 1024));

  return (
    <section className="za-shell" aria-labelledby="zaHeading">
      <header className="za-header">
        <div className="za-header-copy">
          <h1 id="zaHeading">Zoovio Adopta</h1>
          <p className="za-subtitle">Cada mascota merece encontrar un hogar</p>
          {!loading && !error ? (
            <p className="za-summary" aria-live="polite">
              <span>{availableCount} {availableCount === 1 ? 'disponible' : 'disponibles'}</span>
              <span aria-hidden="true">·</span>
              <span>{inProcessCount} en proceso</span>
            </p>
          ) : null}
        </div>
        {canPublish ? (
          <button
            type="button"
            className="za-btn-primary"
            aria-expanded={formOpen}
            onClick={() => {
              setFormOpen((open) => {
                if (!open) setMobileStep(1);
                return !open;
              });
              setError('');
              setFeedback('');
            }}
          >
            {formOpen ? <X size={17} aria-hidden="true" /> : <Plus size={17} aria-hidden="true" />}
            <span>{formOpen ? 'Cerrar formulario' : 'Publicar mascota'}</span>
          </button>
        ) : null}
      </header>

      {error && !formOpen ? (
        <div className="za-notice za-notice-error" role="alert">
          <span>{error}</span>
          <button
            type="button"
            className="za-notice-action"
            onClick={() => {
              setError('');
              setReloadNonce((n) => n + 1);
            }}
          >
            <RefreshCw size={14} aria-hidden="true" />
            Reintentar
          </button>
        </div>
      ) : null}

      {feedback ? (
        <div className="za-notice za-notice-success" role="status">
          <Check size={16} aria-hidden="true" />
          <span>{feedback}</span>
          <button
            type="button"
            className="za-icon-dismiss"
            aria-label="Cerrar aviso"
            onClick={() => setFeedback('')}
          >
            <X size={15} aria-hidden="true" />
          </button>
        </div>
      ) : null}

      {formOpen && canPublish ? (
        <div
          className="za-modal-backdrop za-publish-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="zaPublishModalTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <form
            className="za-publish-modal"
            data-mobile-step={mobileStep}
            onSubmit={handlePublish}
            noValidate
            aria-label="Formulario para publicar mascota en adopción"
          >
            <div className="za-publish-header">
              <div className="za-publish-header-lead">
                <span className="za-publish-emblem" aria-hidden="true">
                  <PawPrint size={20} />
                </span>
                <div className="za-form-intro">
                  <h2 id="zaPublishModalTitle">Publicar mascota en adopción</h2>
                  <p>Comparte los datos esenciales y fotos reales. El chat interno queda activo sin exponer tus datos personales.</p>
                </div>
              </div>
              <button
                type="button"
                className="za-publish-close"
                aria-label="Cerrar formulario"
                disabled={saving}
                onClick={() => setFormOpen(false)}
              >
                <X size={19} aria-hidden="true" />
              </button>
            </div>

            <nav className="za-mobile-stepper" aria-label="Pasos para publicar mascota">
              {([
                { step: 1, label: 'Datos' },
                { step: 2, label: 'Fotos' },
                { step: 3, label: 'Lugar' },
                { step: 4, label: 'Contacto' },
              ] as const).map(({ step, label }) => (
                <button
                  key={step}
                  type="button"
                  className={`za-mobile-step-btn${mobileStep === step ? ' is-active' : mobileStep > step ? ' is-done' : ''}`}
                  aria-current={mobileStep === step ? 'step' : undefined}
                  onClick={() => setMobileStep(step)}
                >
                  <span>{step}. {label}</span>
                </button>
              ))}
            </nav>

            <div className="za-publish-body">
              {error ? (
                <div className="za-notice za-notice-error" role="alert">
                  <span>{error}</span>
                  <button
                    type="button"
                    className="za-icon-dismiss"
                    aria-label="Cerrar error"
                    onClick={() => setError('')}
                  >
                    <X size={15} aria-hidden="true" />
                  </button>
                </div>
              ) : null}

              <fieldset className="za-fieldset za-form-section" data-step="1">
                <legend className="za-legend">
                  <span className="za-legend-icon" aria-hidden="true"><PawPrint size={15} /></span>
                  <span>A. Información de la mascota</span>
                </legend>
                <div className="za-grid-2">
                  <label className="za-field">
                    <span>Nombre *</span>
                    <input
                      type="text"
                      required
                      maxLength={80}
                      value={draft.petName}
                      onChange={(e) => updateDraft('petName', e.target.value)}
                      placeholder="Ej. Luna"
                    />
                  </label>
                  <label className="za-field">
                    <span>Especie *</span>
                    <select
                      value={draft.species}
                      onChange={(e) => updateDraft('species', e.target.value as PetSpecies)}
                    >
                      {SPECIES_OPTIONS.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                  <label className="za-field">
                    <span>Raza</span>
                    <input
                      type="text"
                      maxLength={80}
                      value={draft.breed}
                      onChange={(e) => updateDraft('breed', e.target.value)}
                      placeholder="Ej. Criolla, Mestizo"
                    />
                  </label>
                  <label className="za-field">
                    <span>Edad aproximada</span>
                    <input
                      type="text"
                      maxLength={40}
                      value={draft.ageText}
                      onChange={(e) => updateDraft('ageText', e.target.value)}
                      placeholder="Ej. 8 meses, 2 años"
                    />
                  </label>
                  <label className="za-field">
                    <span>Sexo</span>
                    <select
                      value={draft.sex}
                      onChange={(e) => updateDraft('sex', e.target.value as PetSex)}
                    >
                      {SEX_OPTIONS.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                  <label className="za-field">
                    <span>Tamaño</span>
                    <select
                      value={draft.size}
                      onChange={(e) => updateDraft('size', e.target.value as AdoptionListing['size'])}
                    >
                      {SIZE_OPTIONS.map((option) => (
                        <option key={option} value={option}>{option}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label className="za-field">
                  <div className="za-field-label-row">
                    <span>Descripción *</span>
                    <span className="za-char-count">{draft.description.length} / 1200</span>
                  </div>
                  <textarea
                    rows={4}
                    required
                    minLength={20}
                    maxLength={1200}
                    value={draft.description}
                    onChange={(e) => updateDraft('description', e.target.value)}
                    placeholder="Cuenta su carácter, convivencia con personas u otras mascotas y qué tipo de hogar busca."
                  />
                </label>
                <label className="za-field">
                  <span>Información de salud conocida (opcional)</span>
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={draft.healthSummary}
                    onChange={(e) => updateDraft('healthSummary', e.target.value)}
                    placeholder="Ej. Vacunas al día, esterilizada, desparasitada. No incluyas historia clínica privada."
                  />
                </label>
              </fieldset>

              <fieldset className="za-fieldset za-form-section" data-step="2">
                <legend className="za-legend">
                  <span className="za-legend-icon" aria-hidden="true"><Camera size={15} /></span>
                  <span>B. Fotografías ({draft.photoUrls.length} / {MAX_ADOPTION_PHOTOS})</span>
                </legend>
                <p className="za-fieldset-hint">
                  Carga hasta {MAX_ADOPTION_PHOTOS} imágenes desde tu dispositivo (JPEG, PNG o WebP, máximo {maxMbLabel} MB cada una). Se optimizan automáticamente. La primera foto será la principal.
                </p>
                <input
                  ref={photoInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  multiple
                  className="za-sr-only"
                  aria-label="Cargar fotografías de la mascota"
                  onChange={(e) => void handleAddPhotos(e.target.files)}
                />
                <input
                  ref={replaceInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="za-sr-only"
                  aria-label="Reemplazar fotografía"
                  onChange={(e) => void handleReplacePhoto(e.target.files)}
                />

                <div className="za-photo-grid">
                  {draft.photoUrls.map((url, idx) => (
                    <div key={`photo-${idx}`} className="za-photo-tile">
                      <img
                        src={url}
                        alt={`Fotografía ${idx + 1} de ${draft.petName || 'la mascota'}`}
                        referrerPolicy="no-referrer"
                      />
                      {idx === 0 ? (
                        <span className="za-photo-primary-label">Principal</span>
                      ) : null}
                      <div className="za-photo-actions">
                        {idx > 0 ? (
                          <button
                            type="button"
                            className="za-photo-action-btn"
                            aria-label={`Definir fotografía ${idx + 1} como principal`}
                            title="Definir como principal"
                            onClick={() => handleMakePrimary(idx)}
                          >
                            <Star size={14} aria-hidden="true" />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="za-photo-action-btn"
                          aria-label={`Reemplazar fotografía ${idx + 1}`}
                          title="Reemplazar"
                          onClick={() => triggerReplace(idx)}
                        >
                          <ArrowLeftRight size={14} aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          className="za-photo-action-btn za-photo-action-danger"
                          aria-label={`Eliminar fotografía ${idx + 1}`}
                          title="Eliminar"
                          onClick={() => handleRemovePhoto(idx)}
                        >
                          <Trash2 size={14} aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  ))}

                  {draft.photoUrls.length < MAX_ADOPTION_PHOTOS ? (
                    <button
                      type="button"
                      className={`za-photo-dropzone ${dragActive ? 'is-active' : ''}`}
                      disabled={uploadingPhotos}
                      onClick={() => photoInputRef.current?.click()}
                      onDragOver={(e) => {
                        e.preventDefault();
                        setDragActive(true);
                      }}
                      onDragLeave={() => setDragActive(false)}
                      onDrop={(e) => {
                        e.preventDefault();
                        setDragActive(false);
                        void handleAddPhotos(e.dataTransfer.files);
                      }}
                    >
                      {uploadingPhotos ? (
                        <>
                          <Loader2 size={22} className="za-spin" aria-hidden="true" />
                          <span>Optimizando...</span>
                        </>
                      ) : (
                        <>
                          <span className="za-photo-dropzone-icon" aria-hidden="true">
                            <ImagePlus size={20} />
                          </span>
                          <span>Agregar foto</span>
                          <small>Arrastra o haz clic · Máx. {maxMbLabel} MB</small>
                        </>
                      )}
                    </button>
                  ) : null}
                </div>

                {photoError ? (
                  <p className="za-inline-error" role="alert">{photoError}</p>
                ) : null}
              </fieldset>

              <fieldset className="za-fieldset za-form-section" data-step="3">
                <legend className="za-legend">
                  <span className="za-legend-icon" aria-hidden="true"><MapPin size={15} /></span>
                  <span>C. Ubicación</span>
                </legend>
                <p className="za-fieldset-hint">Solo indica el departamento y la ciudad. No incluyas direcciones residenciales particulares.</p>
                <div className="za-grid-2">
                  <label className="za-field">
                    <span>Departamento</span>
                    <input
                      type="text"
                      maxLength={100}
                      value={draft.department}
                      onChange={(e) => updateDraft('department', e.target.value)}
                      placeholder="Ej. Cundinamarca"
                    />
                  </label>
                  <label className="za-field">
                    <span>Ciudad *</span>
                    <input
                      type="text"
                      required
                      maxLength={100}
                      value={draft.city}
                      onChange={(e) => updateDraft('city', e.target.value)}
                      placeholder="Ej. Bogotá"
                    />
                  </label>
                </div>
              </fieldset>

              <fieldset className="za-fieldset za-form-section" data-step="4">
                <legend className="za-legend">
                  <span className="za-legend-icon" aria-hidden="true"><MessageCircle size={15} /></span>
                  <span>D. Opciones de contacto</span>
                </legend>
                <div className="za-contact-card is-default">
                  <div className="za-contact-channel-head">
                    <span className="za-contact-icon-box" aria-hidden="true">
                      <MessageCircle size={18} />
                    </span>
                    <div>
                      <strong>Chat interno de Zoovio PET</strong>
                      <p>Canal principal activo por defecto. No requiere compartir tu teléfono ni tu correo y tus respuestas llegan a tu bandeja habitual.</p>
                    </div>
                  </div>
                </div>

                <div className={`za-contact-card ${draft.whatsappConsent ? 'is-enabled' : ''}`}>
                  <label className="za-checkbox">
                    <input
                      type="checkbox"
                      checked={draft.whatsappConsent}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setDraft((current) => ({
                          ...current,
                          whatsappConsent: checked,
                          whatsappPhone: checked ? current.whatsappPhone : '',
                        }));
                      }}
                    />
                    <span>Autorizo publicar mi teléfono para recibir consultas sobre esta adopción.</span>
                  </label>
                  {draft.whatsappConsent ? (
                    <label className="za-field za-field-compact">
                      <span>Teléfono / WhatsApp</span>
                      <input
                        type="tel"
                        inputMode="tel"
                        maxLength={40}
                        value={draft.whatsappPhone}
                        onChange={(e) => updateDraft('whatsappPhone', e.target.value)}
                        placeholder="Ej. +57 300 123 4567"
                      />
                    </label>
                  ) : (
                    <p className="za-contact-note">Tu teléfono no se mostrará. Podrás habilitarlo solo si decides compartirlo.</p>
                  )}
                </div>

                <div className={`za-contact-card ${draft.emailConsent ? 'is-enabled' : ''}`}>
                  <label className="za-checkbox">
                    <input
                      type="checkbox"
                      checked={draft.emailConsent}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setDraft((current) => ({
                          ...current,
                          emailConsent: checked,
                          contactEmail: checked ? current.contactEmail : '',
                        }));
                      }}
                    />
                    <span>Autorizo publicar mi correo electrónico para recibir consultas sobre esta adopción.</span>
                  </label>
                  {draft.emailConsent ? (
                    <label className="za-field za-field-compact">
                      <span>Correo electrónico</span>
                      <input
                        type="email"
                        inputMode="email"
                        maxLength={160}
                        value={draft.contactEmail}
                        onChange={(e) => updateDraft('contactEmail', e.target.value)}
                        placeholder="Ej. adopciones@correo.com"
                      />
                    </label>
                  ) : (
                    <p className="za-contact-note">Tu correo no se mostrará. Puedes compartirlo voluntariamente solo para esta publicación.</p>
                  )}
                </div>

                <p className="za-privacy-note">
                  <ShieldCheck size={15} aria-hidden="true" />
                  <span>Tus datos opcionales de WhatsApp y correo se almacenan por separado del catálogo público y puedes revocar su consentimiento en cualquier momento.</span>
                </p>
              </fieldset>
            </div>

            <div className="za-publish-footer">
              <div className="za-mobile-step-nav">
                <button
                  type="button"
                  className="za-btn-ghost"
                  disabled={saving}
                  onClick={() => {
                    if (mobileStep === 1) {
                      setFormOpen(false);
                    } else {
                      setMobileStep((prev) => (prev - 1) as 1 | 2 | 3 | 4);
                    }
                  }}
                >
                  {mobileStep === 1 ? 'Cancelar' : 'Anterior'}
                </button>
                {mobileStep < 4 ? (
                  <button
                    type="button"
                    className="za-btn-primary"
                    disabled={saving || uploadingPhotos}
                    onClick={() => setMobileStep((prev) => (prev + 1) as 1 | 2 | 3 | 4)}
                  >
                    <span>Siguiente</span>
                  </button>
                ) : (
                  <button
                    type="submit"
                    className="za-btn-primary"
                    disabled={saving || uploadingPhotos}
                  >
                    {saving ? (
                      <>
                        <Loader2 size={16} className="za-spin" aria-hidden="true" />
                        <span>Publicando...</span>
                      </>
                    ) : (
                      <span>Publicar en Zoovio Adopta</span>
                    )}
                  </button>
                )}
              </div>
              <button
                type="button"
                className="za-btn-ghost za-desktop-only-action"
                disabled={saving}
                onClick={() => setFormOpen(false)}
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="za-btn-primary za-desktop-only-action"
                disabled={saving || uploadingPhotos}
              >
                {saving ? (
                  <>
                    <Loader2 size={16} className="za-spin" aria-hidden="true" />
                    <span>Publicando...</span>
                  </>
                ) : (
                  <span>Publicar en Zoovio Adopta</span>
                )}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="za-toolbar" role="search" aria-label="Filtrar mascotas en adopción">
        <div className="za-search-box">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            aria-label="Buscar por nombre, raza o ciudad"
            value={queryText}
            onChange={(e) => setQueryText(e.target.value)}
            placeholder="Buscar por nombre, raza o ciudad"
          />
        </div>
        <select
          className="za-filter-select"
          aria-label="Filtrar por especie"
          value={species}
          onChange={(e) => setSpecies(e.target.value as PetSpecies | 'todas')}
        >
          <option value="todas">Todas las especies</option>
          {SPECIES_OPTIONS.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        <select
          className="za-filter-select"
          aria-label="Filtrar por tamaño"
          value={sizeFilter}
          onChange={(e) => setSizeFilter(e.target.value as AdoptionListing['size'] | 'todos')}
        >
          <option value="todos">Todos los tamaños</option>
          {SIZE_OPTIONS.map((option) => (
            <option key={option} value={option}>{option}</option>
          ))}
        </select>
        <input
          type="text"
          className="za-filter-city"
          aria-label="Filtrar por ubicación"
          value={cityFilter}
          onChange={(e) => setCityFilter(e.target.value)}
          placeholder="Ciudad o departamento"
        />
        {hasFilters ? (
          <button
            type="button"
            className="za-filter-clear"
            onClick={() => {
              setQueryText('');
              setSpecies('todas');
              setSizeFilter('todos');
              setCityFilter('');
            }}
          >
            Limpiar
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="za-grid" aria-busy="true" aria-label="Cargando mascotas en adopción">
          {[1, 2, 3].map((item) => (
            <div key={item} className="za-card za-skeleton">
              <div className="za-skeleton-media" />
              <div className="za-card-body">
                <div className="za-skeleton-line za-skeleton-w-50" />
                <div className="za-skeleton-line za-skeleton-w-80" />
                <div className="za-skeleton-line za-skeleton-w-40" />
              </div>
            </div>
          ))}
        </div>
      ) : visibleListings.length === 0 ? (
        <div className="za-empty">
          <div className="za-empty-icon" aria-hidden="true">
            <PawPrint size={26} />
          </div>
          <h3>{hasFilters ? 'No encontramos mascotas con estos filtros' : 'Aún no hay mascotas publicadas'}</h3>
          <p>
            {hasFilters
              ? 'Prueba limpiando los filtros o buscando en otra ciudad.'
              : 'Cuando un propietario o clínica publique una mascota disponible aparecerá aquí al instante.'}
          </p>
          {hasFilters ? (
            <button
              type="button"
              className="za-btn-ghost"
              onClick={() => {
                setQueryText('');
                setSpecies('todas');
                setSizeFilter('todos');
                setCityFilter('');
              }}
            >
              Ver todas
            </button>
          ) : null}
        </div>
      ) : (
        <div className="za-grid">
          {visibleListings.map((item) => {
            const cover = item.photoUrls[0];
            const locationLabel = formatLocation(item.city, item.department);
            const publisherKind = item.publisherType === 'clinic' ? 'Clínica' : 'Propietario';
            const metaLine = [item.species, item.breed, item.ageText].filter(Boolean).join(' · ');

            return (
              <article key={item.id} className="za-card">
                <button
                  type="button"
                  className="za-card-trigger"
                  onClick={() => handleOpenDetail(item)}
                  aria-label={`Ver ficha de ${item.petName}`}
                >
                  <div className="za-card-media">
                    {cover ? (
                      <img
                        src={cover}
                        alt={`Fotografía de ${item.petName}`}
                        loading="lazy"
                        decoding="async"
                        referrerPolicy="no-referrer"
                      />
                    ) : (
                      <div className="za-media-fallback" aria-hidden="true">
                        <Camera size={28} />
                        <span>Sin fotografía</span>
                      </div>
                    )}
                    {item.photoUrls.length > 1 ? (
                      <span className="za-photo-count" aria-label={`${item.photoUrls.length} fotografías`}>
                        1 / {item.photoUrls.length}
                      </span>
                    ) : null}
                  </div>
                  <div className="za-card-body">
                    <div className="za-card-topline">
                      <span className={`za-status-text is-${item.status}`}>
                        {STATUS_LABELS[item.status]}
                      </span>
                      <span className="za-publisher-kind">
                        {publisherKind}
                      </span>
                    </div>
                    <h3 className="za-card-name">{item.petName}</h3>
                    <p className="za-card-meta">{metaLine}</p>
                    <p className="za-card-location">
                      <MapPin size={14} aria-hidden="true" />
                      <span>{locationLabel}</span>
                    </p>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}

      {selectedListing ? (
        <div
          className="za-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="zaDetailTitle"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSelectedListingId('');
          }}
        >
          <div className="za-modal">
            <button
              type="button"
              className="za-modal-close"
              aria-label="Cerrar ficha"
              onClick={() => setSelectedListingId('')}
            >
              <X size={20} aria-hidden="true" />
            </button>

            <div className="za-detail-layout">
              <div className="za-gallery">
                <div className="za-gallery-stage">
                  {activePhotos[safeGalleryIndex] ? (
                    <img
                      src={activePhotos[safeGalleryIndex]}
                      alt={`Fotografía ${safeGalleryIndex + 1} de ${selectedListing.petName}`}
                      referrerPolicy="no-referrer"
                    />
                  ) : (
                    <div className="za-media-fallback" aria-hidden="true">
                      <Camera size={36} />
                      <span>Sin fotografía disponible</span>
                    </div>
                  )}
                  {activePhotos.length > 1 ? (
                    <>
                      <button
                        type="button"
                        className="za-gallery-nav za-gallery-prev"
                        aria-label="Fotografía anterior"
                        onClick={() => setGalleryIndex((i) => (i - 1 + activePhotos.length) % activePhotos.length)}
                      >
                        <ChevronLeft size={20} aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        className="za-gallery-nav za-gallery-next"
                        aria-label="Siguiente fotografía"
                        onClick={() => setGalleryIndex((i) => (i + 1) % activePhotos.length)}
                      >
                        <ChevronRight size={20} aria-hidden="true" />
                      </button>
                    </>
                  ) : null}
                </div>
                {activePhotos.length > 1 ? (
                  <div className="za-gallery-thumbs">
                    {activePhotos.map((url, idx) => (
                      <button
                        key={`thumb-${idx}`}
                        type="button"
                        className={`za-gallery-thumb ${idx === safeGalleryIndex ? 'is-active' : ''}`}
                        aria-label={`Ver fotografía ${idx + 1}`}
                        onClick={() => setGalleryIndex(idx)}
                      >
                        <img src={url} alt="" referrerPolicy="no-referrer" />
                      </button>
                    ))}
                  </div>
                ) : null}
              </div>

              <div className="za-detail-info">
                <div className="za-card-topline">
                  <span className={`za-status-text is-${selectedListing.status}`}>
                    {STATUS_LABELS[selectedListing.status]}
                  </span>
                  {selectedListing.createdAtIso ? (
                    <span className="za-detail-date">{formatPublishedDate(selectedListing.createdAtIso)}</span>
                  ) : null}
                </div>

                <h2 id="zaDetailTitle" className="za-detail-title">{selectedListing.petName}</h2>

                <dl className="za-facts">
                  <div><dt>Especie</dt><dd>{selectedListing.species}</dd></div>
                  {selectedListing.breed ? <div><dt>Raza</dt><dd>{selectedListing.breed}</dd></div> : null}
                  {selectedListing.ageText ? <div><dt>Edad</dt><dd>{selectedListing.ageText}</dd></div> : null}
                  <div><dt>Sexo</dt><dd>{selectedListing.sex}</dd></div>
                  <div><dt>Tamaño</dt><dd>{selectedListing.size}</dd></div>
                  <div><dt>Ubicación</dt><dd>{formatLocation(selectedListing.city, selectedListing.department)}</dd></div>
                </dl>

                <div className="za-detail-section">
                  <h3>Acerca de {selectedListing.petName}</h3>
                  <p>{selectedListing.description}</p>
                </div>

                {selectedListing.healthSummary ? (
                  <div className="za-detail-section za-health-block">
                    <h3>Información de salud</h3>
                    <p>{selectedListing.healthSummary}</p>
                  </div>
                ) : null}

                <div className="za-detail-section za-publisher-block">
                  {selectedListing.publisherType === 'clinic' ? (
                    <Building2 size={18} aria-hidden="true" />
                  ) : (
                    <User size={18} aria-hidden="true" />
                  )}
                  <div>
                    <strong>{selectedListing.publisherName}</strong>
                    <span>{selectedListing.publisherType === 'clinic' ? 'Clínica veterinaria verificada' : 'Propietario en Zoovio PET'}</span>
                  </div>
                </div>

                {detailError ? (
                  <p className="za-inline-error" role="alert">{detailError}</p>
                ) : null}

                <div className="za-contact-actions">
                  <button
                    type="button"
                    className="za-btn-primary za-btn-full"
                    disabled={chatOpening}
                    onClick={() => void handleStartChat(selectedListing)}
                  >
                    {chatOpening ? (
                      <>
                        <Loader2 size={17} className="za-spin" aria-hidden="true" />
                        <span>Abriendo chat...</span>
                      </>
                    ) : (
                      <>
                        <MessageCircle size={17} aria-hidden="true" />
                        <span>{isPublisherOf(selectedListing) ? 'Abrir bandeja de chat' : 'Contactar por chat'}</span>
                      </>
                    )}
                  </button>

                  {!contactLoading && (showWhatsappButton || showEmailButton) ? (
                    <div className="za-secondary-contacts">
                      {showWhatsappButton ? (
                        <a
                          className="za-btn-secondary"
                          href={buildWhatsappHref(effectiveContacts.whatsappPhone, selectedListing.petName)}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <MessageCircle size={16} aria-hidden="true" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                      {showEmailButton ? (
                        <a
                          className="za-btn-secondary"
                          href={buildAdoptionMailtoHref(effectiveContacts.contactEmail, selectedListing.petName)}
                        >
                          <Mail size={16} aria-hidden="true" />
                          <span>Correo</span>
                        </a>
                      ) : null}
                    </div>
                  ) : null}
                </div>

                {isPublisherOf(selectedListing) ? (
                  <div className="za-manage-panel">
                    <h3>Gestionar publicación</h3>
                    <div className="za-manage-actions">
                      <button
                        type="button"
                        className="za-btn-ghost"
                        onClick={() => setEditingContacts((open) => !open)}
                      >
                        <Pencil size={15} aria-hidden="true" />
                        <span>{editingContacts ? 'Cerrar contactos' : 'Editar contactos'}</span>
                      </button>
                      {selectedListing.status === 'disponible' ? (
                        <button
                          type="button"
                          className="za-btn-ghost"
                          disabled={statusUpdating}
                          onClick={() => void handleChangeStatus(selectedListing, 'en_proceso')}
                        >
                          En proceso
                        </button>
                      ) : null}
                      <button
                        type="button"
                        className="za-btn-ghost"
                        disabled={statusUpdating}
                        onClick={() => setConfirmAction({ listing: selectedListing, targetStatus: 'adoptada' })}
                      >
                        Marcar adoptada
                      </button>
                      <button
                        type="button"
                        className="za-btn-danger-ghost"
                        disabled={statusUpdating}
                        onClick={() => setConfirmAction({ listing: selectedListing, targetStatus: 'retirada' })}
                      >
                        Retirar publicación
                      </button>
                    </div>

                    {editingContacts ? (
                      <form className="za-contact-editor" onSubmit={handleSavePrivateContacts}>
                        <label className="za-checkbox">
                          <input
                            type="checkbox"
                            checked={contactDraft.whatsappConsent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setContactDraft((curr) => ({
                                ...curr,
                                whatsappConsent: checked,
                                whatsappPhone: checked ? curr.whatsappPhone : '',
                              }));
                            }}
                          />
                          <span>Autorizo publicar mi teléfono para recibir consultas sobre esta adopción.</span>
                        </label>
                        {contactDraft.whatsappConsent ? (
                          <input
                            type="tel"
                            maxLength={40}
                            value={contactDraft.whatsappPhone}
                            onChange={(e) => setContactDraft((curr) => ({ ...curr, whatsappPhone: e.target.value }))}
                            placeholder="+57 300 123 4567"
                            aria-label="Teléfono de WhatsApp"
                          />
                        ) : null}
                        <label className="za-checkbox">
                          <input
                            type="checkbox"
                            checked={contactDraft.emailConsent}
                            onChange={(e) => {
                              const checked = e.target.checked;
                              setContactDraft((curr) => ({
                                ...curr,
                                emailConsent: checked,
                                contactEmail: checked ? curr.contactEmail : '',
                              }));
                            }}
                          />
                          <span>Autorizo publicar mi correo electrónico para recibir consultas.</span>
                        </label>
                        {contactDraft.emailConsent ? (
                          <input
                            type="email"
                            maxLength={160}
                            value={contactDraft.contactEmail}
                            onChange={(e) => setContactDraft((curr) => ({ ...curr, contactEmail: e.target.value }))}
                            placeholder="adopciones@correo.com"
                            aria-label="Correo electrónico de contacto"
                          />
                        ) : null}
                        <div className="za-form-footer">
                          <button type="button" className="za-btn-ghost" onClick={() => setEditingContacts(false)}>
                            Cancelar
                          </button>
                          <button type="submit" className="za-btn-primary" disabled={savingContacts}>
                            {savingContacts ? 'Guardando...' : 'Guardar contactos'}
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {confirmAction ? (
        <div
          className="za-modal-backdrop za-modal-backdrop-top"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="zaConfirmTitle"
        >
          <div className="za-confirm-dialog">
            <h2 id="zaConfirmTitle">
              {confirmAction.targetStatus === 'adoptada'
                ? `¿Marcar a ${confirmAction.listing.petName} como adoptada?`
                : `¿Retirar la publicación de ${confirmAction.listing.petName}?`}
            </h2>
            <p>
              {confirmAction.targetStatus === 'adoptada'
                ? 'La mascota dejará de mostrarse en el catálogo disponible inmediatamente, pero se conservará el historial de la publicación y sus conversaciones.'
                : 'La publicación se ocultará del catálogo disponible inmediatamente. Puedes conservar el historial de conversaciones en tu chat.'}
            </p>
            <div className="za-form-footer">
              <button
                type="button"
                className="za-btn-ghost"
                disabled={statusUpdating}
                onClick={() => setConfirmAction(null)}
              >
                Cancelar
              </button>
              <button
                type="button"
                className={confirmAction.targetStatus === 'retirada' ? 'za-btn-danger' : 'za-btn-primary'}
                disabled={statusUpdating}
                onClick={() => void handleChangeStatus(confirmAction.listing, confirmAction.targetStatus)}
              >
                {statusUpdating
                  ? 'Actualizando...'
                  : confirmAction.targetStatus === 'adoptada'
                    ? 'Confirmar adopción'
                    : 'Confirmar retiro'}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
