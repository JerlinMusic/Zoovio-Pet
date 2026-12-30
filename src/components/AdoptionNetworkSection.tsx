import React, { useEffect, useMemo, useState } from 'react';
import { MessageSquare } from 'lucide-react';
import './adoption-network.css';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type DocumentData,
  type QueryDocumentSnapshot,
} from 'firebase/firestore';
import { db } from '../lib/firebase';
import {
  canDisplayAdoptionContact,
  filterAdoptionListings,
  validateAdoptionDraft,
  type AdoptionContactMethod,
  type AdoptionListing,
  type AdoptionListingDraft,
  type AdoptionPublisherType,
} from '../lib/adoptionNetwork';
import type { PetSex, PetSpecies } from '../types/zoovioPet';

interface AdoptionNetworkSectionProps {
  userUid: string;
  publisherType: AdoptionPublisherType;
  publisherName: string;
  clinicId?: string;
  clinicOwnerUid?: string;
  canPublish?: boolean;
  onStartChat?: (listing: AdoptionListing) => Promise<void>;
}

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
  contactConsent: false,
  contactPhone: '',
  contactMethod: 'none',
};

function mapListing(snapshot: QueryDocumentSnapshot<DocumentData>): AdoptionListing {
  const data = snapshot.data();
  return {
    id: snapshot.id,
    publisherType: data.publisherType,
    publisherUid: data.publisherUid,
    clinicId: data.clinicId || '',
    clinicOwnerUid: data.clinicOwnerUid || '',
    publisherName: data.publisherName,
    petName: data.petName,
    species: data.species,
    breed: data.breed || '',
    ageText: data.ageText || '',
    sex: data.sex,
    size: data.size,
    city: data.city,
    department: data.department || '',
    description: data.description,
    healthSummary: data.healthSummary || '',
    photoUrls: Array.isArray(data.photoUrls) ? data.photoUrls : [],
    contactConsent: data.contactConsent === true,
    contactPhone: data.contactPhone || '',
    contactMethod: data.contactMethod || 'none',
    status: data.status,
    createdAtIso: data.createdAtIso || '',
    updatedAtIso: data.updatedAtIso || '',
  };
}


