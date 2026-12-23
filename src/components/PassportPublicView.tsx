import { SafeImage } from './SafeImage';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, ShieldAlert, ShieldCheck } from 'lucide-react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { safeLookupId } from '../lib/signatureExperience';
import { db } from '../lib/firebase';
import {
  ACCESS_LEVEL_META,
  loadLocalQrTokens,
  resolveEffectiveQrVisibility,
} from '../lib/passport';
import { calculateAgeLabel } from '../lib/files';
import type { QrAccessToken } from '../types/zoovioPet';
import { AppFooter } from './shell/AppFooter';

interface PassportPublicViewProps {
  tokenId: string;
  isAuthenticated?: boolean;
  onExitPublicView: () => void;
}

export function PassportPublicView({
  tokenId,
  isAuthenticated = false,
  onExitPublicView,
}: PassportPublicViewProps) {
  const [loading, setLoading] = useState(true);
  const [tokenData, setTokenData] = useState<QrAccessToken | null>(null);
  const [errorReason, setErrorReason] = useState('');

  useEffect(() => {
    let active = true;
    const resolveToken = async () => {
      setLoading(true);
      setErrorReason('');
      setTokenData(null);

      if (!safeLookupId(tokenId, 16)) {
        setErrorReason('El enlace de verificación no es válido o está incompleto.');
        setTokenData(null);
        setLoading(false);
        return;
      }

      if (isAuthenticated) {
        const localFound = loadLocalQrTokens().find((t) => t.tokenId === tokenId);
        if (localFound) {
          if (!active) return;
          if (localFound.revoked) {
            setErrorReason('Este código QR fue revocado por el propietario.');
            setTokenData(null);
          } else if (!(Date.parse(localFound.expiresAtIso) > Date.now())) {
            setErrorReason('Este enlace temporal ha expirado.');
            setTokenData(null);
          } else {
            setTokenData(localFound);
          }
          setLoading(false);
          return;
        }
      }

      // Resolve from Firestore public verification collection (enforces >=16 char tokenId, !revoked, !expired)
      try {
        const snap = await getDocFromServer(doc(db, 'qrAccessTokens', tokenId));
        if (!active) return;
        if (!snap.exists()) {
          const localFallback = !isAuthenticated
            ? loadLocalQrTokens().find((t) => t.tokenId === tokenId)
            : undefined;
          if (localFallback) {
            if (localFallback.revoked) {
              setErrorReason('Este código QR fue revocado por el propietario.');
              setTokenData(null);
            } else if (!(Date.parse(localFallback.expiresAtIso) > Date.now())) {
              setErrorReason('Este enlace temporal ha expirado.');
              setTokenData(null);
            } else {
              setTokenData(localFallback);
            }
          } else {
            setErrorReason('La identificación solicitada no existe, fue revocada o ha expirado.');
            setTokenData(null);
          }
        } else {
          const data = snap.data() as Omit<QrAccessToken, 'id'>;
          if (data.revoked) {
            setErrorReason('Este código QR fue revocado por el propietario.');
            setTokenData(null);
          } else if (!(Date.parse(data.expiresAtIso) > Date.now())) {
            setErrorReason('Este enlace temporal ha expirado.');
            setTokenData(null);
          } else {
            setTokenData({ id: snap.id, ...data });
          }
        }
      } catch {
        if (!active) return;
        const localFallback = !isAuthenticated
          ? loadLocalQrTokens().find((t) => t.tokenId === tokenId)
          : undefined;
        if (localFallback && !localFallback.revoked && new Date(localFallback.expiresAtIso).getTime() > Date.now()) {
          setTokenData(localFallback);
        } else {
          setErrorReason(
            'Acceso no disponible: el código QR fue revocado, expiró o no cuentas con autorización para verlo.'
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    };

    void resolveToken();
    return () => {
      active = false;
    };
  }, [tokenId, isAuthenticated]);

  useEffect(() => {
    if (!tokenData) return;
    const expire = () => {
      if (!(Date.parse(tokenData.expiresAtIso) > Date.now())) {
        setTokenData(null);
        setErrorReason('Este enlace temporal ha expirado.');
      }
    };
    const timer = window.setTimeout(expire, Math.max(0, Math.min(2_147_000_000, Date.parse(tokenData.expiresAtIso) - Date.now() + 20)));
    document.addEventListener('visibilitychange', expire);
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', expire); };
  }, [tokenData]);

  useEffect(() => {
    if (!tokenData || tokenData.revoked) return;
    void fetch('/api/pet/qr-scan', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tokenId: tokenData.tokenId }),
    }).catch(() => {
      // Ignore scan ping telemetry failure
    });
  }, [tokenData?.tokenId]);

  return (
    <main className="zoovio-main">
      <section className="card public-passport-card" aria-labelledby="publicPassportHeading">
        <div className="bar">
          <div>
            <div className="tag">Verificación de Identificación QR · Zoovio Pet</div>
            <h1 id="publicPassportHeading" className="public-passport-title">
              {tokenData ? `Identificación QR de ${tokenData.petName}` : 'Verificación de acceso'}
            </h1>
          </div>
          <button type="button" className="pp-btn alt" onClick={onExitPublicView}>
            <ArrowLeft size={16} aria-hidden="true" />
            Volver a Zoovio Pet
          </button>
        </div>

        {loading ? (
          <p className="muted">Verificando vigencia y permisos del enlace seguro…</p>
        ) : errorReason || !tokenData ? (
          <div className="vaccine-alert-panel" role="alert">
            <p className="vaccine-alert-heading">
              <ShieldAlert size={18} aria-hidden="true" /> Enlace no válido o revocado
            </p>
            <p className="vaccine-alert-subtitle">{errorReason}</p>
          </div>
        ) : (
          <div className="public-passport-body">
            <p className="public-access-banner">
              <ShieldCheck size={16} aria-hidden="true" />{' '}
              Nivel autorizado: <strong>{ACCESS_LEVEL_META[tokenData.accessLevel].label}</strong> ·{' '}
              ID: <span className="tabular-nums">{tokenData.passportCode}</span> · Vigente hasta:{' '}
              {new Date(tokenData.expiresAtIso).toLocaleString('es-CO')}
            </p>

            {(() => {
              const effVis = resolveEffectiveQrVisibility(tokenData.publicVisibility);
              const isLimited = tokenData.accessLevel === 'publico_limitado';
              return (
                <>
                  <div className="passport-identity-header">
                    {(!isLimited || effVis.showPhoto) ? (
                      <SafeImage src={tokenData.petPhotoUrl} alt={`Foto de ${tokenData.petName}`} fallbackLabel={tokenData.petName} className="passport-photo" />
                    ) : null}
                    <div>
                      <h2>{tokenData.petName}</h2>
                      <p className="muted">
                        Especie: {tokenData.petSpecies}
                        {tokenData.accessLevel !== 'publico_limitado'
                          ? ` · ${tokenData.petBreed || 'Sin raza'} · ${tokenData.petSex || ''}`
                          : ''}
                      </p>
                      {tokenData.accessLevel !== 'publico_limitado' && tokenData.petBirthDate ? (
                        <p className="muted tabular-nums">
                          Edad: {calculateAgeLabel(tokenData.petBirthDate)}
                          {tokenData.petWeightLabel ? ` · Peso: ${tokenData.petWeightLabel}` : ''}
                        </p>
                      ) : null}
                    </div>
                  </div>

                  <dl className="passport-dl">
                    {!isLimited || effVis.showPhysicalTraits ? (
                      <div>
                        <dt>Señas físicas distintivas</dt>
                        <dd>{tokenData.physicalTraits || 'No registradas'}</dd>
                      </div>
                    ) : null}
                    {!isLimited || effVis.showEmergencyContact ? (
                      <div>
                        <dt>Contacto de emergencia autorizado</dt>
                        <dd>{tokenData.emergencyContactLine}</dd>
                      </div>
                    ) : null}
                    {tokenData.habitualClinic && (!isLimited || effVis.showHabitualClinic) ? (
                      <div>
                        <dt>Veterinaria habitual</dt>
                        <dd>{tokenData.habitualClinic}</dd>
                      </div>
                    ) : null}
                    {tokenData.accessLevel !== 'publico_limitado' && tokenData.microchip ? (
                      <div>
                        <dt>Microchip</dt>
                        <dd className="tabular-nums">{tokenData.microchip}</dd>
                      </div>
                    ) : null}
                  </dl>

                  {!isLimited || effVis.showAllergies ? (
                    <div className="passport-info-box">
                      <h3>Alergias relevantes</h3>
                      {tokenData.allergiesSummary.length > 0 ? (
                        <ul className="passport-list">
                          {tokenData.allergiesSummary.map((a, i) => (
                            <li key={i}>{a}</li>
                          ))}
                        </ul>
                      ) : (
                        <p className="muted">Sin alergias declaradas en este enlace.</p>
                      )}
                    </div>
                  ) : null}
                </>
              );
            })()}

            {tokenData.accessLevel !== 'publico_limitado' ? (
              <>
                <div className="passport-info-box">
                  <h3>Condiciones crónicas y medicación</h3>
                  <p>
                    <strong>Enfermedades crónicas:</strong>{' '}
                    {tokenData.chronicSummary.length > 0
                      ? tokenData.chronicSummary.join(', ')
                      : 'Ninguna registrada'}
                  </p>
                  <p>
                    <strong>Medicamentos permanentes:</strong>{' '}
                    {tokenData.medicationsSummary.length > 0
                      ? tokenData.medicationsSummary.join(', ')
                      : 'Ninguno registrado'}
                  </p>
                </div>

                <div className="passport-info-box">
                  <h3>Vacunas registradas</h3>
                  {tokenData.vaccinesSummary.length > 0 ? (
                    <ul className="passport-list">
                      {tokenData.vaccinesSummary.map((v, i) => (
                        <li key={i}>{v}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="muted">Sin vacunas listadas.</p>
                  )}
                </div>
              </>
            ) : (
              <p className="muted">
                Por privacidad, el historial clínico detallado, microchip y vacunas permanecen ocultos en el modo público limitado.
              </p>
            )}

            {tokenData.accessLevel === 'veterinario' ? (
              <div className="passport-info-box">
                <h3>Resumen de consultas y eventos recientes</h3>
                {tokenData.recentClinicalSummary.length > 0 ? (
                  <ul className="passport-list">
                    {tokenData.recentClinicalSummary.map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted">Sin eventos clínicos recientes.</p>
                )}
              </div>
            ) : null}
          </div>
        )}
      </section>
      <AppFooter compact />
    </main>
  );
}
