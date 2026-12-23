import { SafeImage } from './SafeImage';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, MapPin, Phone, Send, ShieldAlert } from 'lucide-react';
import { addDoc, collection, doc, getDocFromServer, serverTimestamp } from 'firebase/firestore';
import { safeLookupId } from '../lib/signatureExperience';
import { db } from '../lib/firebase';
import {
  sanitizeLostPetPublicCard,
  validateLostSightingInput,
} from '../lib/zoovioPet';
import type { LostPetReport } from '../types/zoovioPet';
import { AppFooter } from './shell/AppFooter';

interface LostPetPublicViewProps {
  reportId: string;
  localReportsFallback?: LostPetReport[];
  onSubmitLocalSighting?: (
    reportId: string,
    draft: {
      reporterName: string;
      reporterContact: string;
      zone: string;
      notes: string;
    }
  ) => void;
  onExitPublicView: () => void;
}

export function LostPetPublicView({
  reportId,
  localReportsFallback = [],
  onSubmitLocalSighting,
  onExitPublicView,
}: LostPetPublicViewProps) {
  const [loading, setLoading] = useState(true);
  const [report, setReport] = useState<LostPetReport | null>(null);
  const [errorReason, setErrorReason] = useState('');

  const [reporterName, setReporterName] = useState('');
  const [reporterContact, setReporterContact] = useState('');
  const [zone, setZone] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [sightingFeedback, setSightingFeedback] = useState('');

  useEffect(() => {
    let active = true;
    const loadReport = async () => {
      setLoading(true);
      setErrorReason('');
      setReport(null);
      if (!safeLookupId(reportId, 12)) {
        setErrorReason('El enlace de reporte de extravío no es válido.');
        setLoading(false);
        return;
      }

      const localMatch = localReportsFallback.find((r) => r.id === reportId);
      if (localMatch) {
        if (!active) return;
        setReport(localMatch);
        setLoading(false);
        return;
      }

      try {
        const snap = await getDocFromServer(doc(db, 'lostPetReports', reportId));
        if (!active) return;
        if (!snap.exists()) {
          setErrorReason('No se encontró una alerta activa para este enlace.');
          setReport(null);
        } else {
          setReport({ id: snap.id, ...(snap.data() as Omit<LostPetReport, 'id'>) });
        }
      } catch {
        if (!active) return;
        setErrorReason('La alerta de extravío ya fue cerrada o no se encuentra disponible.');
      } finally {
        if (active) setLoading(false);
      }
    };

    void loadReport();
    return () => {
      active = false;
    };
  }, [reportId, localReportsFallback]);

  const safeCard = report ? sanitizeLostPetPublicCard(report) : null;

  const handleSubmitSighting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!safeCard || safeCard.status !== 'activo') return;
    const check = validateLostSightingInput({
      reporterName,
      reporterContact,
      zone,
      notes,
    });
    if (!check.valid) {
      setSightingFeedback(check.error || 'Revisa los datos ingresados.');
      return;
    }

    setSubmitting(true);
    setSightingFeedback('');
    try {
      const localMatch = localReportsFallback.find((r) => r.id === reportId);
      if (localMatch && onSubmitLocalSighting) {
        onSubmitLocalSighting(reportId, {
          reporterName: reporterName.trim() || 'Ciudadano',
          reporterContact: reporterContact.trim(),
          zone: zone.trim(),
          notes: notes.trim(),
        });
      } else {
        await addDoc(collection(db, 'lostPetReports', reportId, 'sightings'), {
          reportId,
          reporterName: (reporterName.trim() || 'Ciudadano').slice(0, 80),
          reporterContact: reporterContact.trim().slice(0, 80),
          zone: zone.trim().slice(0, 120),
          notes: notes.trim().slice(0, 400),
          observedAtIso: new Date().toISOString(),
          createdAt: serverTimestamp(),
        });
      }
      setReporterName('');
      setReporterContact('');
      setZone('');
      setNotes('');
      setSightingFeedback(
        '¡Gracias! Tu reporte de avistamiento fue enviado directamente al propietario.'
      );
    } catch {
      setSightingFeedback('No fue posible registrar el avistamiento en este momento.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="zoovio-main">
      <section className="card public-passport-card" aria-labelledby="publicLostHeading">
        <div className="bar">
          <div>
            <div className="tag">Alerta Pública Segura · Zoovio Pet</div>
            <h1 id="publicLostHeading" className="public-passport-title">
              {safeCard ? `Se busca a ${safeCard.petName}` : 'Búsqueda de mascota'}
            </h1>
          </div>
          <button type="button" className="pp-btn alt" onClick={onExitPublicView}>
            <ArrowLeft size={16} aria-hidden="true" />
            Ir a Zoovio Pet
          </button>
        </div>

        {loading ? (
          <p className="muted">Cargando ficha segura de búsqueda…</p>
        ) : errorReason || !safeCard ? (
          <div className="vaccine-alert-panel" role="alert">
            <p className="vaccine-alert-heading">
              <ShieldAlert size={18} aria-hidden="true" /> Alerta no disponible
            </p>
            <p className="vaccine-alert-subtitle">{errorReason}</p>
          </div>
        ) : (
          <div className="public-passport-body">
            {safeCard.status !== 'activo' ? (
              <p className="quick-summary-status" role="status">
                Esta mascota ya fue marcada como encontrada. Agradecemos tu apoyo.
              </p>
            ) : null}

            <div className="passport-identity-header">
              <SafeImage src={safeCard.photoUrl} alt={`Foto de ${safeCard.petName}`} fallbackLabel={safeCard.petName} className="passport-photo" />
              <div>
                <h2>{safeCard.petName}</h2>
                <p className="muted">
                  {safeCard.species}
                  {safeCard.breed ? ` · ${safeCard.breed}` : ''} · Extraviada desde:{' '}
                  <span className="tabular-nums">{safeCard.lostDate}</span>
                </p>
                <p className="muted">
                  <MapPin size={14} aria-hidden="true" /> Zona aproximada:{' '}
                  <strong>{safeCard.lastSeenZone}</strong>
                </p>
              </div>
            </div>

            <dl className="passport-dl">
              <div>
                <dt>Señas físicas distintivas</dt>
                <dd>{safeCard.physicalTraits || 'Sin señas adicionales'}</dd>
              </div>
              {safeCard.contactPhone ? (
                <div>
                  <dt>Teléfono de contacto autorizado</dt>
                  <dd className="tabular-nums">
                    <Phone size={14} aria-hidden="true" /> {safeCard.contactPhone}
                  </dd>
                </div>
              ) : null}
              {safeCard.rewardNote ? (
                <div>
                  <dt>Información adicional</dt>
                  <dd>{safeCard.rewardNote}</dd>
                </div>
              ) : null}
            </dl>

            <p className="muted">
              Por seguridad del propietario, este enlace público omite direcciones exactas de residencia y correos personales.
            </p>

            {safeCard.status === 'activo' ? (
              <form onSubmit={(e) => void handleSubmitSighting(e)} className="zp-form-panel">
                <h3>¿La viste recientemente? Reportar avistamiento al propietario</h3>
                <div className="wizard-two-col">
                  <label className="pp-label">
                    Tu nombre (opcional)
                    <input
                      type="text"
                      className="pp-input"
                      maxLength={80}
                      placeholder="Ej. Laura"
                      value={reporterName}
                      onChange={(e) => setReporterName(e.target.value)}
                    />
                  </label>
                  <label className="pp-label">
                    Teléfono o medio de contacto *
                    <input
                      type="text"
                      className="pp-input"
                      required
                      maxLength={80}
                      placeholder="Ej. 300 555 0199"
                      value={reporterContact}
                      onChange={(e) => setReporterContact(e.target.value)}
                    />
                  </label>
                </div>

                <label className="pp-label">
                  Zona / referencia donde la viste *
                  <input
                    type="text"
                    className="pp-input"
                    required
                    maxLength={120}
                    placeholder="Ej. Calle 85 con Carrera 15, cerca al parque"
                    value={zone}
                    onChange={(e) => setZone(e.target.value)}
                  />
                </label>

                <label className="pp-label">
                  Detalles del avistamiento *
                  <textarea
                    className="pp-textarea"
                    required
                    maxLength={400}
                    placeholder="Ej. Tenía collar azul, caminaba hacia el oriente hace 15 minutos."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </label>

                {sightingFeedback ? (
                  <p className="quick-summary-status" role="status">
                    {sightingFeedback}
                  </p>
                ) : null}

                <div className="controls">
                  <button type="submit" className="pp-btn" disabled={submitting}>
                    <Send size={15} aria-hidden="true" />
                    {submitting ? 'Enviando reporte…' : 'Enviar avistamiento'}
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        )}
      </section>
      <AppFooter compact />
    </main>
  );
}
