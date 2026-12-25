import { SafeImage } from './SafeImage';
import React, { useEffect, useState } from 'react';
import { ArrowLeft, Check, Copy, LogIn, Phone, ShieldAlert, ShieldCheck } from 'lucide-react';
import { doc, getDocFromServer } from 'firebase/firestore';
import { safeLookupId } from '../lib/signatureExperience';
import { db } from '../lib/firebase';
import {
  ACCESS_LEVEL_META,
  loadLocalQrTokens,
  resolveEffectiveQrVisibility,
} from '../lib/passport';
import {
  qrAccessRequiresAuthentication,
  toAuthorizedQrPassport,
  toPublicLimitedQrPassport,
} from '../lib/qrPassportAccess';
import { calculateAgeLabel } from '../lib/files';
import type { QrAccessToken } from '../types/zoovioPet';
import { AppFooter } from './shell/AppFooter';

interface PassportPublicViewProps {
  tokenId: string;
  isAuthenticated?: boolean;
  getIdToken?: () => Promise<string | null | undefined>;
  onRequestSignIn?: () => void;
  onExitPublicView: () => void;
}

function asTokenRecord(data: Record<string, unknown>, tokenId: string): QrAccessToken {
  return toAuthorizedQrPassport(tokenId, data, { includeOwnerIdentifiers: true });
}

