import { AvatarInitial } from './AvatarInitial';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Ban,
  Camera,
  CameraOff,
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  History,
  Loader2,
  QrCode,
  RefreshCw,
  ScanLine,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { buildPassportVerificationUrl, generateQrDataUrl } from '../lib/passport';
import {
  clearRecentScannedQrHistory,
  decodeQrFromImageFile,
  decodeQrFromVideoElement,
  loadRecentScannedQrHistory,
  MAX_RECENT_QR_SCANS,
  parseQrTagPayload,
  playQrScanSuccessSound,
  recordRecentScannedQr,
  saveRecentScannedQrHistory,
  type RecentQrOrigin,
  type RecentScannedQrEntry,
} from '../lib/qrTagScanner';
import type { QrAccessToken } from '../types/zoovioPet';

type QuickQrModalTab = 'emergency' | 'scan';
type CameraState = 'idle' | 'starting' | 'scanning' | 'error';

export interface PassportCodeResolveResult {
  ok: boolean;
  tokenId?: string;
  message?: string;
}

interface QuickEmergencyQrModalProps {
  open: boolean;
  petName: string;
  petSpeciesLabel: string;
  petPhotoUrl: string;
  creating: boolean;
  token: QrAccessToken | null;
  emergencyProfile?: Pick<QrAccessToken, 'passportCode' | 'physicalTraits' | 'allergiesSummary' | 'habitualClinic' | 'emergencyContactLine'> | null;
  errorMsg: string;
  onClose: () => void;
  onRegenerate: () => void;
  onRevoke: (tok: QrAccessToken) => Promise<void>;
  onOpenPublicToken: (tokenId: string) => void;
  onResolvePassportCode: (passportCode: string) => Promise<PassportCodeResolveResult>;
}

