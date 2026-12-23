import type { ReactNode } from 'react';

type PdfFrameProps = {
  children?: ReactNode;
  page?: number;
  total?: number;
  zoom?: number;
  onPage?: (direction: -1 | 1) => void;
  onZoom?: () => void;
  loading?: string;
  error?: string;
};

/** Keep exactly the same controls and page region during module load, decoding and paging. */
export function DocumentPreviewPdfFrame({
  children, page = 1, total, zoom = 100, onPage, onZoom, loading, error,
}: PdfFrameProps) {
  return (
    <section className="zv-pdf-frame" aria-label="Vista del PDF">
      <nav className="controls zv-pdf-navigation" aria-label="Páginas del PDF">
        <button type="button" className="pp-btn alt" onClick={() => onPage?.(-1)} disabled={!total || page <= 1}>Anterior</button>
        <span role="status">{total ? `Página ${page} de ${total}` : 'Páginas del PDF'}</span>
        <button type="button" className="pp-btn alt" onClick={() => onPage?.(1)} disabled={!total || page >= total}>Siguiente</button>
        <button type="button" className="pp-btn alt" onClick={onZoom} disabled={!total} aria-label={zoom === 200 ? 'Restablecer zoom del PDF' : 'Ampliar PDF'}>{zoom}%</button>
      </nav>
      <div className="zv-pdf-stage">
        {children}
        {error ? <p role="alert" className="zv-pdf-page-status">{error}</p> : loading ? (
          <p role="status" className="zv-pdf-page-status">{loading}</p>
        ) : null}
      </div>
    </section>
  );
}
