import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useAccessibleModal } from '../hooks/useAccessibleModal';
import { decodedPreviewText, previewFileKind, safeDownloadName } from '../lib/operationalRefinement';
import { X, Download, FileText, Printer } from 'lucide-react';

import { createPortal } from 'react-dom';
import { DocumentPreviewPdfFrame } from './DocumentPreviewPdfFrame';
import './DocumentPreview.css';

const PdfDocumentCanvas = lazy(() => import('./PdfDocumentCanvas'));

class PdfPreviewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? <DocumentPreviewPdfFrame error="No se pudo cargar el visor. Puedes descargar el PDF original." />
      : this.props.children;
  }
}

const downloadClass = 'inline-flex items-center gap-2 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 dark:border-[#273e34] text-xs font-medium text-slate-700 dark:text-[#d7ebe0] hover:bg-slate-50 dark:hover:bg-[#1e352c] transition-colors whitespace-nowrap';

interface DocumentPreviewModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  notes?: string;
  preparing?: boolean;
  preparationError?: string;
}

export function DocumentPreviewModal({
  isOpen,
  onClose,
  title,
  fileName,
  mimeType,
  fileDataUrl,
  notes,
  preparing,
  preparationError,
}: DocumentPreviewModalProps) {
  const outerRef = useRef<HTMLDialogElement>(null);
  const ref = useRef<HTMLDivElement|null>(null);
  const [imageFailed, setImageFailed] = useState(false);
  const [printRequested, setPrintRequested] = useState(0);
  const [pdfReady, setPdfReady] = useState(false);
  const [imageReady, setImageReady] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printFeedback, setPrintFeedback] = useState('');
  const imageRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    setImageFailed(false); setImageReady(false); setPdfReady(false); setPrintRequested(0); setPrinting(false); setPrintFeedback('');
  }, [isOpen, fileDataUrl]);
  useAccessibleModal(isOpen, ref, onClose);
  useEffect(() => {
    const dialog = outerRef.current;
    if (!isOpen || !dialog) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, [isOpen]);
  const previewText = useMemo(() => isOpen ? decodedPreviewText(fileDataUrl, mimeType) : null, [isOpen, fileDataUrl, mimeType]);
  if (!isOpen) return null;

  const kind = previewFileKind(fileDataUrl, mimeType);
  const isImage = kind === 'image' && !imageFailed;
  const isPdf = kind === 'pdf';
  const pendingPdf = (preparing || preparationError) && mimeType.toLowerCase() === 'application/pdf';
  const showPdfFrame = isPdf || pendingPdf;
  const safeFile = kind !== null || previewText !== null;
  const showFileActions = safeFile || preparing || preparationError;
  const printReady = previewText !== null || (isImage && imageReady) || (isPdf && pdfReady);

  function requestPrint() {
    setPrintFeedback('');
    if (previewText !== null || (isImage && imageRef.current?.naturalWidth)) {
      window.print();
    } else if (isImage) {
      setPrintFeedback('Espera a que cargue la imagen para imprimirla.');
    } else if (isPdf) {
      setPrinting(true); setPrintRequested(value => value + 1);
    }
  }

  return createPortal(
    <dialog
      ref={outerRef}
      className="zds-backdrop zv-document-overlay"
      onClick={(event) => { event.stopPropagation(); if (event.target === event.currentTarget) onClose(); }}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div ref={ref} tabIndex={-1} onClick={e=>e.stopPropagation()} className="zds-document-dialog" data-preview={showPdfFrame ? 'pdf' : undefined}>
        <div className="zpa-document-toolbar zop-document-toolbar flex items-center justify-between gap-4 px-5 py-4 border-b border-slate-200 dark:border-[#273e34]">
          <div className="min-w-0">
            <h3 className="zop-document-title text-base font-semibold text-slate-900 dark:text-[#e8f1ec]">
              {title}
            </h3>
            <p className="zop-document-filename text-xs text-slate-500 dark:text-[#a6bfb2] mt-0.5">
              {fileName || 'Documento adjunto'}
            </p>
          </div>
          <div className="zv-document-actions flex items-center gap-2">
            {safeFile ? (
              <a href={fileDataUrl} download={safeDownloadName(fileName)} className={downloadClass}>
                <Download className="w-4 h-4" aria-hidden="true" />
                Descargar
              </a>
            ) : showFileActions ? (
              <button type="button" disabled className={downloadClass}>
                <Download className="w-4 h-4" aria-hidden="true" />
                Descargar
              </button>
            ) : null}
            {showFileActions ? (
              <button type="button" onClick={requestPrint} disabled={!printReady || printing} className="pp-btn alt">
                <Printer size={16} aria-hidden="true" /> Imprimir
              </button>
            ) : null}
            <button
              type="button"
              autoFocus
              data-zoovio-autofocus
              onClick={onClose}
              aria-label="Cerrar vista previa"
              className="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-slate-500 dark:text-[#a6bfb2] hover:bg-slate-100 dark:hover:bg-[#1e352c] hover:text-slate-900 dark:hover:text-[#e8f1ec] transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="zpa-document-body p-5 overflow-y-auto flex-1 bg-slate-50 dark:bg-[#0d1713] space-y-4">
          {pendingPdf ? (
            <DocumentPreviewPdfFrame loading="Leyendo archivo…" error={preparationError} />
          ) : preparing ? (
            <p role="status">Leyendo archivo…</p>
          ) : preparationError ? (
            <p role="alert">{preparationError}</p>
          ) : isImage ? (
            <div className="bg-white dark:bg-[#13211b] border border-slate-200 dark:border-[#273e34] rounded-xl p-2 flex items-center justify-center">
              <img
                ref={imageRef}
                data-zv-print-image
                src={fileDataUrl}
                onLoad={() => setImageReady(true)}
                onError={() => setImageFailed(true)}
                alt={title}
                referrerPolicy="no-referrer"
                className="max-h-[60vh] max-w-full w-auto object-contain rounded-lg"
              />
            </div>
          ) : isPdf ? (
            <PdfPreviewBoundary key={fileDataUrl}>
              <Suspense fallback={<DocumentPreviewPdfFrame loading="Preparando visor de PDF…" />}>
                <PdfDocumentCanvas dataUrl={fileDataUrl} printRequested={printRequested} onReady={() => setPdfReady(true)}
                  onPrinted={(message) => { setPrinting(false); setPrintFeedback(message || ''); }} />
              </Suspense>
            </PdfPreviewBoundary>
          ) : previewText !== null ? (
            <pre className="zv-document-text" data-zv-print-text>{previewText}</pre>
          ) : (
            <div className="bg-white dark:bg-[#13211b] border border-slate-200 dark:border-[#273e34] rounded-xl p-8 text-center space-y-2">
              <FileText className="w-8 h-8 text-teal-700 dark:text-teal-400 mx-auto" />
              <p className="text-sm font-medium text-slate-900 dark:text-[#e8f1ec]">
                Vista previa no disponible
              </p>
              <p className="text-xs text-slate-500 dark:text-[#a6bfb2] max-w-md mx-auto">
                No hay un archivo compatible adjunto. Utiliza la descarga autorizada desde el registro original si está disponible.
              </p>
            </div>
          )}

          {printing ? <p role="status">Preparando impresión…</p> : null}
          {printFeedback ? <p role="alert">{printFeedback}</p> : null}

          {notes ? (
            <div className="bg-white dark:bg-[#13211b] border border-slate-200 dark:border-[#273e34] rounded-xl p-4">
              <p className="text-xs font-medium text-slate-500 dark:text-[#a6bfb2] mb-1">
                Notas del documento
              </p>
              <p className="zop-document-notes text-sm text-slate-700 dark:text-[#d7ebe0] leading-relaxed">{notes}</p>
            </div>
          ) : null}
        </div>
      </div>
    </dialog>,
    document.body
  );
}
