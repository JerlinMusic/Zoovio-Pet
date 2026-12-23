import { useEffect, useRef, useState } from 'react';
import { AnnotationMode, getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy, type RenderTask } from 'pdfjs-dist/legacy/build/pdf.mjs';
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';

import { DocumentPreviewPdfFrame } from './DocumentPreviewPdfFrame';

GlobalWorkerOptions.workerSrc = workerUrl;

const MAX_ENCODED_PDF_LENGTH = 14 * 1024 * 1024;

function decodePdfData(dataUrl: string): Uint8Array {
  const prefix = /^data:application\/pdf;base64,/i.exec(dataUrl);
  if (!prefix || dataUrl.length - prefix[0].length > MAX_ENCODED_PDF_LENGTH) throw new Error('Invalid PDF data');
  const encoded = dataUrl.slice(prefix[0].length);
  const fromBase64 = (Uint8Array as typeof Uint8Array & { fromBase64?: (value: string) => Uint8Array }).fromBase64;
  if (fromBase64) return fromBase64.call(Uint8Array, encoded);

  const decoded = atob(encoded);
  const bytes = new Uint8Array(decoded.length);
  for (let index = 0; index < decoded.length; index++) bytes[index] = decoded.charCodeAt(index);
  return bytes;
}

function renderPage(page: PDFPageProxy, canvas: HTMLCanvasElement, width: number): RenderTask {
  const original = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(width / original.width, 1800 / original.height) });
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  // Flatten annotations into pixels; do not instantiate scripts, links or interactive forms.
  return page.render({ canvas, viewport, annotationMode: AnnotationMode.ENABLE });
}

