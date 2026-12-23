import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  ExternalLink,
  Phone,
  Printer,
  QrCode,
  ShieldAlert,
} from 'lucide-react';
import type {
  Clinic,
  LostPetReport,
  LostPetSighting,
  PetPassport,
  PetSpecies,
} from '../../types/zoovioPet';

interface LostPetEmergencySectionProps {
  demo?: boolean;
  activePetId: string;
  activePetName: string;
  activePetSpecies: PetSpecies;
  activePetBreed: string;
  activePetPhotoUrl: string;
  activePassport: PetPassport | null;
  lostReports: LostPetReport[];
  sightingsByReportId: Record<string, LostPetSighting[]>;
  clinics: Clinic[];
  onCreateLostReport: (draft: {
    petId: string;
    petName: string;
    species: PetSpecies;
    breed: string;
    photoUrl: string;
    physicalTraits: string;
    lostDate: string;
    lastSeenZone: string;
    contactPhone: string;
    rewardNote: string;
  }) => Promise<LostPetReport>;
  onMarkLostReportFound: (report: LostPetReport) => Promise<void>;
  onOpenLostPublicPreview: (reportId: string) => void;
  onOpenQuickEmergencyQr: () => void;
  onContactClinicChat: (clinic: Clinic, contextNote: string) => Promise<void> | void;
  onGoToReservations: () => void;
}