export const QuickEmergencyQrModal: React.FC<QuickEmergencyQrModalProps> = ({
  open,
  petName,
  petSpeciesLabel,
  petPhotoUrl,
  creating,
  token,
  emergencyProfile,
  errorMsg,
  onClose,
  onRegenerate,
  onRevoke,
  onOpenPublicToken,
  onResolvePassportCode,
}) => {
  const [activeTab, setActiveTab] = useState<QuickQrModalTab>('emergency');
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [revoking, setRevoking] = useState(false);

  // QR scanner state
  const [cameraState, setCameraState] = useState<CameraState>('idle');
  const [cameraError, setCameraError] = useState('');
  const [manualInput, setManualInput] = useState('');
  const [scanError, setScanError] = useState('');
  const [scanStatus, setScanStatus] = useState('');
  const [isDecodingImage, setIsDecodingImage] = useState(false);
  const [isResolvingCode, setIsResolvingCode] = useState(false);
  const [recentScans, setRecentScans] = useState<RecentScannedQrEntry[]>(() =>
    loadRecentScannedQrHistory()
  );

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimerRef = useRef<number | null>(null);
  const isFrameBusyRef = useRef(false);
  const lastInvalidScanRef = useRef<{ value: string; at: number }>({ value: '', at: 0 });
  const resolvingRef = useRef(false);

  const verificationUrl = token ? buildPassportVerificationUrl(token.tokenId) : '';

  const stopCamera = useCallback(() => {
    if (scanTimerRef.current !== null) {
      window.clearInterval(scanTimerRef.current);
      scanTimerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop failure
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.pause();
      } catch {
        // Ignore pause error
      }
      videoRef.current.srcObject = null;
    }
    isFrameBusyRef.current = false;
    setCameraState((prev) => (prev === 'error' ? 'error' : 'idle'));
  }, []);

  const pushRecentScan = useCallback(
    (lookupValue: string, kind: 'token' | 'passport_code', origin: RecentQrOrigin) => {
      setRecentScans((prev) => {
        const next = recordRecentScannedQr(prev, { lookupValue, kind, origin });
        saveRecentScannedQrHistory(next);
        return next;
      });
    },
    []
  );

  const handleResolvedPayload = useCallback(
    async (rawPayload: string, origin: RecentQrOrigin) => {
      if (resolvingRef.current) return;
      const parsed = parseQrTagPayload(rawPayload);

      if (parsed.kind === 'empty' || parsed.kind === 'invalid') {
        if (origin === 'camera') {
          const now = Date.now();
          if (
            lastInvalidScanRef.current.value === parsed.rawValue &&
            now - lastInvalidScanRef.current.at < 2000
          ) {
            return;
          }
          lastInvalidScanRef.current = { value: parsed.rawValue, at: now };
        }
        setScanStatus('');
        setScanError(parsed.message);
        return;
      }

      if (parsed.kind === 'token') {
        resolvingRef.current = true;
        setScanError('');
        setScanStatus('Identificación detectada. Abriendo ficha pública…');
        pushRecentScan(parsed.tokenId, 'token', origin);
        playQrScanSuccessSound();
        stopCamera();
        onOpenPublicToken(parsed.tokenId);
        resolvingRef.current = false;
        return;
      }

      // parsed.kind === 'passport_code'
      resolvingRef.current = true;
      setIsResolvingCode(true);
      setScanError('');
      setScanStatus(`Buscando identificación ${parsed.passportCode}…`);
      stopCamera();

      try {
        const result = await onResolvePassportCode(parsed.passportCode);
        if (result.ok && result.tokenId) {
          setScanStatus('Identificación encontrada. Abriendo ficha pública…');
          pushRecentScan(parsed.passportCode, 'passport_code', origin);
          playQrScanSuccessSound();
          onOpenPublicToken(result.tokenId);
        } else {
          setScanStatus('');
          setScanError(
            result.message ||
              `No encontramos un enlace público activo para ${parsed.passportCode}.`
          );
        }
      } catch (err) {
        setScanStatus('');
        setScanError(
          err instanceof Error
            ? err.message
            : 'No fue posible consultar la identificación con ese código.'
        );
      } finally {
        resolvingRef.current = false;
        setIsResolvingCode(false);
      }
    },
    [onOpenPublicToken, onResolvePassportCode, stopCamera]
  );

  const startCamera = useCallback(async () => {
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setCameraState('error');
      setCameraError(
        'Este navegador no permite acceso directo a la cámara. Puedes subir una imagen de la placa o escribir el código manualmente.'
      );
      return;
    }

    stopCamera();
    setCameraError('');
    setScanError('');
    setScanStatus('Solicitando acceso a la cámara…');
    setCameraState('starting');

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch {
        // Fallback if specific constraints fail on desktop webcams
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      const videoEl = videoRef.current;
      if (!videoEl) {
        stopCamera();
        return;
      }

      videoEl.srcObject = stream;
      await videoEl.play();
      setCameraState('scanning');
      setScanStatus('Apunta al código QR de la placa física.');

      scanTimerRef.current = window.setInterval(() => {
        if (isFrameBusyRef.current || resolvingRef.current) return;
        const vid = videoRef.current;
        const cvs = canvasRef.current;
        if (!vid || !cvs) return;

        isFrameBusyRef.current = true;
        void decodeQrFromVideoElement(vid, cvs)
          .then((decodedText) => {
            if (decodedText) {
              void handleResolvedPayload(decodedText, 'camera');
            }
          })
          .catch(() => {
            // Ignore transient frame read issues
          })
          .finally(() => {
            isFrameBusyRef.current = false;
          });
      }, 240);
    } catch (err) {
      stopCamera();
      setCameraState('error');
      const errName = err instanceof DOMException ? err.name : '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        setCameraError(
          'Permiso de cámara denegado. Habilita el permiso en tu navegador o usa "Subir imagen con QR" o el ingreso manual.'
        );
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        setCameraError(
          'No se detectó una cámara disponible en este dispositivo. Sube una foto de la placa o escribe el código manualmente.'
        );
      } else {
        setCameraError(
          'No fue posible iniciar la cámara en vivo. Puedes subir una imagen de la placa o ingresar el código manualmente.'
        );
      }
      setScanStatus('');
    }
  }, [handleResolvedPayload, stopCamera]);

  useEffect(() => {
    if (!open || !verificationUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    void generateQrDataUrl(verificationUrl).then((dataUrl) => {
      if (active) setQrDataUrl(dataUrl);
    });
    return () => {
      active = false;
    };
  }, [open, verificationUrl]);

  useEffect(() => {
    if (open) {
      setRecentScans(loadRecentScannedQrHistory());
      return;
    }
    stopCamera();
    setCopied(false);
    setRevoking(false);
    setActiveTab('emergency');
    setCameraError('');
    setScanError('');
    setScanStatus('');
    setManualInput('');
    setIsDecodingImage(false);
    setIsResolvingCode(false);
    resolvingRef.current = false;
  }, [open, stopCamera]);

  useEffect(() => {
    if (activeTab !== 'scan') {
      stopCamera();
      setCameraError('');
    }
  }, [activeTab, stopCamera]);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        stopCamera();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose, stopCamera]);

  if (!open) return null;

  const isExpired = token ? new Date(token.expiresAtIso).getTime() <= Date.now() : false;
  const isActive = Boolean(token && !token.revoked && !isExpired);

  const safeSlug =
    (petName || 'mascota')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mascota';

  const handleCopy = async () => {
    if (!verificationUrl) return;
    try {
      await navigator.clipboard?.writeText(verificationUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadPng = () => {
    if (!qrDataUrl) return;
    const a = document.createElement('a');
    a.href = qrDataUrl;
    a.download = `Zoovio-Pet-QR-Emergencia-${safeSlug}.png`;
    a.click();
  };

  const handleRevoke = async () => {
    if (!token || revoking) return;
    setRevoking(true);
    try {
      await onRevoke(token);
    } finally {
      setRevoking(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setScanError('');
    setScanStatus('Analizando imagen de la placa QR…');
    setIsDecodingImage(true);
    try {
      const decoded = await decodeQrFromImageFile(file);
      if (!decoded) {
        setScanStatus('');
        setScanError(
          'No se detectó ningún código QR legible en la imagen. Prueba con una foto más nítida o usa el ingreso manual.'
        );
        return;
      }
      await handleResolvedPayload(decoded, 'image');
    } catch (err) {
      setScanStatus('');
      setScanError(
        err instanceof Error
          ? err.message
          : 'No pudimos procesar esa imagen para leer el código QR.'
      );
    } finally {
      setIsDecodingImage(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void handleResolvedPayload(manualInput, 'manual');
  };

  const handleCloseModal = () => {
    stopCamera();
    onClose();
  };

  return (
    <div
      className="pp-modal-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleCloseModal();
      }}
    >
      <div
        className="pp-modal-panel pp-modal-wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="quickEmergencyQrTitle"
      >
        <div className="pp-modal-header">
          <div>
            <h2 id="quickEmergencyQrTitle" className="pp-modal-title">
              <QrCode size={20} aria-hidden="true" />
              QR de emergencia · {petName}
            </h2>
            <p className="muted pp-modal-subtitle">
              Comparte el QR temporal de tu mascota o escanea una placa física para consultar su ficha pública de identificación.
            </p>
          </div>
          <button
            type="button"
            className="pp-modal-close-btn"
            aria-label="Cerrar acceso rápido QR"
            onClick={handleCloseModal}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <div className="pp-modal-body">
          <div
            className="quick-qr-tablist"
            role="tablist"
            aria-label="Modos de Acceso Rápido QR"
          >
            <button
              type="button"
              id="quickQrTabEmergency"
              role="tab"
              aria-selected={activeTab === 'emergency'}
              aria-controls="quickQrPanelEmergency"
              className={`quick-qr-tab-btn ${activeTab === 'emergency' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('emergency')}
            >
              <QrCode size={16} aria-hidden="true" />
              <span>Mi QR de emergencia</span>
            </button>
            <button
              type="button"
              id="quickQrTabScan"
              role="tab"
              aria-selected={activeTab === 'scan'}
              aria-controls="quickQrPanelScan"
              className={`quick-qr-tab-btn ${activeTab === 'scan' ? 'is-active' : ''}`}
              onClick={() => setActiveTab('scan')}
            >
              <ScanLine size={16} aria-hidden="true" />
              <span>Escanear placa QR</span>
            </button>
          </div>

          {activeTab === 'emergency' ? (
            <div
              id="quickQrPanelEmergency"
              role="tabpanel"
              aria-labelledby="quickQrTabEmergency"
            >
              {errorMsg ? (
                <div className="auth-feedback-error" role="alert">
                  {errorMsg}
                </div>
              ) : null}

              {!token && emergencyProfile ? (
                <section aria-label="Ficha sin enlace público">
                  <h3>{petName} · {petSpeciesLabel}</h3>
                  <p className="muted">Vista privada. Todavía no hay un QR confirmado para compartir.</p>
                  <dl className="quick-qr-summary-list">
                    <div className="quick-qr-summary-item"><dt>Identificación QR</dt><dd>{emergencyProfile.passportCode}</dd></div>
                    {[
                      ['Contacto de emergencia', emergencyProfile.emergencyContactLine],
                      ['Veterinaria habitual', emergencyProfile.habitualClinic],
                      ['Alergias críticas', emergencyProfile.allergiesSummary.join(', ')],
                      ['Señas físicas', emergencyProfile.physicalTraits],
                    ].filter(([, value]) => Boolean(value)).map(([label, value]) => (
                      <div className="quick-qr-summary-item" key={label}><dt>{label}</dt><dd>{value}</dd></div>
                    ))}
                  </dl>
                </section>
              ) : null}

              {creating ? (
                <div className="quick-qr-loading" role="status" aria-live="polite">
                  <Loader2 size={24} className="petbot-spin" aria-hidden="true" />
                  <span>Generando código QR temporal de emergencia…</span>
                </div>
              ) : token ? (
                <div className="quick-qr-modal-grid">
                  <div className="quick-qr-code-panel">
                    <div className="quick-qr-code-frame">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`Código QR de emergencia de ${petName}`}
                          className="quick-qr-img"
                        />
                      ) : (
                        <div className="quick-qr-placeholder">
                          <Loader2 size={22} className="petbot-spin" aria-hidden="true" />
                        </div>
                      )}
                    </div>

                    <div className="quick-qr-status-row">
                      <span
                        className={`quick-qr-status-tag ${
                          isActive ? 'active' : 'is-revoked'
                        }`}
                      >
                        {token.revoked
                          ? 'Enlace revocado'
                          : isExpired
                          ? 'Enlace vencido'
                          : 'Activo · Vigencia 24 h'}
                      </span>
                      <small className="muted tabular-nums">
                        Expira: {new Date(token.expiresAtIso).toLocaleString('es-CO')}
                      </small>
                    </div>

                    {isActive ? (
                      <div className="quick-qr-actions-grid">
                        <button
                          type="button"
                          className="pp-btn"
                          onClick={() => onOpenPublicToken(token.tokenId)}
                        >
                          <ExternalLink size={15} aria-hidden="true" />
                          Abrir ficha pública
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          onClick={() => void handleCopy()}
                        >
                          {copied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                          {copied ? 'Enlace copiado' : 'Copiar enlace'}
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={!qrDataUrl}
                          onClick={handleDownloadPng}
                        >
                          <Download size={15} aria-hidden="true" />
                          Descargar PNG
                        </button>
                        <button
                          type="button"
                          className="pp-btn alt"
                          disabled={revoking}
                          onClick={() => void handleRevoke()}
                        >
                          <Ban size={15} aria-hidden="true" />
                          {revoking ? 'Revocando…' : 'Revocar QR'}
                        </button>
                      </div>
                    ) : (
                      <div className="controls">
                        <button
                          type="button"
                          className="pp-btn"
                          onClick={onRegenerate}
                        >
                          <RefreshCw size={15} aria-hidden="true" />
                          Generar nuevo QR de 24 h
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="quick-qr-info-panel">
                    <div className="quick-qr-pet-head">
                      {petPhotoUrl ? (
                        <img
                          src={petPhotoUrl}
                          alt={`Foto de ${petName}`}
                          className="quick-qr-pet-avatar"
                        />
                      ) : (
                        <div className="quick-qr-pet-avatar-fallback" aria-hidden="true">
                          <AvatarInitial name={petName} />
                        </div>
                      )}
                      <div>
                        <h3 className="quick-qr-pet-name">{token.petName || petName}</h3>
                        <p className="muted quick-qr-pet-meta">
                          {token.petSpecies || petSpeciesLabel} · ID{' '}
                          <span className="tabular-nums">{token.passportCode}</span>
                        </p>
                      </div>
                    </div>

                    <div className="quick-qr-privacy-note">
                      <ShieldAlert size={16} aria-hidden="true" />
                      <span>
                        Modo emergencia (<strong>Público limitado</strong>): muestra únicamente identidad física, alergias y contacto de emergencia. Oculta el historial clínico completo.
                      </span>
                    </div>

                    <dl className="quick-qr-summary-list">
                      <div className="quick-qr-summary-item">
                        <dt>Contacto de emergencia</dt>
                        <dd>{token.emergencyContactLine || 'No registrado en la identificación'}</dd>
                      </div>
                      <div className="quick-qr-summary-item">
                        <dt>Veterinaria habitual</dt>
                        <dd>{token.habitualClinic || 'No registrada'}</dd>
                      </div>
                      <div className="quick-qr-summary-item">
                        <dt>Alergias críticas</dt>
                        <dd>
                          {token.allergiesSummary.length > 0
                            ? token.allergiesSummary.join(', ')
                            : 'Sin alergias registradas'}
                        </dd>
                      </div>
                      <div className="quick-qr-summary-item">
                        <dt>Señas físicas</dt>
                        <dd>{token.physicalTraits || 'Sin señas físicas registradas'}</dd>
                      </div>
                    </dl>

                    <div className="quick-qr-footer-actions">
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={onRegenerate}
                        disabled={creating}
                      >
                        <RefreshCw size={15} aria-hidden="true" />
                        Regenerar nuevo QR
                      </button>
                      <button type="button" className="pp-btn alt" onClick={handleCloseModal}>
                        Cerrar
                      </button>
                    </div>
                  </div>
                </div>
              ) : (
                <div className="controls">
                  <button type="button" className="pp-btn" onClick={onRegenerate}>
                    <RefreshCw size={15} aria-hidden="true" />
                    Intentar de nuevo
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div
              id="quickQrPanelScan"
              role="tabpanel"
              aria-labelledby="quickQrTabScan"
              className="quick-qr-scanner-layout"
            >
              <div className="quick-qr-scanner-stage-panel">
                <div className="quick-qr-camera-viewport">
                  <video
                    ref={videoRef}
                    playsInline
                    muted
                    autoPlay
                    className={`quick-qr-camera-video ${
                      cameraState === 'scanning' ? 'is-visible' : ''
                    }`}
                  />
                  <canvas
                    ref={canvasRef}
                    className="quick-qr-hidden-canvas"
                    aria-hidden="true"
                  />

                  {cameraState === 'scanning' ? (
                    <>
                      <div className="quick-qr-reticle" aria-hidden="true">
                        <span className="quick-qr-reticle-corner is-tl" />
                        <span className="quick-qr-reticle-corner is-tr" />
                        <span className="quick-qr-reticle-corner is-bl" />
                        <span className="quick-qr-reticle-corner is-br" />
                        <span className="quick-qr-reticle-beam" />
                      </div>
                      <div className="quick-qr-camera-scrim">
                        <span>Escaneando placa QR en vivo</span>
                        <button
                          type="button"
                          className="pp-btn alt quick-qr-scrim-stop-btn"
                          onClick={stopCamera}
                        >
                          <CameraOff size={15} aria-hidden="true" />
                          Detener cámara
                        </button>
                      </div>
                    </>
                  ) : null}

                  {cameraState === 'idle' ? (
                    <div className="quick-qr-camera-placeholder">
                      <div className="quick-qr-camera-icon-wrap" aria-hidden="true">
                        <Camera size={28} />
                      </div>
                      <p className="quick-qr-camera-headline">
                        Escanea una placa física con la cámara
                      </p>
                      <p className="quick-qr-camera-copy">
                        Apunta al código QR grabado o impreso en la placa para abrir la ficha pública de identificación al instante.
                      </p>
                      <button
                        type="button"
                        className="pp-btn"
                        disabled={isResolvingCode}
                        onClick={() => void startCamera()}
                      >
                        <Camera size={16} aria-hidden="true" />
                        Activar cámara
                      </button>
                    </div>
                  ) : null}

                  {cameraState === 'starting' ? (
                    <div
                      className="quick-qr-camera-placeholder"
                      role="status"
                      aria-live="polite"
                    >
                      <Loader2 size={26} className="petbot-spin" aria-hidden="true" />
                      <p className="quick-qr-camera-headline">Iniciando cámara…</p>
                      <p className="quick-qr-camera-copy">
                        Confirma el permiso en tu navegador si se solicita.
                      </p>
                    </div>
                  ) : null}

                  {cameraState === 'error' ? (
                    <div
                      className="quick-qr-camera-placeholder is-error"
                      role="alert"
                    >
                      <div className="quick-qr-camera-icon-wrap is-error" aria-hidden="true">
                        <CameraOff size={26} />
                      </div>
                      <p className="quick-qr-camera-headline">
                        Cámara no disponible
                      </p>
                      <p className="quick-qr-camera-copy">{cameraError}</p>
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => void startCamera()}
                      >
                        <RefreshCw size={15} aria-hidden="true" />
                        Reintentar cámara
                      </button>
                    </div>
                  ) : null}
                </div>

                <div className="quick-qr-upload-bar">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    className="quick-qr-file-input"
                    aria-label="Seleccionar imagen con código QR"
                    onChange={(e) => void handleImageUpload(e)}
                  />
                  <button
                    type="button"
                    className="pp-btn alt quick-qr-upload-btn"
                    disabled={isDecodingImage || isResolvingCode}
                    onClick={() => fileInputRef.current?.click()}
                  >
                    {isDecodingImage ? (
                      <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                    ) : (
                      <Upload size={16} aria-hidden="true" />
                    )}
                    {isDecodingImage ? 'Leyendo imagen…' : 'Subir imagen con QR'}
                  </button>
                </div>
              </div>

              <div className="quick-qr-manual-panel">
                <div className="quick-qr-manual-header">
                  <h3>Consulta manual o desde foto</h3>
                  <p className="muted">
                    Compatible con enlaces de verificación, tokens <span className="tabular-nums">qr_…</span> y códigos <span className="tabular-nums">PP-CO-…</span>.
                  </p>
                </div>

                <form className="quick-qr-manual-form" onSubmit={handleManualSubmit}>
                  <label htmlFor="quickQrManualCodeInput" className="quick-qr-manual-label">
                    Enlace, token QR o código PP-CO de la placa
                  </label>
                  <div className="quick-qr-manual-input-row">
                    <input
                      id="quickQrManualCodeInput"
                      type="text"
                      value={manualInput}
                      onChange={(e) => {
                        setManualInput(e.target.value);
                        if (scanError) setScanError('');
                      }}
                      placeholder="Ej. PP-CO-LUNA-2026 o ?passport=qr_..."
                      className="quick-qr-manual-input"
                      autoComplete="off"
                      spellCheck={false}
                      disabled={isResolvingCode}
                    />
                    <button
                      type="submit"
                      className="pp-btn quick-qr-manual-submit"
                      disabled={isResolvingCode || !manualInput.trim()}
                    >
                      {isResolvingCode ? (
                        <Loader2 size={15} className="petbot-spin" aria-hidden="true" />
                      ) : (
                        <Search size={15} aria-hidden="true" />
                      )}
                      {isResolvingCode ? 'Buscando…' : 'Abrir identificación'}
                    </button>
                  </div>
                </form>

                {scanStatus && !scanError ? (
                  <div className="quick-qr-scan-status" role="status" aria-live="polite">
                    {isResolvingCode ? (
                      <Loader2 size={15} className="petbot-spin" aria-hidden="true" />
                    ) : (
                      <ScanLine size={15} aria-hidden="true" />
                    )}
                    <span>{scanStatus}</span>
                  </div>
                ) : null}

                {scanError ? (
                  <div className="quick-qr-scan-error" role="alert">
                    <AlertCircle size={16} aria-hidden="true" />
                    <span>{scanError}</span>
                  </div>
                ) : null}

                <section
                  className="quick-qr-recent-section"
                  aria-labelledby="quickQrRecentHeading"
                >
                  <div className="quick-qr-recent-header">
                    <div className="quick-qr-recent-title-wrap">
                      <History size={15} aria-hidden="true" />
                      <h4 id="quickQrRecentHeading">Recientemente escaneados</h4>
                      <span className="quick-qr-recent-count tabular-nums">
                        · {recentScans.length}/{MAX_RECENT_QR_SCANS}
                      </span>
                    </div>
                    {recentScans.length > 0 ? (
                      <button
                        type="button"
                        className="quick-qr-recent-clear-btn"
                        disabled={isResolvingCode}
                        onClick={() => {
                          clearRecentScannedQrHistory();
                          setRecentScans([]);
                        }}
                      >
                        <Trash2 size={13} aria-hidden="true" />
                        Limpiar
                      </button>
                    ) : null}
                  </div>

                  {recentScans.length === 0 ? (
                    <p className="quick-qr-recent-empty">
                      Aún no hay códigos leídos en este dispositivo. Los últimos {MAX_RECENT_QR_SCANS} aparecerán aquí para consultarlos rápido.
                    </p>
                  ) : (
                    <ul className="quick-qr-recent-list">
                      {recentScans.map((entry) => {
                        const originLabel =
                          entry.origin === 'camera'
                            ? 'Cámara'
                            : entry.origin === 'image'
                            ? 'Imagen'
                            : entry.origin === 'recent'
                            ? 'Reabierto'
                            : 'Manual';
                        const kindLabel =
                          entry.kind === 'passport_code' ? 'Código PP-CO' : 'Token QR';
                        return (
                          <li key={entry.id}>
                            <button
                              type="button"
                              className="quick-qr-recent-item"
                              disabled={isResolvingCode}
                              onClick={() => {
                                setManualInput(entry.lookupValue);
                                void handleResolvedPayload(entry.lookupValue, 'recent');
                              }}
                            >
                              <span className="quick-qr-recent-item-main">
                                <span className="quick-qr-recent-code tabular-nums">
                                  {entry.displayCode}
                                </span>
                                <span className="quick-qr-recent-meta tabular-nums">
                                  {kindLabel} · {originLabel} ·{' '}
                                  {new Date(entry.scannedAtIso).toLocaleString('es-CO', {
                                    dateStyle: 'short',
                                    timeStyle: 'short',
                                  })}
                                </span>
                              </span>
                              <ChevronRight
                                size={16}
                                className="quick-qr-recent-chevron"
                                aria-hidden="true"
                              />
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </section>

                <div className="quick-qr-format-guide">
                  <div className="quick-qr-format-title">Formatos reconocidos en placas</div>
                  <ul className="quick-qr-format-list">
                    <li>
                      <strong>Enlace de identificación</strong> · URL con parámetro{' '}
                      <span className="tabular-nums">?passport=…</span>
                    </li>
                    <li>
                      <strong>Token QR directo</strong> · Identificador{' '}
                      <span className="tabular-nums">qr_…</span> impreso en el chip o etiqueta
                    </li>
                    <li>
                      <strong>Código de identificación</strong> · Formato{' '}
                      <span className="tabular-nums">PP-CO-XXXX-YYYY</span>
                    </li>
                  </ul>
                </div>

                <div className="quick-qr-footer-actions">
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={handleCloseModal}
                  >
                    Cerrar
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