export default function PdfDocumentCanvas({ dataUrl, printRequested, onPrinted, onReady }: {
  dataUrl: string;
  printRequested: number;
  onPrinted: (message?: string) => void;
  onReady: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<{ document?: PDFDocumentProxy; error?: string }>({});
  const [pageNumber, setPageNumber] = useState(1);
  const [zoom, setZoom] = useState(100);
  const [pageText, setPageText] = useState('');
  const [renderedPage, setRenderedPage] = useState(0);
  const [renderError, setRenderError] = useState(false);
  const [printPages, setPrintPages] = useState<string[]>([]);
  const printHandled = useRef(0);
  const printCallback = useRef(onPrinted);
  printCallback.current = onPrinted;
  const readyCallback = useRef(onReady);
  readyCallback.current = onReady;

  useEffect(() => {
    let live = true;
    let task: ReturnType<typeof getDocument> | undefined;
    // Let the stable viewer frame paint before starting the full base64 decode.
    const timer = window.setTimeout(() => {
      let data: Uint8Array;
      try {
        data = decodePdfData(dataUrl);
      } catch {
        setState({ error: 'Este archivo es demasiado grande o no es un PDF válido.' });
        return;
      }
      const assets = new URL(import.meta.env.BASE_URL + 'pdf-resources/', window.location.href).href;
      try {
        task = getDocument({
          data, cMapUrl: assets + 'cmaps/', cMapPacked: true,
          standardFontDataUrl: assets + 'standard_fonts/', wasmUrl: assets + 'wasm/',
          iccUrl: assets + 'iccs/', maxImageSize: 24000000,
          enableXfa: false, stopAtErrors: true,
        });
        task.promise.then(document => { if (live) setState({ document }); })
          .catch(() => { if (live) setState({ error: 'No se pudo abrir este PDF. Puede estar dañado o protegido con contraseña.' }); });
      } catch {
        setState({ error: 'No se pudo cargar el visor. Puedes descargar el PDF original.' });
      }
    }, 0);
    return () => { live = false; window.clearTimeout(timer); void task?.destroy().catch(() => {}); };
  }, [dataUrl]);

  useEffect(() => {
    if (!state.document) return;
    let live = true;
    let task: RenderTask | undefined;
    let page: PDFPageProxy | undefined;
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRenderError(false);
    void (async () => {
      try {
        page = await state.document!.getPage(pageNumber);
        if (!live) return;
        task = renderPage(page, canvas, 1260);
        await task.promise;
        if (!live) return;
        setRenderedPage(pageNumber);
        readyCallback.current();
        setPageText('');
        try {
          const content = await page.getTextContent();
          if (live) setPageText(content.items.filter(item => 'str' in item).slice(0, 2000).map(item => item.str).join(' ').slice(0, 12000));
        } catch { /* Rendering still succeeds for scanned pages without readable text. */ }
      } catch {
        if (live) setRenderError(true);
      } finally { page?.cleanup(); }
    })();
    return () => { live = false; task?.cancel(); };
  }, [pageNumber, state.document]);

  useEffect(() => {
    if (!printRequested || printHandled.current === printRequested) return;
    if (state.error) {
      printHandled.current = printRequested;
      printCallback.current(state.error);
      return;
    }
    const pdf = state.document;
    if (!pdf) return;
    printHandled.current = printRequested;
    let live = true;
    let task: RenderTask | undefined;
    void (async () => {
      if (pdf.numPages > 40) {
        printCallback.current('Para imprimir un PDF de más de 40 páginas, descárgalo y usa el visor de tu dispositivo.');
        return;
      }
      const pages: string[] = [];
      const canvas = document.createElement('canvas');
      try {
        for (let n = 1; n <= pdf.numPages && live; n++) {
          const page = await pdf.getPage(n);
          if (!live) return;
          try {
            task = renderPage(page, canvas, 1300);
            await task.promise;
            pages.push(canvas.toDataURL('image/jpeg', 0.88));
          } finally { page.cleanup(); }
        }
        if (live) setPrintPages(pages);
      } catch {
        if (live) printCallback.current('No se preparó la impresión. Puedes descargar el PDF original.');
      } finally { canvas.width = canvas.height = 0; }
    })();
    return () => { live = false; task?.cancel(); };
  }, [printRequested, state]);

  useEffect(() => {
    if (printPages.length === 0) return;
    let live = true;
    const cleanup = () => { setPrintPages([]); printCallback.current(); };
    const images = [...document.querySelectorAll<HTMLImageElement>('.zv-document-print > img')];
    void Promise.all(images.map(img => img.decode())).then(() => {
      if (!live) return;
      window.addEventListener('afterprint', cleanup, { once: true });
      try { window.print(); } catch { cleanup(); }
    }).catch(() => {
      if (live) { setPrintPages([]); printCallback.current('No se preparó la impresión.'); }
    });
    return () => { live = false; window.removeEventListener('afterprint', cleanup); };
  }, [printPages]);

  return (
    <>
      <DocumentPreviewPdfFrame
        page={pageNumber}
        total={state.document?.numPages}
        zoom={zoom}
        onPage={direction => {
          setPageNumber(value => Math.max(1, Math.min(state.document?.numPages ?? 1, value + direction)));
        }}
        onZoom={() => setZoom(value => value === 200 ? 100 : value + 50)}
        loading={renderedPage !== pageNumber ? 'Cargando página del PDF…' : undefined}
        error={state.error || (renderError ? 'No se pudo mostrar esta página.' : undefined)}
      >
        <div className="zv-pdf-scroll" tabIndex={0} aria-label={zoom > 100 ? 'Página ampliada desplazable' : 'Página del PDF desplazable'}>
          <canvas ref={canvasRef} hidden={renderedPage !== pageNumber || renderError} className="zv-pdf-page" role="img"
            aria-label={`Página ${pageNumber} del documento PDF`}
            style={zoom > 100 ? { width: `${zoom}%`, maxWidth: 'none' } : undefined} />
        </div>
      </DocumentPreviewPdfFrame>
      {pageText && renderedPage === pageNumber && !renderError ? <p className="sr-only">{pageText}</p> : null}
      {printPages.length > 0 ? <div className="zv-document-print">{printPages.map((src, i) => <img key={i} src={src} alt={`Página ${i + 1}`} />)}</div> : null}
    </>
  );
}
