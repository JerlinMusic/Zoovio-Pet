import React, { useEffect, useMemo, useState } from 'react';
import {
  Bell,
  Building2,
  Eye,
  HeartHandshake,
  MapPin,
  Megaphone,
  PawPrint,
  Phone,
  Plus,
  Search,
  Send,
  Share2,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import {
  filterNetworkCards,
  isNewNetworkAlert,
  suggestLostMatches,
  validateFoundPetInput,
  type FoundNetworkCard,
  type FoundPetDraft,
  type LostNetworkCard,
  type LostNetworkRole,
  type NetworkCard,
} from '../../lib/lostPetNetwork';
import { validateLostSightingInput } from '../../lib/zoovioPet';
import type { PetSpecies } from '../../types/zoovioPet';
import { SafeImage } from '../SafeImage';

interface LostPetNetworkSectionProps {
  role: LostNetworkRole;
  userUid: string;
  userName: string;
  clinicName?: string;
  /** Solo clínicas aprobadas pueden marcar «en clínica». */
  canMarkInClinic?: boolean;
  demo?: boolean;
}

const SPECIES: PetSpecies[] = ['Perro', 'Gato', 'Conejo', 'Otro'];

function newFoundId(): string {
  return `found_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Red de mascotas extraviadas: muro comunitario con tarjetas seguras
 * (sin UID, sin dirección exacta, sin datos clínicos) visible solo con sesión.
 */
export function LostPetNetworkSection({
  role,
  userUid,
  userName,
  clinicName = '',
  canMarkInClinic = false,
  demo = false,
}: LostPetNetworkSectionProps) {
  const [lostCards, setLostCards] = useState<LostNetworkCard[]>([]);
  const [foundCards, setFoundCards] = useState<FoundNetworkCard[]>([]);
  const [queryText, setQueryText] = useState('');
  const [species, setSpecies] = useState<PetSpecies | 'todas'>('todas');
  const [kind, setKind] = useState<'todas' | 'extraviada' | 'encontrada'>('todas');
  const [feedback, setFeedback] = useState('');
  const [sightingFor, setSightingFor] = useState<string | null>(null);
  const [sighting, setSighting] = useState({ zone: '', notes: '', contact: '' });
  const [showFoundForm, setShowFoundForm] = useState(false);
  const [foundDraft, setFoundDraft] = useState<FoundPetDraft>({
    species: 'Perro', breed: '', physicalTraits: '', zone: '', photoUrl: '',
    contactPhone: '', notes: '', inClinic: false,
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (demo || !userUid) return;
    const unsubLost = onSnapshot(
      query(collection(db, 'lostPetNetworkCards'), where('status', '==', 'activo')),
      (snap) => setLostCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<LostNetworkCard, 'id'>) }))),
      () => setFeedback('No fue posible cargar la red en este momento.'),
    );
    const unsubFound = onSnapshot(
      query(collection(db, 'foundPetNetworkCards'), where('status', '==', 'activo')),
      (snap) => setFoundCards(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<FoundNetworkCard, 'id'>) }))),
      () => {},
    );
    return () => { unsubLost(); unsubFound(); };
  }, [demo, userUid]);

  const totalCount = lostCards.length + foundCards.length;
  const cards = useMemo(
    () => filterNetworkCards([...lostCards, ...foundCards] as NetworkCard[], { query: queryText, species, kind }),
    [lostCards, foundCards, queryText, species, kind],
  );
  const newCount = useMemo(
    () => [...lostCards, ...foundCards].filter((c) => isNewNetworkAlert(c.createdAtIso)).length,
    [lostCards, foundCards],
  );
  const hasActiveFilters = queryText.trim() !== '' || species !== 'todas' || kind !== 'todas';

  const clearFilters = () => {
    setQueryText('');
    setSpecies('todas');
    setKind('todas');
  };

  const submitSighting = async (reportId: string) => {
    const draft = {
      reporterName: userName || 'Miembro de Zoovio',
      reporterContact: sighting.contact.trim(),
      zone: sighting.zone.trim(),
      notes: sighting.notes.trim(),
    };
    const check = validateLostSightingInput(draft);
    if (!check.valid) { setFeedback(check.error || 'Revisa los datos.'); return; }
    if (demo) { setFeedback('Demo: el avistamiento no se envió.'); return; }
    setSubmitting(true);
    try {
      await addDoc(collection(db, 'lostPetReports', reportId, 'sightings'), {
        reportId,
        reporterName: draft.reporterName.slice(0, 80),
        reporterContact: draft.reporterContact.slice(0, 80),
        zone: draft.zone.slice(0, 120),
        notes: draft.notes.slice(0, 400),
        observedAtIso: new Date().toISOString(),
        createdAt: serverTimestamp(),
      });
      setSighting({ zone: '', notes: '', contact: '' });
      setSightingFor(null);
      setFeedback('Avistamiento enviado al propietario. Gracias por ayudar.');
    } catch {
      setFeedback('No fue posible enviar el avistamiento.');
    } finally { setSubmitting(false); }
  };

  const submitFound = async () => {
    const check = validateFoundPetInput(foundDraft);
    if (!check.valid) { setFeedback(check.error || 'Revisa los datos.'); return; }
    if (demo) { setFeedback('Demo: el reporte de encontrada no se publicó.'); return; }
    setSubmitting(true);
    try {
      const nowIso = new Date().toISOString();
      const foundId = newFoundId();
      const inClinic = role === 'vet' && canMarkInClinic && foundDraft.inClinic;
      const batch = writeBatch(db);
      batch.set(doc(db, 'foundPetReports', foundId), {
        reporterId: userUid,
        reporterKind: role,
        species: foundDraft.species,
        breed: foundDraft.breed.trim().slice(0, 80),
        physicalTraits: foundDraft.physicalTraits.trim().slice(0, 260),
        zone: foundDraft.zone.trim().slice(0, 140),
        photoUrl: foundDraft.photoUrl.trim().slice(0, 2000),
        contactPhone: foundDraft.contactPhone.trim().slice(0, 40),
        notes: foundDraft.notes.trim().slice(0, 400),
        clinicName: inClinic ? clinicName.slice(0, 120) : '',
        inClinic,
        status: 'activo',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      batch.set(doc(db, 'foundPetNetworkCards', foundId), {
        kind: 'encontrada',
        species: foundDraft.species,
        breed: foundDraft.breed.trim().slice(0, 80),
        physicalTraits: foundDraft.physicalTraits.trim().slice(0, 260),
        zone: foundDraft.zone.trim().slice(0, 140),
        photoUrl: foundDraft.photoUrl.trim().slice(0, 2000),
        contactPhone: foundDraft.contactPhone.trim().slice(0, 40),
        notes: foundDraft.notes.trim().slice(0, 400),
        reporterKind: role,
        clinicName: inClinic ? clinicName.slice(0, 120) : '',
        inClinic,
        status: 'activo',
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      setShowFoundForm(false);
      setFeedback('Mascota encontrada publicada en la red. Si coincide con una alerta, el propietario debe confirmarlo.');
    } catch {
      setFeedback('No fue posible publicar el reporte de encontrada.');
    } finally { setSubmitting(false); }
  };

  const shareCard = async (card: LostNetworkCard) => {
    const url = `${window.location.origin}${window.location.pathname}?lost=${encodeURIComponent(card.id)}`;
    try {
      if (navigator.share) await navigator.share({ title: `Se busca a ${card.petName}`, url });
      else { await navigator.clipboard.writeText(url); setFeedback('Enlace público seguro copiado.'); }
    } catch { /* compartir cancelado */ }
  };

  return (
    <section className="card zln-section" aria-labelledby="zpLostNetworkTitle">
      <header className="zln-header">
        <div className="zln-header-main">
          <span className="zln-header-icon" aria-hidden="true">
            <Bell size={20} />
          </span>
          <div className="zln-header-copy">
            <h3 id="zpLostNetworkTitle" className="zln-title">Red de mascotas extraviadas</h3>
            <p className="muted zln-subtitle">
              Alertas activas de la comunidad Zoovio por zona. Solo se muestra lo que cada propietario publicó:
              foto, señas, zona aproximada y contacto. Sin dirección exacta ni datos clínicos.
            </p>
            <p className="zln-summary-meta tabular-nums">
              <span>{lostCards.length} extraviadas</span>
              <span aria-hidden="true">·</span>
              <span>{foundCards.length} encontradas</span>
              {newCount > 0 ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="zln-summary-highlight">
                    {newCount} alerta(s) nueva(s) en las últimas 72 horas
                  </span>
                </>
              ) : null}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="pp-btn zln-cta-btn"
          aria-expanded={showFoundForm}
          onClick={() => setShowFoundForm((v) => !v)}
        >
          {showFoundForm ? <X size={16} aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
          <span>{showFoundForm ? 'Cerrar formulario' : 'Reportar mascota encontrada'}</span>
        </button>
      </header>

      {feedback ? (
        <p className="quick-summary-status zln-feedback" role="status">{feedback}</p>
      ) : null}

      <div className="zln-toolbar" role="search" aria-label="Filtrar alertas de la comunidad">
        <div className="zln-search-field">
          <label htmlFor="zln-search-zone" className="sr-only">Zona, ciudad o barrio</label>
          <span className="zln-search-wrap">
            <Search size={17} className="zln-search-icon" aria-hidden="true" />
            <input
              id="zln-search-zone"
              className="pp-input zln-search-input"
              value={queryText}
              onChange={(e) => setQueryText(e.target.value)}
              placeholder="Buscar por zona, ciudad o barrio (Ej. Fontibón, Hayuelos, Bogotá)"
            />
            {queryText ? (
              <button
                type="button"
                className="zln-search-clear"
                aria-label="Limpiar búsqueda"
                onClick={() => setQueryText('')}
              >
                <X size={15} aria-hidden="true" />
              </button>
            ) : null}
          </span>
        </div>

        <div className="zln-filters-row">
          <div className="zln-segmented" role="group" aria-label="Tipo de alerta">
            <button
              type="button"
              className={`zln-seg-btn${kind === 'todas' ? ' is-active' : ''}`}
              aria-pressed={kind === 'todas'}
              onClick={() => setKind('todas')}
            >
              Todas <span className="zln-seg-count tabular-nums">{totalCount}</span>
            </button>
            <button
              type="button"
              className={`zln-seg-btn${kind === 'extraviada' ? ' is-active' : ''}`}
              aria-pressed={kind === 'extraviada'}
              onClick={() => setKind('extraviada')}
            >
              Extraviadas <span className="zln-seg-count tabular-nums">{lostCards.length}</span>
            </button>
            <button
              type="button"
              className={`zln-seg-btn${kind === 'encontrada' ? ' is-active' : ''}`}
              aria-pressed={kind === 'encontrada'}
              onClick={() => setKind('encontrada')}
            >
              Encontradas <span className="zln-seg-count tabular-nums">{foundCards.length}</span>
            </button>
          </div>

          <label className="zln-species-field">
            <span className="zln-species-label">Especie</span>
            <select
              className="pp-input zln-species-select"
              value={species}
              onChange={(e) => setSpecies(e.target.value as PetSpecies | 'todas')}
            >
              <option value="todas">Todas</option>
              {SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
      </div>

      {showFoundForm ? (
        <form
          className="zln-composer"
          onSubmit={(e) => { e.preventDefault(); void submitFound(); }}
        >
          <div className="zln-composer-head">
            <span className="zln-avatar is-found" aria-hidden="true">
              <HeartHandshake size={18} />
            </span>
            <div>
              <h4 className="zln-composer-title">Reportar mascota encontrada</h4>
              <p className="muted zln-composer-sub">Comparte los detalles visibles para que su familia pueda reconocerla.</p>
            </div>
          </div>

          <div className="zln-composer-grid">
            <label className="zln-field">
              <span className="zln-field-label">Especie</span>
              <select
                className="pp-input"
                value={foundDraft.species}
                onChange={(e) => setFoundDraft({ ...foundDraft, species: e.target.value as PetSpecies })}
              >
                {SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </label>
            <label className="zln-field">
              <span className="zln-field-label">Raza o tipo</span>
              <input
                className="pp-input"
                value={foundDraft.breed}
                onChange={(e) => setFoundDraft({ ...foundDraft, breed: e.target.value })}
                placeholder="Ej. Criollo mediano, Labrador"
              />
            </label>
            <label className="zln-field zln-field-full">
              <span className="zln-field-label">Señas visibles</span>
              <input
                className="pp-input"
                value={foundDraft.physicalTraits}
                onChange={(e) => setFoundDraft({ ...foundDraft, physicalTraits: e.target.value })}
                placeholder="Color, tamaño, collar, marcas"
              />
            </label>
            <label className="zln-field">
              <span className="zln-field-label">Zona donde la encontraste</span>
              <input
                className="pp-input"
                value={foundDraft.zone}
                onChange={(e) => setFoundDraft({ ...foundDraft, zone: e.target.value })}
                placeholder="Ciudad, barrio o zona aproximada"
              />
            </label>
            <label className="zln-field">
              <span className="zln-field-label">Teléfono de contacto</span>
              <input
                className="pp-input"
                value={foundDraft.contactPhone}
                onChange={(e) => setFoundDraft({ ...foundDraft, contactPhone: e.target.value })}
                placeholder="Número donde puedan ubicarte"
              />
            </label>
            <label className="zln-field zln-field-full">
              <span className="zln-field-label">Notas</span>
              <input
                className="pp-input"
                value={foundDraft.notes}
                onChange={(e) => setFoundDraft({ ...foundDraft, notes: e.target.value })}
                placeholder="Ej. Está resguardada y tranquila"
              />
            </label>
          </div>

          {role === 'vet' && canMarkInClinic ? (
            <label className="zln-checkbox-row">
              <input
                type="checkbox"
                checked={foundDraft.inClinic}
                onChange={(e) => setFoundDraft({ ...foundDraft, inClinic: e.target.checked })}
              />
              <span>Está en nuestra clínica{clinicName ? ` (${clinicName})` : ''}</span>
            </label>
          ) : null}

          <div className="zln-composer-actions">
            <button
              type="button"
              className="pp-btn alt"
              onClick={() => setShowFoundForm(false)}
            >
              Cancelar
            </button>
            <button type="submit" className="pp-btn" disabled={submitting}>
              <Send size={15} aria-hidden="true" />
              <span>Publicar en la red</span>
            </button>
          </div>
        </form>
      ) : null}

      {cards.length === 0 ? (
        <div className="zln-empty">
          <span className="zln-empty-icon" aria-hidden="true">
            <PawPrint size={26} />
          </span>
          <h4 className="zln-empty-title">Sin alertas activas en el muro</h4>
          <p className="muted zln-empty-text">
            No hay alertas activas con esos filtros. Cuando un propietario publique una alerta, aparecerá aquí para la comunidad.
          </p>
          <div className="zln-empty-actions">
            {hasActiveFilters ? (
              <button type="button" className="pp-btn alt" onClick={clearFilters}>
                Limpiar filtros
              </button>
            ) : null}
            <button
              type="button"
              className="pp-btn"
              onClick={() => setShowFoundForm(true)}
            >
              <Plus size={16} aria-hidden="true" />
              <span>Reportar mascota encontrada</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="zln-feed" role="feed" aria-label="Publicaciones de mascotas extraviadas y encontradas">
          {cards.map((card) => {
            const isLost = card.kind === 'extraviada';
            const isNew = isNewNetworkAlert(card.createdAtIso);
            const suggestions = !isLost ? suggestLostMatches(card, lostCards) : [];

            return (
              <article
                key={`${card.kind}-${card.id}`}
                className={`zln-post ${isLost ? 'is-lost' : 'is-found'}`}
              >
                <div className="zln-post-head">
                  <span className={`zln-avatar ${isLost ? 'is-lost' : 'is-found'}`} aria-hidden="true">
                    {isLost ? <Megaphone size={17} /> : <HeartHandshake size={17} />}
                  </span>
                  <div className="zln-post-head-copy">
                    <h4 className="zln-post-title">
                      {isLost ? `Se busca a ${card.petName}` : 'Mascota encontrada'}
                    </h4>
                    <p className="zln-post-meta">
                      <span>{isLost ? 'Extraviada' : 'Encontrada'}</span>
                      <span aria-hidden="true">·</span>
                      <span>{card.species}</span>
                      {card.breed ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{card.breed}</span>
                        </>
                      ) : null}
                      {isNew ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="zln-meta-new">Nueva</span>
                        </>
                      ) : null}
                    </p>
                  </div>
                </div>

                {card.photoUrl ? (
                  <div className="zln-media-frame">
                    <SafeImage
                      src={card.photoUrl}
                      alt={isLost ? `Foto de ${card.petName}` : 'Foto de mascota encontrada'}
                      fallbackLabel={card.species}
                      className="zln-media-img"
                    />
                  </div>
                ) : (
                  <div className="zln-media-placeholder" aria-hidden="true">
                    <PawPrint size={28} />
                    <span>{card.species}</span>
                  </div>
                )}

                <div className="zln-post-body">
                  {card.physicalTraits ? (
                    <p className="zln-post-caption">{card.physicalTraits}</p>
                  ) : null}

                  <div className="zln-post-details">
                    <p className="zln-detail-row">
                      <MapPin size={15} aria-hidden="true" />
                      <span>
                        {isLost ? card.lastSeenZone : card.zone}
                        {isLost && card.lostDate ? ` · Extraviada desde ${card.lostDate}` : ''}
                      </span>
                    </p>

                    {!isLost && card.inClinic ? (
                      <p className="zln-detail-row is-clinic">
                        <Building2 size={15} aria-hidden="true" />
                        <span>En clínica{card.clinicName ? `: ${card.clinicName}` : ''}</span>
                      </p>
                    ) : null}

                    {card.contactPhone ? (
                      <p className="zln-detail-row">
                        <Phone size={15} aria-hidden="true" />
                        <span className="tabular-nums">{card.contactPhone}</span>
                      </p>
                    ) : null}
                  </div>

                  {isLost && card.rewardNote ? (
                    <p className="zln-note-callout">{card.rewardNote}</p>
                  ) : null}

                  {!isLost && card.notes ? (
                    <p className="zln-note-callout">{card.notes}</p>
                  ) : null}

                  {suggestions.length > 0 ? (
                    <div className="zln-match-callout">
                      <p className="zln-match-title">Posibles coincidencias en la red</p>
                      <p className="muted zln-match-text">
                        Posible relación con: {suggestions.map((s) => `${s.card.petName} (${s.reasons.join(', ')})`).join(' · ')}.
                        Es solo una sugerencia; el propietario debe confirmar.
                      </p>
                    </div>
                  ) : null}
                </div>

                {isLost ? (
                  <>
                    <div className="zln-post-actions">
                      <button
                        type="button"
                        className={`zln-action-btn${sightingFor === card.id ? ' is-active' : ''}`}
                        aria-expanded={sightingFor === card.id}
                        onClick={() => setSightingFor(sightingFor === card.id ? null : card.id)}
                      >
                        <Eye size={16} aria-hidden="true" />
                        <span>Reportar avistamiento</span>
                      </button>
                      <button
                        type="button"
                        className="zln-action-btn"
                        onClick={() => void shareCard(card)}
                      >
                        <Share2 size={16} aria-hidden="true" />
                        <span>Compartir enlace</span>
                      </button>
                    </div>

                    {sightingFor === card.id ? (
                      <form
                        className="zln-sighting-form"
                        onSubmit={(e) => { e.preventDefault(); void submitSighting(card.id); }}
                      >
                        <div className="zln-sighting-grid">
                          <label className="zln-field">
                            <span className="zln-field-label">Zona donde la viste</span>
                            <input
                              className="pp-input"
                              value={sighting.zone}
                              onChange={(e) => setSighting({ ...sighting, zone: e.target.value })}
                              placeholder="Barrio, parque o cruce aproximado"
                            />
                          </label>
                          <label className="zln-field">
                            <span className="zln-field-label">Tu contacto</span>
                            <input
                              className="pp-input"
                              value={sighting.contact}
                              onChange={(e) => setSighting({ ...sighting, contact: e.target.value })}
                              placeholder="Teléfono o correo"
                            />
                          </label>
                          <label className="zln-field zln-field-full">
                            <span className="zln-field-label">Descripción</span>
                            <input
                              className="pp-input"
                              value={sighting.notes}
                              onChange={(e) => setSighting({ ...sighting, notes: e.target.value })}
                              placeholder="Cómo se veía, dirección hacia donde iba, hora"
                            />
                          </label>
                        </div>
                        <div className="zln-sighting-actions">
                          <button
                            type="button"
                            className="pp-btn alt"
                            onClick={() => setSightingFor(null)}
                          >
                            Cancelar
                          </button>
                          <button type="submit" className="pp-btn" disabled={submitting}>
                            <Send size={15} aria-hidden="true" />
                            <span>Enviar avistamiento al propietario</span>
                          </button>
                        </div>
                      </form>
                    ) : null}
                  </>
                ) : null}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
