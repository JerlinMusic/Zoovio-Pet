import './pet-photo-crop.css';
import { AvatarInitial } from './AvatarInitial';
import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  ImageUp,
  RefreshCw,
  RotateCcw,
  RotateCw,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  captureVideoFrameAsDataUrl,
  cropPetPhotoDataUrl,
  processPetPhotoFile,
} from '../lib/files';

interface PetPhotoUploadModalProps {
  open: boolean;
  petName: string;
  currentPhotoUrl: string;
  onClose: () => void;
  onSavePhoto: (nextPhotoUrl: string) => Promise<void>;
}

const CROP_VIEWPORT_SIZE = 224;
const MIN_ZOOM = 1;
const MAX_ZOOM = 3;
const ZOOM_STEP = 0.05;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function computePhotoTransform(params: {
  naturalWidth: number;
  naturalHeight: number;
  zoom: number;
  panX: number;
  panY: number;
  rotationDeg: 0 | 90 | 180 | 270;
  viewportSize: number;
}): React.CSSProperties {
  const { naturalWidth, naturalHeight, zoom, panX, panY, rotationDeg, viewportSize } = params;
  if (!naturalWidth || !naturalHeight) return { opacity: 0 };
  const rotated = rotationDeg === 90 || rotationDeg === 270;
  const ew = rotated ? naturalHeight : naturalWidth;
  const eh = rotated ? naturalWidth : naturalHeight;
  const baseScale = Math.max(viewportSize / ew, viewportSize / eh);
  const scale = baseScale * zoom;
  const dw = ew * scale;
  const dh = eh * scale;
  const maxX = Math.max(0, (dw - viewportSize) / 2);
  const maxY = Math.max(0, (dh - viewportSize) / 2);
  const tx = panX * maxX;
  const ty = panY * maxY;

  return {
    width: `${naturalWidth * scale}px`,
    height: `${naturalHeight * scale}px`,
    transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) rotate(${rotationDeg}deg)`,
  };
}

export function PetPhotoUploadModal({
  open,
  petName,
  currentPhotoUrl,
  onClose,
  onSavePhoto,
}: PetPhotoUploadModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const requestIdRef = useRef(0);
  const cropFrameRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);

  const [draftPhotoUrl, setDraftPhotoUrl] = useState(currentPhotoUrl);
  const [cropSourceUrl, setCropSourceUrl] = useState('');
  const [imageSize, setImageSize] = useState<{ width: number; height: number }>({
    width: 0,
    height: 0,
  });
  const [zoom, setZoom] = useState(1);
  const [panX, setPanX] = useState(0);
  const [panY, setPanY] = useState(0);
  const [rotationDeg, setRotationDeg] = useState<0 | 90 | 180 | 270>(0);
  const [isDragging, setIsDragging] = useState(false);

  const [selectedMeta, setSelectedMeta] = useState<{
    name: string;
    sizeBytes: number;
  } | null>(null);
  const [pendingObjectUrl, setPendingObjectUrl] = useState('');
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraLoading, setCameraLoading] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraStream, setCameraStream] = useState<MediaStream | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const resetCropTransforms = () => {
    setZoom(1);
    setPanX(0);
    setPanY(0);
    setRotationDeg(0);
    setIsDragging(false);
    dragStateRef.current = null;
  };

  const stopCameraStream = () => {
    requestIdRef.current += 1;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraStream(null);
    setCameraOpen(false);
    setCameraLoading(false);
  };

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDraftPhotoUrl(currentPhotoUrl);
      setCropSourceUrl('');
      setSelectedMeta(null);
      setPendingObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      setImageSize({ width: 0, height: 0 });
      resetCropTransforms();
      setErrorMsg('');
      if (!dialog.open) {
        dialog.showModal();
      }
    } else {
      stopCameraStream();
      setPendingObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return '';
      });
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [open, currentPhotoUrl]);

  useEffect(() => {
    if (!cameraOpen || !cameraStream || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = cameraStream;
    void video.play().catch(() => {
      // Ignore autoplay promise rejection
    });
  }, [cameraOpen, cameraStream]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    };
  }, []);

  const beginCropping = (url: string) => {
    setDraftPhotoUrl(url);
    setCropSourceUrl(url);
    setImageSize({ width: 0, height: 0 });
    resetCropTransforms();
  };

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setErrorMsg('');
    setSelectedMeta({ name: file.name, sizeBytes: file.size });
    const instantUrl = URL.createObjectURL(file);
    setPendingObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return instantUrl;
    });
    setProcessingPhoto(true);
    try {
      const compressed = await processPetPhotoFile(file);
      stopCameraStream();
      beginCropping(compressed);
    } catch (err) {
      setSelectedMeta(null);
      setErrorMsg(
        err instanceof Error ? err.message : 'No se pudo procesar la imagen seleccionada.'
      );
    } finally {
      setPendingObjectUrl((prev) => {
        if (prev === instantUrl) URL.revokeObjectURL(prev);
        return prev === instantUrl ? '' : prev;
      });
      setProcessingPhoto(false);
    }
  };

  const handleStartCamera = async (facing: 'environment' | 'user' = cameraFacing) => {
    setErrorMsg('');
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraFallbackRef.current?.click();
      return;
    }
    stopCameraStream();
    const reqId = ++requestIdRef.current;
    setCameraOpen(true);
    setCameraLoading(true);
    setCameraFacing(facing);

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing } },
          audio: false,
        });
      } catch {
        stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
      }
      if (requestIdRef.current !== reqId) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      streamRef.current = stream;
      setCameraStream(stream);
    } catch {
      if (requestIdRef.current === reqId) {
        stopCameraStream();
        setErrorMsg(
          'No se pudo acceder a la cámara desde este navegador. Puedes usar la cámara nativa del dispositivo o elegir una imagen.'
        );
      }
    } finally {
      if (requestIdRef.current === reqId) {
        setCameraLoading(false);
      }
    }
  };

  const handleCapture = async () => {
    if (!videoRef.current) return;
    setErrorMsg('');
    setProcessingPhoto(true);
    try {
      const captured = await captureVideoFrameAsDataUrl(videoRef.current);
      stopCameraStream();
      beginCropping(captured);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo capturar la foto.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleCropPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!cropSourceUrl || !imageSize.width || !imageSize.height) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      startPanX: panX,
      startPanY: panY,
    };
  };

  const handleCropPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const frameWidth = cropFrameRef.current?.clientWidth || CROP_VIEWPORT_SIZE;
    const rotated = rotationDeg === 90 || rotationDeg === 270;
    const ew = rotated ? imageSize.height : imageSize.width;
    const eh = rotated ? imageSize.width : imageSize.height;
    const baseScale = Math.max(frameWidth / ew, frameWidth / eh);
    const scale = baseScale * zoom;
    const maxX = Math.max(0, (ew * scale - frameWidth) / 2);
    const maxY = Math.max(0, (eh * scale - frameWidth) / 2);

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    if (maxX > 0) setPanX(clamp(drag.startPanX + dx / maxX, -1, 1));
    if (maxY > 0) setPanY(clamp(drag.startPanY + dy / maxY, -1, 1));
  };

  const handleCropPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (dragStateRef.current?.pointerId === e.pointerId) {
      dragStateRef.current = null;
      setIsDragging(false);
    }
  };

  const handleCropKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const step = 0.12;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setPanX((v) => clamp(v + step, -1, 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setPanX((v) => clamp(v - step, -1, 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setPanY((v) => clamp(v + step, -1, 1));
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setPanY((v) => clamp(v - step, -1, 1));
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
    } else if (e.key === '-') {
      e.preventDefault();
      setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), MIN_ZOOM, MAX_ZOOM));
    }
  };

  const handleRotate = () => {
    setRotationDeg((prev) => (((prev + 90) % 360) as 0 | 90 | 180 | 270));
    setPanX(0);
    setPanY(0);
  };

  const handleApplyCropPreview = async () => {
    if (!cropSourceUrl || processingPhoto || saving) return;
    setErrorMsg('');
    setProcessingPhoto(true);
    try {
      const cropped = await cropPetPhotoDataUrl({
        src: cropSourceUrl,
        zoom,
        panX,
        panY,
        rotationDeg,
      });
      setDraftPhotoUrl(cropped);
      setCropSourceUrl('');
      resetCropTransforms();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'No se pudo recortar esta imagen. Intenta seleccionarla desde tu dispositivo.'
      );
    } finally {
      setProcessingPhoto(false);
    }
  };

  const handleSave = async () => {
    setErrorMsg('');
    setSaving(true);
    stopCameraStream();
    try {
      let photoToSave = draftPhotoUrl;
      if (cropSourceUrl) {
        photoToSave = await cropPetPhotoDataUrl({
          src: cropSourceUrl,
          zoom,
          panX,
          panY,
          rotationDeg,
        });
      }
      await onSavePhoto(photoToSave);
      setCropSourceUrl('');
      resetCropTransforms();
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'No se pudo guardar la foto.');
    } finally {
      setSaving(false);
    }
  };

  const handleRemovePhoto = () => {
    setDraftPhotoUrl('');
    setCropSourceUrl('');
    setSelectedMeta(null);
    setImageSize({ width: 0, height: 0 });
    resetCropTransforms();
  };

  const hasUnsavedChange = Boolean(cropSourceUrl) || draftPhotoUrl !== currentPhotoUrl;
  const formatKb = (bytes: number) =>
    bytes >= 1024 * 1024
      ? `${(bytes / (1024 * 1024)).toFixed(1)} MB`
      : `${Math.max(1, Math.round(bytes / 1024))} KB`;

  const isCropping = Boolean(cropSourceUrl) && !cameraOpen;
  const mainCropStyle = computePhotoTransform({
    naturalWidth: imageSize.width,
    naturalHeight: imageSize.height,
    zoom,
    panX,
    panY,
    rotationDeg,
    viewportSize: CROP_VIEWPORT_SIZE,
  });
  const squareThumbStyle = computePhotoTransform({
    naturalWidth: imageSize.width,
    naturalHeight: imageSize.height,
    zoom,
    panX,
    panY,
    rotationDeg,
    viewportSize: 56,
  });
  const roundThumbStyle = computePhotoTransform({
    naturalWidth: imageSize.width,
    naturalHeight: imageSize.height,
    zoom,
    panX,
    panY,
    rotationDeg,
    viewportSize: 44,
  });

  return (
    <dialog
      ref={dialogRef}
      className="pp-dialog"
      id="petPhotoUploadDialog"
      aria-labelledby="petPhotoUploadTitle"
      onCancel={(e) => {
        e.preventDefault();
        stopCameraStream();
        onClose();
      }}
    >
      <div className="pp-dialog-inner">
        <div className="bar">
          <div>
            <h2 id="petPhotoUploadTitle">Foto de perfil de {petName}</h2>
            <p className="muted completeness-meta">
              Elige una foto de tu galería o toma una captura con la cámara.
            </p>
          </div>
          <button
            type="button"
            className="pp-btn alt"
            aria-label="Cerrar selector de foto"
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
          >
            <X size={16} aria-hidden="true" />
            Cerrar
          </button>
        </div>

        <input
          ref={fileInputRef}
          className="pet-photo-input-hidden"
          type="file"
          accept="image/jpeg,image/png,image/webp,image/*"
          onChange={handleFileSelected}
        />
        <input
          ref={cameraFallbackRef}
          className="pet-photo-input-hidden"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileSelected}
        />

        <div
          id="petPhotoLivePreview"
          className="pet-photo-modal-preview-box pet-live-preview-container"
          aria-live="polite"
        >
          <div className="pet-live-preview-header">
            <span className="pet-live-preview-title">Vista previa en tiempo real</span>
            <span
              className={`pet-live-preview-badge${hasUnsavedChange ? ' is-pending' : ''}`}
            >
              {processingPhoto
                ? 'Cargando vista previa…'
                : hasUnsavedChange
                  ? 'Sin guardar'
                  : draftPhotoUrl
                    ? 'Foto actual'
                    : 'Sin foto'}
            </span>
          </div>
          {processingPhoto && pendingObjectUrl ? (
            <div className="pet-live-instant-box">
              <img
                src={pendingObjectUrl}
                alt={`Vista previa temporal de ${petName}`}
                className="pet-live-instant-img"
              />
              <small className="muted">Optimizando imagen seleccionada…</small>
            </div>
          ) : cameraOpen ? (
            <div className="camera-box">
              <video ref={videoRef} className="camera-video" autoPlay playsInline muted />
              <div className="controls">
                <button
                  type="button"
                  className="pp-btn"
                  disabled={cameraLoading || processingPhoto}
                  onClick={() => void handleCapture()}
                >
                  <Camera size={15} aria-hidden="true" />
                  {processingPhoto ? 'Procesando…' : 'Capturar foto'}
                </button>
                <button
                  type="button"
                  className="pp-btn alt"
                  disabled={cameraLoading}
                  onClick={() =>
                    void handleStartCamera(cameraFacing === 'environment' ? 'user' : 'environment')
                  }
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  Cambiar cámara
                </button>
                <button type="button" className="pp-btn alt" onClick={stopCameraStream}>
                  Cancelar cámara
                </button>
              </div>
            </div>
          ) : isCropping ? (
            <div className="pet-crop-workspace" role="region" aria-label="Vista previa y recorte">
              <div className="pet-crop-stage-wrap">
                <div
                  ref={cropFrameRef}
                  className={`pet-crop-frame${isDragging ? ' is-dragging' : ''}`}
                  role="application"
                  tabIndex={0}
                  aria-label="Área de recorte de la foto. Arrastra o usa las flechas para encuadrar."
                  onPointerDown={handleCropPointerDown}
                  onPointerMove={handleCropPointerMove}
                  onPointerUp={handleCropPointerUp}
                  onPointerCancel={handleCropPointerUp}
                  onKeyDown={handleCropKeyDown}
                >
                  <img
                    src={cropSourceUrl}
                    alt={`Encuadre de ${petName}`}
                    className="pet-crop-img"
                    style={mainCropStyle}
                    draggable={false}
                    crossOrigin={
                      cropSourceUrl.startsWith('data:') || cropSourceUrl.startsWith('blob:')
                        ? undefined
                        : 'anonymous'
                    }
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      setImageSize({
                        width: img.naturalWidth || img.width,
                        height: img.naturalHeight || img.height,
                      });
                    }}
                  />
                  <div className="pet-crop-overlay" aria-hidden="true">
                    <div className="pet-crop-grid-lines" />
                    <div className="pet-crop-circle-guide" />
                  </div>
                </div>
                <span className="pet-crop-hint">Arrastra para encuadrar</span>
              </div>

              <div className="pet-crop-side">
                <div className="pet-crop-live-previews" aria-label="Vista previa del avatar">
                  <div className="pet-crop-thumb is-square" aria-hidden="true">
                    <img
                      src={cropSourceUrl}
                      alt=""
                      className="pet-crop-img"
                      style={squareThumbStyle}
                      draggable={false}
                      crossOrigin={
                        cropSourceUrl.startsWith('data:') || cropSourceUrl.startsWith('blob:')
                          ? undefined
                          : 'anonymous'
                      }
                    />
                  </div>
                  <div className="pet-crop-thumb is-round" aria-hidden="true">
                    <img
                      src={cropSourceUrl}
                      alt=""
                      className="pet-crop-img"
                      style={roundThumbStyle}
                      draggable={false}
                      crossOrigin={
                        cropSourceUrl.startsWith('data:') || cropSourceUrl.startsWith('blob:')
                          ? undefined
                          : 'anonymous'
                      }
                    />
                  </div>
                  <div className="pet-crop-live-meta">
                    <strong>Vista previa en vivo</strong>
                    <small className="muted">Perfil y avatar circular</small>
                  </div>
                </div>

                <div className="pet-crop-control-group">
                  <div className="pet-crop-zoom-header">
                    <label htmlFor="petPhotoZoomSlider">Zoom</label>
                    <span className="tabular-nums">{Math.round(zoom * 100)}%</span>
                  </div>
                  <div className="pet-crop-zoom-row">
                    <button
                      type="button"
                      className="pet-crop-icon-btn"
                      aria-label="Alejar"
                      disabled={zoom <= MIN_ZOOM}
                      onClick={() =>
                        setZoom((z) => clamp(Number((z - 0.15).toFixed(2)), MIN_ZOOM, MAX_ZOOM))
                      }
                    >
                      <ZoomOut size={15} aria-hidden="true" />
                    </button>
                    <input
                      id="petPhotoZoomSlider"
                      type="range"
                      className="pet-crop-slider"
                      min={MIN_ZOOM}
                      max={MAX_ZOOM}
                      step={ZOOM_STEP}
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                    />
                    <button
                      type="button"
                      className="pet-crop-icon-btn"
                      aria-label="Acercar"
                      disabled={zoom >= MAX_ZOOM}
                      onClick={() =>
                        setZoom((z) => clamp(Number((z + 0.15).toFixed(2)), MIN_ZOOM, MAX_ZOOM))
                      }
                    >
                      <ZoomIn size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="pet-crop-actions">
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={processingPhoto || saving}
                    onClick={handleRotate}
                  >
                    <RotateCw size={14} aria-hidden="true" />
                    Girar 90°
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={processingPhoto || saving}
                    onClick={resetCropTransforms}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    Restablecer
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt"
                    disabled={processingPhoto || saving}
                    onClick={() => void handleApplyCropPreview()}
                  >
                    <Crop size={14} aria-hidden="true" />
                    Aplicar recorte
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="pet-photo-preview-row">
              {draftPhotoUrl ? (
                <img
                  src={draftPhotoUrl}
                  alt={`Vista previa de ${petName}`}
                  className="pet-photo-modal-avatar"
                />
              ) : (
                <div className="pet-profile-photo-placeholder" aria-hidden="true">
                  <AvatarInitial name={petName} />
                </div>
              )}
              <div className="pet-photo-preview-meta">
                <strong>
                  {draftPhotoUrl
                    ? hasUnsavedChange
                      ? 'Imagen lista para guardar'
                      : 'Vista previa del avatar'
                    : 'Sin fotografía asignada'}
                </strong>
                {selectedMeta ? (
                  <small className="pet-live-file-meta tabular-nums">
                    {selectedMeta.name} · {formatKb(selectedMeta.sizeBytes)}
                  </small>
                ) : null}
                <small className="muted">
                  La imagen se comprime automáticamente en formato JPEG seguro para tu cuenta.
                </small>
                {draftPhotoUrl ? (
                  <div>
                    <button
                      type="button"
                      className="pp-btn alt"
                      disabled={saving || processingPhoto}
                      onClick={() => beginCropping(draftPhotoUrl)}
                    >
                      <Crop size={14} aria-hidden="true" />
                      Recortar y ajustar
                    </button>
                  </div>
                ) : null}
              </div>
            </div>
          )}
          {selectedMeta && isCropping && imageSize.width > 0 ? (
            <div className="pet-live-meta-bar tabular-nums">
              <span>{selectedMeta.name}</span>
              <span>
                {imageSize.width}×{imageSize.height} px · {formatKb(selectedMeta.sizeBytes)}
              </span>
            </div>
          ) : null}
        </div>

        <div className="controls pet-photo-source-actions">
          <button
            type="button"
            className="pp-btn alt"
            disabled={processingPhoto || saving}
            onClick={() => fileInputRef.current?.click()}
          >
            <ImageUp size={15} aria-hidden="true" />
            {processingPhoto ? 'Procesando…' : 'Seleccionar archivo'}
          </button>
          <button
            type="button"
            className="pp-btn alt"
            disabled={processingPhoto || cameraLoading || saving}
            onClick={() => void handleStartCamera(cameraFacing)}
          >
            <Camera size={15} aria-hidden="true" />
            {cameraLoading ? 'Abriendo cámara…' : 'Usar cámara'}
          </button>
          {draftPhotoUrl && !cameraOpen ? (
            <button
              type="button"
              className="pp-btn alt"
              disabled={saving || processingPhoto}
              onClick={handleRemovePhoto}
            >
              <Trash2 size={15} aria-hidden="true" />
              Quitar foto
            </button>
          ) : null}
        </div>

        {errorMsg ? (
          <p className="wizard-error" role="alert">
            {errorMsg}
          </p>
        ) : null}

        <div className="controls pet-photo-save-bar">
          <button
            type="button"
            className="pp-btn"
            disabled={saving || processingPhoto || cameraOpen}
            onClick={() => void handleSave()}
          >
            <Check size={16} aria-hidden="true" />
            {saving ? 'Guardando…' : 'Guardar foto'}
          </button>
          <button
            type="button"
            className="pp-btn alt"
            disabled={saving}
            onClick={() => {
              stopCameraStream();
              onClose();
            }}
          >
            Cancelar
          </button>
        </div>
      </div>
    </dialog>
  );
}