export function AdoptionNetworkSection({
  userUid,
  publisherType,
  publisherName,
  clinicId = '',
  clinicOwnerUid = '',
  canPublish = true,
}: AdoptionNetworkSectionProps) {
  const [listings, setListings] = useState<AdoptionListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [queryText, setQueryText] = useState('');
  const [species, setSpecies] = useState<PetSpecies | 'todas'>('todas');
  const [city, setCity] = useState('');
  const [formOpen, setFormOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<AdoptionListingDraft>({
    ...EMPTY_DRAFT,
    publisherType,
    publisherName,
  });

  useEffect(() => {
    setDraft((current) => ({ ...current, publisherType, publisherName }));
  }, [publisherType, publisherName]);

  useEffect(() => {
    setLoading(true);
    const activeQuery = query(
      collection(db, 'adoptionListings'),
      where('status', 'in', ['disponible', 'en_proceso'])
    );
    return onSnapshot(activeQuery, (snapshot) => {
      setListings(snapshot.docs.map(mapListing));
      setLoading(false);
      setError('');
    }, () => {
      setLoading(false);
      setError('No fue posible cargar las adopciones. Verifica tu sesión e inténtalo nuevamente.');
    });
  }, [userUid]);

  const visibleListings = useMemo(
    () => filterAdoptionListings(listings, { query: queryText, species, city }),
    [listings, queryText, species, city]
  );

  const updateDraft = <K extends keyof AdoptionListingDraft>(key: K, value: AdoptionListingDraft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }));
  };

  const createListing = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const prepared: AdoptionListingDraft = {
      ...draft,
      publisherType,
      publisherName,
      photoUrls: draft.photoUrls.filter(Boolean).slice(0, 5),
      contactPhone: draft.contactConsent ? draft.contactPhone.trim() : '',
      contactMethod: draft.contactConsent ? draft.contactMethod : 'none',
    };
    const validation = validateAdoptionDraft(prepared);
    if (!validation.valid) {
      setError(validation.error || 'Revisa los datos de la publicación.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const now = new Date().toISOString();
      await addDoc(collection(db, 'adoptionListings'), {
        ...prepared,
        publisherUid: userUid,
        clinicId: publisherType === 'clinic' ? clinicId : '',
        clinicOwnerUid: publisherType === 'clinic' ? clinicOwnerUid : '',
        status: 'disponible',
        createdAtIso: now,
        updatedAtIso: now,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setDraft({ ...EMPTY_DRAFT, publisherType, publisherName });
      setFormOpen(false);
    } catch {
      setError('No se pudo publicar la mascota. Comprueba que tu cuenta tenga permisos de propietario o clínica aprobada.');
    } finally {
      setSaving(false);
    }
  };

  const changeStatus = async (listing: AdoptionListing, status: 'en_proceso' | 'adoptada' | 'retirada') => {
    try {
      await updateDoc(
        doc(db, 'adoptionListings', listing.id),
        { status, updatedAtIso: new Date().toISOString(), updatedAt: serverTimestamp() }
      );
    } catch {
      setError('No se pudo actualizar el estado de la publicación.');
    }
  };

  return (
    <section className="card zv-adoption-workspace" aria-labelledby="zvAdoptionHeading">
      <div className="bar">
        <div>
          <span className="tag">Zoovio Adopta</span>
          <h2 id="zvAdoptionHeading">Encuentra un nuevo hogar</h2>
          <p className="muted">Publicaciones activas de propietarios y clínicas de Zoovio PET.</p>
        </div>
        {canPublish ? <button type="button" className="pp-btn" onClick={() => setFormOpen((open) => !open)}>
          {formOpen ? 'Cerrar formulario' : 'Publicar mascota'}
        </button> : null}
      </div>

      {error ? <p className="zv-feedback-error" role="alert">{error}</p> : null}

      {formOpen ? (
        <form className="card" onSubmit={createListing}>
          <h3>Datos de la mascota</h3>
          <div className="grid">
            <label>Nombre<input className="pp-input" value={draft.petName} maxLength={80} onChange={(e) => updateDraft('petName', e.target.value)} required /></label>
            <label>Especie<select className="pp-input" value={draft.species} onChange={(e) => updateDraft('species', e.target.value as PetSpecies)}><option>Perro</option><option>Gato</option><option>Conejo</option><option>Otro</option></select></label>
            <label>Raza<input className="pp-input" value={draft.breed} maxLength={80} onChange={(e) => updateDraft('breed', e.target.value)} /></label>
            <label>Edad aproximada<input className="pp-input" value={draft.ageText} maxLength={40} placeholder="Ej. 8 meses" onChange={(e) => updateDraft('ageText', e.target.value)} /></label>
            <label>Sexo<select className="pp-input" value={draft.sex} onChange={(e) => updateDraft('sex', e.target.value as PetSex)}><option>Hembra</option><option>Macho</option><option>No especificado</option></select></label>
            <label>Tamaño<select className="pp-input" value={draft.size} onChange={(e) => updateDraft('size', e.target.value as AdoptionListingDraft['size'])}><option>Pequeño</option><option>Mediano</option><option>Grande</option><option>No especificado</option></select></label>
            <label>Ciudad<input className="pp-input" value={draft.city} maxLength={100} onChange={(e) => updateDraft('city', e.target.value)} required /></label>
            <label>Departamento<input className="pp-input" value={draft.department} maxLength={100} onChange={(e) => updateDraft('department', e.target.value)} /></label>
          </div>
          <label>Descripción<textarea className="pp-input" value={draft.description} minLength={20} maxLength={1200} rows={4} onChange={(e) => updateDraft('description', e.target.value)} required /></label>
          <label>Información de salud (opcional)<textarea className="pp-input" value={draft.healthSummary} maxLength={500} rows={2} onChange={(e) => updateDraft('healthSummary', e.target.value)} placeholder="Vacunas, esterilización u otros datos conocidos. No incluyas información clínica privada." /></label>
          <label>Enlaces de fotografías HTTPS (uno por línea)<textarea className="pp-input" value={draft.photoUrls.join('\n')} rows={2} onChange={(e) => updateDraft('photoUrls', e.target.value.split('\n').map((v) => v.trim()).filter(Boolean).slice(0, 5))} placeholder="https://..." /></label>
          <div className="card">
            <label className="zv-checkbox-row"><input type="checkbox" checked={draft.contactConsent} onChange={(e) => {
              updateDraft('contactConsent', e.target.checked);
              updateDraft('contactMethod', e.target.checked ? 'whatsapp' : 'none');
              if (!e.target.checked) updateDraft('contactPhone', '');
            }} /> Autorizo publicar mi teléfono para recibir consultas sobre esta adopción.</label>
            {draft.contactConsent ? (
              <div className="grid">
                <label>Teléfono<input className="pp-input" value={draft.contactPhone} onChange={(e) => updateDraft('contactPhone', e.target.value)} placeholder="+57..." required /></label>
                <label>Medio de contacto<select className="pp-input" value={draft.contactMethod} onChange={(e) => updateDraft('contactMethod', e.target.value as AdoptionContactMethod)}><option value="whatsapp">WhatsApp</option><option value="phone">Llamada telefónica</option><option value="both">Ambos</option></select></label>
              </div>
            ) : <p className="muted">Tu teléfono no se mostrará. Podrás habilitarlo solo si decides compartirlo.</p>}
          </div>
          <div className="controls">
            <button type="submit" className="pp-btn" disabled={saving}>{saving ? 'Publicando…' : 'Publicar adopción'}</button>
            <button type="button" className="pp-btn alt" onClick={() => setFormOpen(false)}>Cancelar</button>
          </div>
        </form>
      ) : null}

      <div className="grid">
        <label>Buscar<input className="pp-input" value={queryText} onChange={(e) => setQueryText(e.target.value)} placeholder="Nombre, raza o ciudad" /></label>
        <label>Especie<select className="pp-input" value={species} onChange={(e) => setSpecies(e.target.value as PetSpecies | 'todas')}><option value="todas">Todas</option><option>Perro</option><option>Gato</option><option>Conejo</option><option>Otro</option></select></label>
        <label>Ciudad<input className="pp-input" value={city} onChange={(e) => setCity(e.target.value)} placeholder="Filtrar por ciudad" /></label>
      </div>

      {loading ? <p className="muted">Cargando adopciones…</p> : null}
      {!loading && visibleListings.length === 0 ? <p className="muted">No hay mascotas publicadas con estos filtros. Puedes volver a intentarlo más tarde.</p> : null}
      <div className="zv-adoption-grid">
        {visibleListings.map((listing) => {
          const ownListing = listing.publisherUid === userUid || (publisherType === 'clinic' && listing.publisherType === 'clinic' && listing.clinicId === clinicId);
          return (
            <article className="card zv-adoption-card" key={listing.id}>
              {listing.photoUrls[0] ? <img src={listing.photoUrls[0]} alt={`Foto de ${listing.petName}`} loading="lazy" /> : <div className="zv-adoption-placeholder" aria-label="Sin fotografía">🐾</div>}
              <div className="zv-adoption-card-content">
                <div className="bar">
                  <h3>{listing.petName}</h3>
                  <span className={listing.status === 'en_proceso' ? 'zv-status-warning' : 'zv-status-success'}>{listing.status === 'en_proceso' ? 'En proceso' : 'Disponible'}</span>
                </div>
                <p className="muted">{[listing.species, listing.breed, listing.ageText, listing.sex].filter(Boolean).join(' · ')}</p>
                <p>{listing.description}</p>
                {listing.healthSummary ? <p className="muted">Salud: {listing.healthSummary}</p> : null}
                <p className="muted">{listing.city}{listing.department ? `, ${listing.department}` : ''} · Publicado por {listing.publisherName}</p>
                {!ownListing && onStartChat ? (
                  <div className="controls">
                    <button type="button" className="pp-btn" onClick={() => void onStartChat(listing)}>
                      <MessageSquare size={15} aria-hidden="true" /> Chat interno
                    </button>
                  </div>
                ) : null}
                {canDisplayAdoptionContact(listing) ? (
                  <div className="controls">
                    {listing.contactMethod === 'phone' || listing.contactMethod === 'both' ? (
                      <a className="pp-btn" href={`tel:${listing.contactPhone.replace(/[^+\\d]/g, '')}`}>Llamar</a>
                    ) : null}
                    {listing.contactMethod === 'whatsapp' || listing.contactMethod === 'both' ? (
                      <a className="pp-btn alt" href={`https://wa.me/${listing.contactPhone.replace(/\\D/g, '')}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
                    ) : null}
                  </div>
                ) : <p className="muted">El responsable no ha compartido un teléfono público.</p>}
                {ownListing ? (
                  <div className="controls">
                    <button type="button" className="pp-btn alt" onClick={() => void changeStatus(listing, 'en_proceso')}>En proceso</button>
                    <button type="button" className="pp-btn alt" onClick={() => void changeStatus(listing, 'adoptada')}>Marcar adoptada</button>
                    <button type="button" className="pp-btn alt" onClick={() => void changeStatus(listing, 'retirada')}>Retirar</button>
                  </div>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
