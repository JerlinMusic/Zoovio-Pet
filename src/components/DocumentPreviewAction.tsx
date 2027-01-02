import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { Eye } from 'lucide-react';

const DocumentPreviewModal = lazy(() =>
  import('./DocumentPreviewModal').then((mod) => ({ default: mod.DocumentPreviewModal }))
);

type PreviewSource =
  | { file: File }
  | { fileDataUrl: string; fileName: string; mimeType?: string }
  | { createPdf: () => { blob: Blob; filename: string }; fileName: string; scope: string };

type SourceIdentity = File | string;
type OpenPreview = {
  original: SourceIdentity;
  data: string;
  name: string;
  preparing?: boolean;
  error?: string;
};

export function DocumentPreviewAction({ source, title, label = 'Ver documento', className = 'pp-btn alt' }: {
  source: PreviewSource;
  title?: string;
  label?: string;
  className?: string;
}) {
  const [preview, setPreview] = useState<OpenPreview | null>(null);
  const [error, setError] = useState('');
  const readerRef = useRef<FileReader | null>(null);
  const original = 'file' in source ? source.file : 'createPdf' in source ? source.scope : source.fileDataUrl;
  const fileName = 'file' in source ? source.file.name : source.fileName;
  const mimeType = ('file' in source ? source.file.type : 'createPdf' in source ? 'application/pdf' : source.mimeType) || '';
  const activePreview = preview?.original === original ? preview : null;

  function stopReader() {
    const reader = readerRef.current;
    readerRef.current = null;
    if (reader?.readyState === FileReader.LOADING) reader.abort();
  }

  useEffect(() => {
    setPreview(null);
    setError('');
    return stopReader;
  }, [original]);

  function show() {
    if (readerRef.current || activePreview) return;
    setError('');
    if ('fileDataUrl' in source) {
      setPreview({ original, data: source.fileDataUrl, name: fileName });
      return;
    }
    let file: Blob;
    let name: string;
    try {
      if ('createPdf' in source) {
        const generated = source.createPdf();
        file = generated.blob;
        name = generated.filename || fileName;
      } else {
        file = source.file;
        name = fileName;
      }
    } catch {
      setError('No se pudo preparar el PDF.');
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setError('El archivo supera el tamaño permitido para la vista previa.');
      return;
    }
    const reader = new FileReader();
    readerRef.current = reader;
    setPreview({ original, data: '', name, preparing: true });

    const readError = () => {
      if (readerRef.current !== reader) return;
      readerRef.current = null;
      setPreview({ original, data: '', name, error: 'No se pudo leer el archivo.' });
    };
    reader.onload = () => {
      if (readerRef.current !== reader) return;
      if (typeof reader.result !== 'string') { readError(); return; }
      readerRef.current = null;
      setPreview({ original, data: reader.result, name });
    };
    reader.onerror = readError;
    try { reader.readAsDataURL(file); } catch { readError(); }
  }

  return (
    <>
      <button type="button" className={className} onClick={show} aria-label={`${label}: ${fileName}`}>
        <Eye size={15} aria-hidden="true" /> {label}
      </button>
      {error ? <span role="alert">{error}</span> : null}
      {activePreview ? (
        <Suspense fallback={null}>
          <DocumentPreviewModal
            isOpen
            title={title || fileName}
            fileName={activePreview.name}
            mimeType={mimeType}
            fileDataUrl={activePreview.data}
            preparing={activePreview.preparing}
            preparationError={activePreview.error}
            onClose={() => { stopReader(); setPreview(null); }}
          />
        </Suspense>
      ) : null}
    </>
  );
}