export function PassportPublicView({
  tokenId,
  isAuthenticated = false,
  getIdToken,
  onRequestSignIn,
  onExitPublicView,
}: PassportPublicViewProps) {
  const [loading, setLoading] = useState(true);
  const [tokenData, setTokenData] = useState<QrAccessToken | null>(null);
  const [errorReason, setErrorReason] = useState('');
  const [requiresAuth, setRequiresAuth] = useState(false);
  const [authPetName, setAuthPetName] = useState('');
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyVerifiedLink = async () => {
    if (typeof window === 'undefined' || !navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // Ignore clipboard permission errors
    }
  };

  useEffect(() => {
    let active = true;
    const resolveToken = async () => {
      setLoading(true);
      setErrorReason('');
      setTokenData(null);
      setRequiresAuth(false);
      setAuthPetName('');

      if (!safeLookupId(tokenId, 16)) {
        setErrorReason('El enlace de verificación no es válido o está incompleto.');
        setTokenData(null);
        setLoading(false);
        return;
      }

      const applyLiveToken = (raw: Record<string, unknown>, sourceId: string) => {
        if (raw.revoked === true) {
          setErrorReason('Este código QR fue revocado por el propietario.');
          setTokenData(null);
          return;
        }
        if (!(Date.parse(String(raw.expiresAtIso || '')) > Date.now())) {
          setErrorReason('Este enlace temporal ha expirado.');
          setTokenData(null);
          return;
        }
        if (!isAuthenticated && qrAccessRequiresAuthentication(raw.accessLevel)) {
          setRequiresAuth(true);
          setAuthPetName(typeof raw.petName === 'string' ? raw.petName : '');
          setTokenData(null);
          return;
        }
        if (!isAuthenticated) {
          const publicToken = toPublicLimitedQrPassport(sourceId, raw);
          setTokenData({
            ...publicToken,
            petId: '',
            ownerId: '',
          });
          return;
        }
        setTokenData(asTokenRecord(raw, sourceId));
      };

      if (isAuthenticated) {
        const localFound = loadLocalQrTokens().find((t) => t.tokenId === tokenId);
        if (localFound) {
          if (!active) return;
          applyLiveToken(localFound as unknown as Record<string, unknown>, tokenId);
          setLoading(false);
          return;
        }
      }

      if (!isAuthenticated) {
        try {
          const response = await fetch(`/api/pet/qr-passport/${encodeURIComponent(tokenId)}`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            cache: 'no-store',
          });
          if (!active) return;
          if (response.status === 401) {
            const body = (await response.json().catch(() => ({}))) as {
              requiresAuth?: boolean;
              petName?: string;
            };
            setRequiresAuth(true);
            setAuthPetName(typeof body.petName === 'string' ? body.petName : '');
            setTokenData(null);
            setLoading(false);
            return;
          }
          if (!response.ok) {
            setErrorReason('La identificación solicitada no existe, fue revocada o ha expirado.');
            setTokenData(null);
            setLoading(false);
            return;
          }
          const body = (await response.json()) as { token?: Record<string, unknown> };
          if (!body.token) {
            setErrorReason('La identificación solicitada no existe, fue revocada o ha expirado.');
            setTokenData(null);
          } else {
            applyLiveToken(body.token, tokenId);
          }
        } catch {
          if (!active) return;
          setErrorReason(
            'Acceso no disponible: el código QR fue revocado, expiró o no cuentas con autorización para verlo.'
          );
        } finally {
          if (active) setLoading(false);
        }
        return;
      }

      try {
        const snap = await getDocFromServer(doc(db, 'qrAccessTokens', tokenId));
        if (!active) return;
        if (!snap.exists()) {
          const idToken = getIdToken ? await getIdToken() : null;
          const response = await fetch(`/api/pet/qr-passport/${encodeURIComponent(tokenId)}`, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
            },
            cache: 'no-store',
          });
          if (!active) return;
          if (response.status === 401) {
            setRequiresAuth(true);
            setTokenData(null);
          } else if (!response.ok) {
            setErrorReason('La identificación solicitada no existe, fue revocada o ha expirado.');
            setTokenData(null);
          } else {
            const body = (await response.json()) as { token?: Record<string, unknown> };
            if (!body.token) {
              setErrorReason('La identificación solicitada no existe, fue revocada o ha expirado.');
              setTokenData(null);
            } else {
              applyLiveToken(body.token, tokenId);
            }
          }
        } else {
          applyLiveToken(snap.data() as Record<string, unknown>, snap.id);
        }
      } catch {
        if (!active) return;
        try {
          const idToken = getIdToken ? await getIdToken() : null;
          const response = await fetch(`/api/pet/qr-passport/${encodeURIComponent(tokenId)}`, {
            method: 'GET',
            headers: {
              Accept: 'application/json',
              ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
            },
            cache: 'no-store',
          });
          if (!active) return;
          if (response.status === 401) {
            setRequiresAuth(true);
            setTokenData(null);
          } else if (response.ok) {
            const body = (await response.json()) as { token?: Record<string, unknown> };
            if (body.token) applyLiveToken(body.token, tokenId);
            else {
              setErrorReason(
                'Acceso no disponible: el código QR fue revocado, expiró o no cuentas con autorización para verlo.'
              );
            }
          } else {
            setErrorReason(
              'Acceso no disponible: el código QR fue revocado, expiró o no cuentas con autorización para verlo.'
            );
          }
        } catch {
          if (!active) return;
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
  }, [tokenId, isAuthenticated, getIdToken]);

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
              {tokenData
                ? `Identificación QR de ${tokenData.petName}`
                : requiresAuth
                ? `Acceso protegido${authPetName ? ` · ${authPetName}` : ''}`
                : 'Verificación de acceso'}
            </h1>
          </div>
          <div className="controls">
            {tokenData ? (
              <button type="button" className="pp-btn alt" onClick={() => void handleCopyVerifiedLink()}>
                {copiedLink ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                {copiedLink ? 'Enlace copiado' : 'Copiar enlace'}
              </button>
            ) : null}
            <button type="button" className="pp-btn alt" onClick={onExitPublicView}>
              <ArrowLeft size={16} aria-hidden="true" />
              Volver a Zoovio Pet
            </button>
          </div>
        </div>

        {loading ? (
          <p className="muted">Verificando vigencia y permisos del enlace seguro…</p>
        ) : requiresAuth ? (
          <div className="vaccine-alert-panel" role="status">
            <p className="vaccine-alert-heading">
              <ShieldAlert size={18} aria-hidden="true" /> Inicia sesión para ver este enlace
            </p>
            <p className="vaccine-alert-subtitle">
              Los códigos QR de cuidador y veterinario incluyen datos clínicos y solo se abren con una cuenta verificada.
              Inicia sesión para continuar. El modo público de emergencia sigue disponible sin cuenta.
            </p>
            <div className="controls" style={{ marginTop: 12 }}>
              <button
                type="button"
                className="pp-btn"
                onClick={() => {
                  if (onRequestSignIn) onRequestSignIn();
                  else onExitPublicView();
                }}
              >
                <LogIn size={16} aria-hidden="true" />
                Iniciar sesión
              </button>
            </div>
          </div>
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
              const isVet = tokenData.accessLevel === 'veterinario';
              const publicPillars = [
                {
                  id: 'id',
                  label: 'Identificación',
                  value: tokenData.microchip && !isLimited ? `Microchip ${tokenData.microchip}` : `${tokenData.petName} · ${tokenData.petSpecies}`,
                },
                {
                  id: 'vax',
                  label: 'Vacunación',
                  value: isLimited ? 'Protegido por privacidad' : `${tokenData.vaccinesSummary.length} registrada(s)`,
                },
                {
                  id: 'bg',
                  label: 'Alergias y antecedentes',
                  value: isLimited && !effVis.showAllergies
                    ? 'Protegido por privacidad'
                    : tokenData.allergiesSummary.length > 0
                    ? `${tokenData.allergiesSummary.length} alerta(s)`
                    : 'Sin alergias declaradas',
                },
                {
                  id: 'emg',
                  label: 'Contacto emergencia',
                  value: isLimited && !effVis.showEmergencyContact ? 'Protegido por privacidad' : 'Disponible',
                },
                {
                  id: 'hist',
                  label: 'Historial autorizado',
                  value: isVet ? `${tokenData.recentClinicalSummary.length} evento(s)` : 'Solo acceso veterinario',
                },
              ];
              return (
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 mb-4">
                  {publicPillars.map((p) => (
                    <div
                      key={p.id}
                      className="rounded-lg border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3 py-2"
                    >
                      <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{p.label}</div>
                      <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate tabular-nums">{p.value}</div>
                    </div>
                  ))}
                </div>
              );
            })()}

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
                        <dd className="flex flex-wrap items-center gap-2">
                          <span>{tokenData.emergencyContactLine}</span>
                          {(() => {
                            const match = tokenData.emergencyContactLine.match(/\+?\d[\d\s\-()]{6,}\d/);
                            const digits = match ? match[0].replace(/[^\d+]/g, '') : '';
                            return digits ? (
                              <a
                                href={`tel:${digits}`}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-emerald-700 hover:bg-emerald-800 text-white transition-colors whitespace-nowrap shrink-0"
                              >
                                <Phone size={12} aria-hidden="true" />
                                Llamar ahora
                              </a>
                            ) : null;
                          })()}
                        </dd>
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
