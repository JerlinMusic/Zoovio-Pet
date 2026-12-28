import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowRight, Clock3, Search, Star, X } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { indexAuthorizedSearch, groupAuthorizedSearch } from '../../lib/excellenceExperience';
import {
  readWorkspaceMemory,
  savePushRecent,
  saveToggleFavorite,
  type WorkspaceMemoryScope,
  type WorkspaceMemorySnapshot,
} from '../../lib/workspaceMemory';

export interface ZoovioSearchResult {
  id: string;
  group: string;
  title: string;
  detail?: string;
  keywords?: readonly string[];
  action: () => void;
}

interface UniversalSearchModalProps {
  open: boolean;
  onClose: () => void;
  results: ZoovioSearchResult[];
  scopeKey?: WorkspaceMemoryScope;
  placeholder?: string;
  ariaLabel?: string;
}

export function UniversalSearchModal({
  open,
  onClose,
  results,
  scopeKey = 'owner',
  placeholder = 'Busca mascotas, citas, documentos, productos o secciones',
  ariaLabel = 'Buscar en Zoovio PET',
}: UniversalSearchModalProps) {
  const ref = useRef<HTMLElement | null>(null);
  const skipRestoreFocusRef = useRef(false);
  const backdropRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [memory, setMemory] = useState<WorkspaceMemorySnapshot>(() => ({ favorites: [], recents: [] }));
  const deferredQuery = useDeferredValue(query);
  const pending = query !== deferredQuery;
  const close = () => { setQuery(''); onClose(); };
  useAccessibleModal(open, ref, close, skipRestoreFocusRef);

  useEffect(() => {
    if (open) skipRestoreFocusRef.current = false;
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setMemory(readWorkspaceMemory(scopeKey));
  }, [open, scopeKey]);

  useLayoutEffect(() => {
    if (!open || !backdropRef.current) return;
    const backdrop = backdropRef.current;
    backdrop.style.removeProperty('--zsearch-anchor-right');
    backdrop.style.removeProperty('--zsearch-anchor-top');
    const viewport = window.visualViewport;
    if (!viewport) return;
    const syncViewport = () => {
      if (viewport.scale !== 1) {
        backdrop.style.removeProperty('--zsearch-visible-top');
        backdrop.style.removeProperty('--zsearch-visible-height');
        return;
      }
      backdrop.style.setProperty('--zsearch-visible-top', `${Math.max(0, viewport.offsetTop)}px`);
      backdrop.style.setProperty('--zsearch-visible-height', `${viewport.height}px`);
    };
    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
    };
  }, [open]);

  const resultsById = useMemo(() => {
    const map = new Map<string, ZoovioSearchResult>();
    for (const r of results) map.set(r.id, r);
    return map;
  }, [results]);

  const favoriteItems = useMemo(
    () => memory.favorites.map((id) => resultsById.get(id)).filter((item): item is ZoovioSearchResult => Boolean(item)),
    [memory.favorites, resultsById]
  );

  const recentItems = useMemo(
    () =>
      memory.recents
        .filter((id) => !memory.favorites.includes(id))
        .map((id) => resultsById.get(id))
        .filter((item): item is ZoovioSearchResult => Boolean(item)),
    [memory.recents, memory.favorites, resultsById]
  );

  const searchIndex = useMemo(() => (open ? indexAuthorizedSearch(results) : []), [open, results]);
  const { total, shown, single, groups } = useMemo(
    () => groupAuthorizedSearch(searchIndex, deferredQuery),
    [searchIndex, deferredQuery]
  );

  if (!open) return null;

  const selectResult = (result: ZoovioSearchResult) => {
    if (pending) return;
    setMemory(savePushRecent(scopeKey, result.id));
    // The destination's reveal logic owns focus after a navigation result is selected.
    // Avoid restoring focus to the search trigger when the modal closes.
    skipRestoreFocusRef.current = true;
    close();
    result.action();
  };

  const handleToggleFavorite = (id: string) => {
    setMemory(saveToggleFavorite(scopeKey, id));
  };

  const navigateResults = (event: KeyboardEvent<HTMLElement>) => {
    if (pending || event.nativeEvent.isComposing || event.defaultPrevented) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('.zds-search-result') ?? []);
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const inInput = event.target === inputRef.current;
    if (!inInput && index < 0) return;
    if (inInput && event.key === 'Enter' && single) {
      event.preventDefault();
      selectResult(single);
      return;
    }
    if (buttons.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      buttons[Math.min(index + 1, buttons.length - 1)].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (index <= 0) inputRef.current?.focus({ preventScroll: true });
      else buttons[index - 1].focus();
    } else if (index >= 0 && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault();
      buttons[event.key === 'Home' ? 0 : buttons.length - 1].focus();
    }
  };

  const renderResultRow = (x: ZoovioSearchResult, keyPrefix = '') => {
    const isFav = memory.favorites.includes(x.id);
    return (
      <div key={`${keyPrefix}${x.id}`} className="zsearch-row">
        <button className="zds-search-result" type="button" disabled={pending} onClick={() => selectResult(x)}>
          <span>
            <strong>{x.title}</strong>
            {x.detail ? <small>{x.detail}</small> : null}
          </span>
          <ArrowRight size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          className={`zsearch-fav-btn${isFav ? ' is-active' : ''}`}
          aria-label={isFav ? `Quitar ${x.title} de favoritos` : `Guardar ${x.title} en favoritos`}
          aria-pressed={isFav}
          title={isFav ? 'Quitar de favoritos' : 'Fijar en favoritos'}
          onClick={() => handleToggleFavorite(x.id)}
        >
          <Star size={14} fill={isFav ? 'currentColor' : 'none'} aria-hidden="true" />
        </button>
      </div>
    );
  };

  const showQuickMemory = !deferredQuery.trim() && (favoriteItems.length > 0 || recentItems.length > 0);

  return (
    <div ref={backdropRef} className="zds-backdrop znative-search-backdrop" onClick={close}>
      <section
        ref={ref}
        tabIndex={-1}
        className="zds-search-dialog znative-search-sheet"
        role="dialog"
        aria-modal="true"
        aria-label={ariaLabel}
        aria-describedby="zex-search-status"
        onKeyDown={navigateResults}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="zds-search-heading">
          <Search size={20} aria-hidden="true" />
          <input
            ref={inputRef}
            data-zoovio-autofocus
            autoComplete="off"
            inputMode="search"
            spellCheck={false}
            maxLength={160}
            className="pp-input"
            aria-label={ariaLabel}
            placeholder={placeholder}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          {query ? (
            <button
              type="button"
              className="pp-btn alt zop-search-clear"
              aria-label="Limpiar búsqueda"
              onClick={() => {
                setQuery('');
                inputRef.current?.focus({ preventScroll: true });
              }}
            >
              Limpiar
            </button>
          ) : null}
          <button type="button" className="pp-btn alt" aria-label="Cerrar búsqueda" onClick={close}>
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        <p id="zex-search-status" className="muted zex-search-status" role="status" aria-live="polite">
          {pending
            ? 'Buscando…'
            : `${total} ${total === 1 ? 'resultado' : 'resultados'} en tu espacio autorizado${shown < total ? ` · Mostrando ${shown}` : ''}`}
        </p>

        <div className="zds-search-results" aria-busy={pending}>
          {showQuickMemory ? (
            <>
              {favoriteItems.length > 0 ? (
                <section aria-label="Favoritos">
                  <h3 className="zsearch-group-icon"><Star size={12} aria-hidden="true" /> Favoritos</h3>
                  {favoriteItems.map((item) => renderResultRow(item, 'fav:'))}
                </section>
              ) : null}
              {recentItems.length > 0 ? (
                <section aria-label="Recientes">
                  <h3 className="zsearch-group-icon"><Clock3 size={12} aria-hidden="true" /> Recientes</h3>
                  {recentItems.map((item) => renderResultRow(item, 'rec:'))}
                </section>
              ) : null}
            </>
          ) : null}

          {groups.map((g) => (
            <section key={g.name}>
              <h3>{g.name}</h3>
              {g.items.map((x) => renderResultRow(x))}
            </section>
          ))}

          {!pending && total === 0 ? (
            <div className="premium-empty-state">No encontramos coincidencias. Prueba otra palabra.</div>
          ) : null}
        </div>

        <footer className="zsearch-hints" aria-hidden="true">
          <span><kbd>↑</kbd><kbd>↓</kbd> navegar</span>
          <span><kbd>Enter</kbd> abrir</span>
          <span><kbd>Esc</kbd> cerrar</span>
          <span><kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>K</kbd> búsqueda rápida</span>
        </footer>
      </section>
    </div>
  );
}
