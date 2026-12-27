import React, { useEffect, useMemo, useState } from 'react';
import { Bell, MapPin, Phone, Search, Send, Share2 } from 'lucide-react';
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

  const cards = useMemo(
    () => filterNetworkCards([...lostCards, ...foundCards] as NetworkCard[], { query: queryText, species, kind }),
    [lostCards, foundCards, queryText, species, kind],
  );
  const newCount = useMemo(
    () => [...lostCards, ...foundCards].filter((c) => isNewNetworkAlert(c.createdAtIso)).length,
    [lostCards, foundCards],
  );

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
    <section className="card" aria-labelledby="zpLostNetworkTitle">
      <div className="bar">
        <div>
          <h3 id="zpLostNetworkTitle"><Bell size={18} aria-hidden="true" /> Red de mascotas extraviadas</h3>
          <p className="muted completeness-meta">
            Alertas activas de la comunidad Zoovio por zona. Solo se muestra lo que cada propietario publicó:
            foto, señas, zona aproximada y contacto. Sin dirección exacta ni datos clínicos.
            {newCount > 0 ? ` ${newCount} alerta(s) nueva(s) en las últimas 72 horas.` : ''}
          </p>
        </div>
        <div className="controls">
          <button type="button" className="pp-btn" onClick={() => setShowFoundForm((v) => !v)}>
            Reportar mascota encontrada
          </button>
        </div>
      </div>

      {feedback ? <p className="quick-summary-status" role="status">{feedback}</p> : null}

      <div className="controls" role="search">
        <label>
          <Search size={16} aria-hidden="true" /> Zona, ciudad o barrio
          <input value={queryText} onChange={(e) => setQueryText(e.target.value)} placeholder="Ej. Fontibón, Hayuelos, Bogotá" />
        </label>
        <label>
          Especie
          <select value={species} onChange={(e) => setSpecies(e.target.value as PetSpecies | 'todas')}>
            <option value="todas">Todas</option>
            {SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
        <label>
          Tipo
          <select value={kind} onChange={(e) => setKind(e.target.value as typeof kind)}>
            <option value="todas">Extraviadas y encontradas</option>
            <option value="extraviada">Solo extraviadas</option>
            <option value="encontrada">Solo encontradas</option>
          </select>
        </label>
      </div>

      {showFoundForm ? (
        <form onSubmit={(e) => { e.preventDefault(); void submitFound(); }}>
          <h4>Reportar mascota encontrada</h4>
          <label>Especie
            <select value={foundDraft.species} onChange={(e) => setFoundDraft({ ...foundDraft, species: e.target.value as PetSpecies })}>
              {SPECIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>Raza o tipo <input value={foundDraft.breed} onChange={(e) => setFoundDraft({ ...foundDraft, breed: e.target.value })} /></label>
          <label>Señas visibles <input value={foundDraft.physicalTraits} onChange={(e) => setFoundDraft({ ...foundDraft, physicalTraits: e.target.value })} placeholder="Color, tamaño, collar, marcas" /></label>
          <label>Zona donde la encontraste <input value={foundDraft.zone} onChange={(e) => setFoundDraft({ ...foundDraft, zone: e.target.value })} placeholder="Ciudad, barrio o zona aproximada" /></label>
          <label>Teléfono de contacto <input value={foundDraft.contactPhone} onChange={(e) => setFoundDraft({ ...foundDraft, contactPhone: e.target.value })} /></label>
          <label>Notas <input value={foundDraft.notes} onChange={(e) => setFoundDraft({ ...foundDraft, notes: e.target.value })} placeholder="Ej. Está resguardada y tranquila" /></label>
          {role === 'vet' && canMarkInClinic ? (
            <label>
              <input type="checkbox" checked={foundDraft.inClinic} onChange={(e) => setFoundDraft({ ...foundDraft, inClinic: e.target.checked })} />
              Está en nuestra clínica{clinicName ? ` (${clinicName})` : ''}
            </label>
          ) : null}
          <button type="submit" className="pp-btn" disabled={submitting}>
            <Send size={16} aria-hidden="true" /> Publicar en la red
          </button>
        </form>
      ) : null}

      {cards.length === 0 ? (
        <p className="muted">No hay alertas activas con esos filtros. Cuando un propietario publique una alerta, aparecerá aquí para la comunidad.</p>
      ) : (
        <div className="zp-stack">
          {cards.map((card) => (
            <article key={`${card.kind}-${card.id}`} className="card">
              {card.photoUrl ? (
                <SafeImage src={card.photoUrl} alt={card.kind === 'extraviada' ? `Foto de ${card.petName}` : 'Foto de mascota encontrada'} fallbackLabel={card.species} className="passport-photo" />
              ) : null}
              <h4>
                {card.kind === 'extraviada' ? `Se busca a ${card.petName}` : 'Mascota encontrada'}
                {isNewNetworkAlert(card.createdAtIso) ? ' · Nueva' : ''}
                {card.kind === 'encontrada' && card.inClinic ? ` · En clínica${card.clinicName ? `: ${card.clinicName}` : ''}` : ''}
              </h4>
              <p>{card.species}{card.breed ? ` · ${card.breed}` : ''} · {card.physicalTraits}</p>
              <p><MapPin size={16} aria-hidden="true" /> {card.kind === 'extraviada' ? card.lastSeenZone : card.zone}
                {card.kind === 'extraviada' && card.lostDate ? ` · Extraviada desde ${card.lostDate}` : ''}</p>
              {card.kind === 'extraviada' && card.rewardNote ? <p>{card.rewardNote}</p> : null}
              {card.kind === 'encontrada' && card.notes ? <p>{card.notes}</p> : null}
              {card.contactPhone ? <p><Phone size={16} aria-hidden="true" /> {card.contactPhone}</p> : null}

              {card.kind === 'encontrada' ? (
                (() => {
                  const suggestions = suggestLostMatches(card, lostCards);
                  return suggestions.length > 0 ? (
                    <p className="muted">
                      Posible relación con: {suggestions.map((s) => `${s.card.petName} (${s.reasons.join(', ')})`).join(' · ')}.
                      Es solo una sugerencia; el propietario debe confirmar.
                    </p>
                  ) : null;
                })()
              ) : null}

              {card.kind === 'extraviada' ? (
                <div className="controls">
                  <button type="button" className="pp-btn alt" onClick={() => setSightingFor(sightingFor === card.id ? null : card.id)}>
                    Reportar avistamiento
                  </button>
                  <button type="button" className="pp-btn alt" onClick={() => void shareCard(card)}>
                    <Share2 size={16} aria-hidden="true" /> Compartir enlace
                  </button>
                </div>
              ) : null}

              {card.kind === 'extraviada' && sightingFor === card.id ? (
                <form onSubmit={(e) => { e.preventDefault(); void submitSighting(card.id); }}>
                  <label>Zona donde la viste <input value={sighting.zone} onChange={(e) => setSighting({ ...sighting, zone: e.target.value })} /></label>
                  <label>Descripción <input value={sighting.notes} onChange={(e) => setSighting({ ...sighting, notes: e.target.value })} /></label>
                  <label>Tu contacto <input value={sighting.contact} onChange={(e) => setSighting({ ...sighting, contact: e.target.value })} /></label>
                  <button type="submit" className="pp-btn" disabled={submitting}>Enviar avistamiento al propietario</button>
                </form>
              ) : null}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
