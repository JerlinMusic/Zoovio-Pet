import { useDeferredValue, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Search, X, ArrowRight } from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import { indexAuthorizedSearch, groupAuthorizedSearch } from '../../lib/excellenceExperience';
export interface ZoovioSearchResult { id: string; group: string; title: string; detail?: string; keywords?: readonly string[]; action: () => void }
export function UniversalSearchModal({open,onClose,results}: {open:boolean;onClose:()=>void;results:ZoovioSearchResult[]}) {
  const ref = useRef<HTMLElement|null>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [query,setQuery] = useState('');
  const deferredQuery = useDeferredValue(query);
  const pending = query !== deferredQuery;
  const close = () => { setQuery(''); onClose(); };
  useAccessibleModal(open,ref,close);
  useLayoutEffect(() => {
    if (!open || !backdropRef.current) return;
    const backdrop = backdropRef.current;
    const syncAnchor = () => {
      const trigger = document.getElementById('headerContextualSearchBtn');
      const rect = trigger?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        const rightOffset = Math.max(8, Math.round(window.innerWidth - rect.right));
        const topOffset = Math.max(6, Math.round(rect.top - 2));
        backdrop.style.setProperty('--zsearch-anchor-right', `${rightOffset}px`);
        backdrop.style.setProperty('--zsearch-anchor-top', `${topOffset}px`);
      } else {
        backdrop.style.removeProperty('--zsearch-anchor-right');
        backdrop.style.removeProperty('--zsearch-anchor-top');
      }
    };
    syncAnchor();
    window.addEventListener('resize', syncAnchor);
    const viewport = window.visualViewport;
    if (!viewport) {
      return () => {
        window.removeEventListener('resize', syncAnchor);
      };
    }
    const syncViewport = () => {
      // The virtual keyboard can shrink just the visual viewport in iOS/Chrome.
      // Leave pinch zoom to the browser; never move focus or scroll the page here.
      if (viewport.scale !== 1) {
        backdrop.style.removeProperty('--zsearch-visible-top');
        backdrop.style.removeProperty('--zsearch-visible-height');
        return;
      }
      backdrop.style.setProperty('--zsearch-visible-top', `${Math.max(0, viewport.offsetTop)}px`);
      backdrop.style.setProperty('--zsearch-visible-height', `${viewport.height}px`);
      syncAnchor();
    };
    syncViewport();
    viewport.addEventListener('resize', syncViewport);
    viewport.addEventListener('scroll', syncViewport);
    return () => {
      window.removeEventListener('resize', syncAnchor);
      viewport.removeEventListener('resize', syncViewport);
      viewport.removeEventListener('scroll', syncViewport);
    };
  }, [open]);
  const searchIndex = useMemo(() => open ? indexAuthorizedSearch(results) : [], [open,results]);
  const {total,shown,single,groups} = useMemo(() => groupAuthorizedSearch(searchIndex,deferredQuery), [searchIndex,deferredQuery]);
  if (!open) return null;
  const selectResult = (result: ZoovioSearchResult) => { if (pending) return; close(); result.action(); };
  const navigateResults = (event: KeyboardEvent<HTMLElement>) => {
    if (pending || event.nativeEvent.isComposing || event.defaultPrevented) return;
    const buttons = Array.from(ref.current?.querySelectorAll<HTMLButtonElement>('.zds-search-result') ?? []);
    const index = buttons.indexOf(event.target as HTMLButtonElement);
    const inInput = event.target === inputRef.current;
    if (!inInput && index < 0) return;
    if (inInput && event.key === 'Enter' && single) {
      event.preventDefault(); selectResult(single); return;
    }
    if (buttons.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault(); buttons[Math.min(index + 1, buttons.length - 1)].focus();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (index <= 0) inputRef.current?.focus({ preventScroll: true });
      else buttons[index - 1].focus();
    } else if (index >= 0 && (event.key === 'Home' || event.key === 'End')) {
      event.preventDefault(); buttons[event.key === 'Home' ? 0 : buttons.length - 1].focus();
    }
  };
  return <div ref={backdropRef} className="zds-backdrop znative-search-backdrop" onClick={close}>
    <section ref={ref} tabIndex={-1} className="zds-search-dialog znative-search-sheet" role="dialog" aria-modal="true" aria-label="Buscar en Zoovio PET" aria-describedby="zex-search-status" onKeyDown={navigateResults} onClick={e=>e.stopPropagation()}>
      <div className="zds-search-heading"><Search size={20} aria-hidden="true"/><input ref={inputRef} data-zoovio-autofocus autoComplete="off" inputMode="search" spellCheck={false} maxLength={160} className="pp-input" aria-label="Buscar en Zoovio PET" placeholder="Busca mascotas, citas, documentos o secciones" value={query} onChange={e=>setQuery(e.target.value)}/>{query ? <button type="button" className="pp-btn alt zop-search-clear" aria-label="Limpiar búsqueda" onClick={() => {setQuery(""); inputRef.current?.focus({ preventScroll: true });}}>Limpiar</button> : null}<button type="button" className="pp-btn alt" aria-label="Cerrar búsqueda" onClick={close}><X size={18} aria-hidden="true"/></button></div>
      <p id="zex-search-status" className="muted zex-search-status" role="status" aria-live="polite">{pending ? "Buscando…" : `${total} ${total===1?"resultado":"resultados"} en tu espacio autorizado${shown<total?` · Mostrando ${shown}`:""}`}</p>
      <div className="zds-search-results" aria-busy={pending}>{groups.map(g=><section key={g.name}><h3>{g.name}</h3>{g.items.map(x=><button key={x.id} className="zds-search-result" type="button" disabled={pending} onClick={()=>selectResult(x)}><span><strong>{x.title}</strong><small>{x.detail}</small></span><ArrowRight size={16} aria-hidden="true"/></button>)}</section>)}{!pending&&total===0&&<div className="premium-empty-state">No encontramos coincidencias. Prueba otra palabra.</div>}</div>
    </section>
  </div>;
}