export function LostPetEmergencySection({
  demo = false,
  activePetId,
  activePetName,
  activePetSpecies,
  activePetBreed,
  activePetPhotoUrl,
  activePassport,
  lostReports,
  sightingsByReportId,
  onCreateLostReport,
  onMarkLostReportFound,
  onOpenLostPublicPreview,
  onOpenQuickEmergencyQr,
}: LostPetEmergencySectionProps) {
  const todayIso = new Date().toISOString().slice(0, 10);
  const [lostDate, setLostDate] = useState(todayIso);
  const [lastSeenZone, setLastSeenZone] = useState('');
  const [physicalTraits, setPhysicalTraits] = useState(activePassport?.physicalTraits || '');
  const [contactPhone, setContactPhone] = useState(activePassport?.emergencyContactPhone || '');
  const [rewardNote, setRewardNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState('');

  React.useEffect(() => {
    setPhysicalTraits(activePassport?.physicalTraits || '');
    setContactPhone(activePassport?.emergencyContactPhone || '');
  }, [activePetId, activePassport?.physicalTraits, activePassport?.emergencyContactPhone]);

  const activeReport = useMemo(
    () =>
      lostReports.find((r) => r.petId === activePetId && r.status === 'activo') || null,
    [lostReports, activePetId]
  );

  const handleSubmitLostReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lastSeenZone.trim()) {
      setFeedback('Indica el barrio o zona aproximada donde fue vista por última vez.');
      return;
    }
    setSubmitting(true);
    setFeedback('');
    try {
      const created = await onCreateLostReport({
        petId: activePetId,
        petName: activePetName,
        species: activePetSpecies,
        breed: activePetBreed === 'Por completar' ? '' : activePetBreed,
        photoUrl: activePetPhotoUrl,
        physicalTraits: physicalTraits.trim(),
        lostDate,
        lastSeenZone: lastSeenZone.trim(),
        contactPhone: contactPhone.trim(),
        rewardNote: rewardNote.trim(),
      });
      setLastSeenZone('');
      setRewardNote('');
      setFeedback(
        demo ? 'Alerta simulada en esta sesión. No se creó ningún enlace público.' : `Alerta pública segura activada (${created.id}). No expone tu dirección exacta ni tu correo.`
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'No se pudo publicar la alerta.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyLostLink = async (reportId: string) => {
    const shareUrl = `${window.location.origin}/?lost=${encodeURIComponent(reportId)}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setFeedback('Enlace seguro de búsqueda copiado al portapapeles.');
    } catch {
      setFeedback(`Enlace listo para compartir: ${shareUrl}`);
    }
  };

  const activeSightings = activeReport ? sightingsByReportId[activeReport.id] || [] : [];

  return (
    <div className="zp-stack">
      {feedback ? (
        <p className="quick-summary-status" role="status">
          {feedback}
        </p>
      ) : null}

      {/* 1. Lost Pet Mode & Safe Sharing (§6.16) */}
      <section className="card" aria-labelledby="zpLostPetTitle">
        <div className="bar">
          <div>
            <h2 id="zpLostPetTitle">
              <ShieldAlert size={18} aria-hidden="true" /> Modo mascota extraviada: {activePetName}
            </h2>
            <p className="muted completeness-meta">
              {demo ? 'Practica con datos ficticios. La demo no publica alertas ni comparte ubicación, teléfono o enlaces.' : 'Genera un enlace público seguro con foto, señas y zona aproximada (oculta dirección exacta de residencia y correo).'}
            </p>
          </div>
          {activeReport && !demo ? (
            <div className="controls">
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => onOpenLostPublicPreview(activeReport.id)}
              >
                <ExternalLink size={15} aria-hidden="true" />
                Ver ficha pública
              </button>
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => void handleCopyLostLink(activeReport.id)}
              >
                <Copy size={15} aria-hidden="true" />
                Copiar enlace
              </button>
              <button type="button" className="pp-btn alt" onClick={() => window.print()}>
                <Printer size={15} aria-hidden="true" />
                Imprimir cartel
              </button>
            </div>
          ) : null}
        </div>

        {activeReport ? (
          <div className="zp-lost-active-panel">
            <div className="zp-alert-banner is-danger">
              <div className="zp-alert-banner-main">
                <AlertTriangle size={20} aria-hidden="true" />
                <div>
                  <strong>{demo ? 'Simulación activa desde' : 'Alerta activa desde'} {activeReport.lostDate}</strong>
                  <p className="muted">
                    Zona aproximada: {activeReport.lastSeenZone} · Contacto:{' '}
                    {activeReport.contactPhone || 'Mediante enlace seguro'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                className="pp-btn"
                onClick={() => void onMarkLostReportFound(activeReport)}
              >
                <CheckCircle2 size={15} aria-hidden="true" />
                Marcar como encontrada
              </button>
            </div>

            <h3>Avistamientos reportados ({activeSightings.length})</h3>
            {activeSightings.length === 0 ? (
              <p className="muted">
                {demo ? 'La demo no recibe avisos externos.' : 'Aún no se han recibido reportes de avistamiento. Comparte el enlace seguro o el QR de emergencia.'}
              </p>
            ) : (
              <div className="zp-list">
                {activeSightings.map((sg) => (
                  <article key={sg.id} className="zp-list-row">
                    <div className="zp-list-main">
                      <strong>
                        {sg.zone} · Reportado por {sg.reporterName}
                      </strong>
                      <p className="muted tabular-nums">
                        {sg.observedAtIso.slice(0, 10)} · Tel/contacto: {sg.reporterContact}
                      </p>
                      <p className="visit-notes">{sg.notes}</p>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmitLostReport(e)} className="zp-form-panel">
            <h3>Activar reporte público de búsqueda</h3>
            <div className="wizard-two-col">
              <label className="pp-label">
                Barrio o zona aproximada donde se extravió (sin dirección exacta) *
                <input
                  type="text"
                  className="pp-input"
                  required
                  maxLength={140}
                  placeholder="Ej. Parque Virrey / Chapinero Norte, Bogotá"
                  value={lastSeenZone}
                  onChange={(e) => setLastSeenZone(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Fecha de extravío
                <input
                  type="date"
                  className="pp-input"
                  required
                  value={lostDate}
                  onChange={(e) => setLostDate(e.target.value)}
                />
              </label>
            </div>

            <div className="wizard-two-col">
              <label className="pp-label">
                Teléfono autorizado para reportes
                <input
                  type="text"
                  className="pp-input"
                  maxLength={40}
                  placeholder="Ej. 310 555 0142"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                />
              </label>
              <label className="pp-label">
                Nota o incentivo (opcional)
                <input
                  type="text"
                  className="pp-input"
                  maxLength={120}
                  placeholder="Ej. Tiene collar azul y placa QR"
                  value={rewardNote}
                  onChange={(e) => setRewardNote(e.target.value)}
                />
              </label>
            </div>

            <label className="pp-label">
              Señas físicas visibles para reconocimiento
              <input
                type="text"
                className="pp-input"
                maxLength={240}
                value={physicalTraits}
                onChange={(e) => setPhysicalTraits(e.target.value)}
              />
            </label>

            <div className="controls">
              <button type="submit" className="pp-btn" disabled={submitting}>
                {demo ? 'Simular alerta de extravío' : submitting ? 'Publicando alerta…' : `Activar alerta pública de ${activePetName}`}
              </button>
            </div>
          </form>
        )}
      </section>

      {/* 2. Emergency Card & Nearest Veterinary Clinics (§6.18) */}
      <section className="card" aria-labelledby="zpEmergencySectionTitle">
        <div className="bar">
          <div>
            <h2 id="zpEmergencySectionTitle">
              <Phone size={18} aria-hidden="true" /> Tarjeta de emergencia
            </h2>
            <p className="muted completeness-meta">
              Datos vitales de {activePetName} para atención inmediata y acceso QR.
            </p>
          </div>
          <div className="controls">
            <button type="button" className="pp-btn" onClick={onOpenQuickEmergencyQr}>
              <QrCode size={15} aria-hidden="true" />
              Mostrar QR emergencia
            </button>
          </div>
        </div>

        <div className="zp-emergency-summary">
          <div>
            <strong>Alergias declaradas</strong>
            <p className="muted">
              {activePassport?.allergies && activePassport.allergies.length > 0
                ? activePassport.allergies.join(', ')
                : activePassport?.noKnownAllergies
                ? 'Sin alergias conocidas'
                : 'No confirmadas — informar en triage'}
            </p>
          </div>
          <div>
            <strong>Medicación permanente</strong>
            <p className="muted">
              {activePassport?.permanentMedications &&
              activePassport.permanentMedications.length > 0
                ? activePassport.permanentMedications.join(', ')
                : 'Ninguna registrada'}
            </p>
          </div>
          <div>
            <strong>Contacto de emergencia</strong>
            <p className="muted">
              {[activePassport?.emergencyContactName, activePassport?.emergencyContactPhone]
                .filter(Boolean)
                .join(' · ') || 'Pendiente por configurar en Identificación QR'}
            </p>
          </div>
        </div>

      </section>
    </div>
  );
}
