import React, { useDeferredValue, useEffect, useId, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  ArrowRight,
  Download,
  Eye,
  FileText,
  FlaskConical,
  HeartPulse,
  Mic,
  MicOff,
  Pencil,
  Pill,
  Plus,
  Search,
  Stethoscope,
  Syringe,
  X,
} from 'lucide-react';
import {
  searchActivePetHistory,
  type PredictiveHighlightRange,
  type PredictiveHistoryItem,
} from '../lib/predictiveSearch';
import {
  createBrowserSpeechRecognition,
  isBrowserSpeechRecognitionSupported,
  mapSpeechRecognitionError,
  parseVoiceHistoryCommand,
  type BrowserSpeechRecognitionInstance,
  type VoiceHistoryFacilityFilter,
  type VoiceHistoryFilterCategory,
} from '../lib/voiceSearch';

interface PredictiveHistorySearchProps {
  petName: string;
  items: PredictiveHistoryItem[];
  onSelectItem: (item: PredictiveHistoryItem) => void;
  onPreviewDocument: (item: PredictiveHistoryItem) => void;
  onDownloadDocument: (item: PredictiveHistoryItem) => void;
  onEditItem: (item: PredictiveHistoryItem) => void;
  onApplyFilterToHistory: (queryText: string) => void;
  onApplyVoiceFilter?: (filter: {
    queryText: string;
    typeFilter: VoiceHistoryFilterCategory;
    facilityFilter: VoiceHistoryFacilityFilter;
    spokenText: string;
  }) => void;
  onClearVoiceFilter?: () => void;
  onOpenInTimeline?: (queryText: string) => void;
  canEditClinicalRecords?: boolean;
  onQuickRegisterVisit?: () => void;
  onQuickAddDocument?: () => void;
  embedded?: boolean;
}

const QUICK_STARTERS = ['Vacuna', 'Consulta', 'Examen', 'Fórmula', 'Historia clínica'];

function renderHighlightedText(text: string, ranges: PredictiveHighlightRange[]) {
  if (!text || ranges.length === 0) return text;
  const parts: React.ReactNode[] = [];
  let cursor = 0;
  for (let i = 0; i < ranges.length; i++) {
    const r = ranges[i];
    if (r.start > cursor) {
      parts.push(text.slice(cursor, r.start));
    }
    parts.push(
      <mark key={`${r.start}-${r.end}`} className="predictive-highlight">
        {text.slice(r.start, r.end)}
      </mark>
    );
    cursor = r.end;
  }
  if (cursor < text.length) {
    parts.push(text.slice(cursor));
  }
  return parts;
}

function getItemIcon(item: PredictiveHistoryItem) {
  const cat = `${item.typeLabel} ${item.categoryLabel}`.toLocaleLowerCase('es');
  if (cat.includes('vacuna')) return <Syringe size={16} aria-hidden="true" />;
  if (cat.includes('consulta') || cat.includes('control'))
    return <Stethoscope size={16} aria-hidden="true" />;
  if (cat.includes('examen') || cat.includes('resultado'))
    return <FlaskConical size={16} aria-hidden="true" />;
  if (cat.includes('fórmula') || cat.includes('medicamento') || cat.includes('tratamiento'))
    return <Pill size={16} aria-hidden="true" />;
  if (item.kind === 'documento') return <FileText size={16} aria-hidden="true" />;
  return <HeartPulse size={16} aria-hidden="true" />;
}

export function PredictiveHistorySearch({
  petName,
  items,
  onSelectItem,
  onPreviewDocument,
  onDownloadDocument,
  onEditItem,
  onApplyFilterToHistory,
  onApplyVoiceFilter,
  onClearVoiceFilter,
  onOpenInTimeline,
  canEditClinicalRecords = false,
  onQuickRegisterVisit,
  onQuickAddDocument,
  embedded = false,
}: PredictiveHistorySearchProps) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);

  const [voiceSupported] = useState(() => isBrowserSpeechRecognitionSupported());
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceFeedback, setVoiceFeedback] = useState('');
  const [voiceError, setVoiceError] = useState('');

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const recognitionRef = useRef<BrowserSpeechRecognitionInstance | null>(null);
  const mountedRef = useRef(true);
  const listboxId = useId();
  const statusId = useId();
  const shouldReduceMotion = useReducedMotion();

  const deferredQuery = useDeferredValue(query);
  const searchResult = useMemo(
    () => searchActivePetHistory(items, deferredQuery, 8),
    [items, deferredQuery]
  );
  const waitingForLatestQuery = query.trim() !== deferredQuery.trim();
  const hasQuery = deferredQuery.trim().length > 0;

  const displayedItems = useMemo(() => {
    if (waitingForLatestQuery) return [];
    if (hasQuery) {
      return searchResult.matches.map((m) => ({
        item: m.item,
        titleHighlights: m.titleHighlights,
        clinicHighlights: m.clinicHighlights,
        snippetText: m.snippetText,
        snippetHighlights: m.snippetHighlights,
      }));
    }
    return searchResult.recentItems.map((item) => ({
      item,
      titleHighlights: [] as PredictiveHighlightRange[],
      clinicHighlights: [] as PredictiveHighlightRange[],
      snippetText: item.notes
        ? item.notes.length > 90
          ? `${item.notes.slice(0, 87)}…`
          : item.notes
        : '',
      snippetHighlights: [] as PredictiveHighlightRange[],
    }));
  }, [hasQuery, searchResult, waitingForLatestQuery]);

  useEffect(() => {
    setActiveIndex(-1);
  }, [query, petName]);

  useEffect(() => {
    if (!open || activeIndex < 0) return;
    const item = displayedItems[activeIndex]?.item;
    if (!item) return;
    const activeEl = document.getElementById(`${listboxId}-opt-${item.key}`);
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [open, activeIndex, displayedItems, listboxId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup abort errors
      }
      recognitionRef.current = null;
    };
  }, []);

  useEffect(() => {
    const handleOutsideClick = (event: MouseEvent) => {
      if (!containerRef.current) return;
      if (!containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  const handleToggleVoiceSearch = () => {
    setVoiceError('');
    if (!voiceSupported) {
      setVoiceFeedback('');
      setVoiceError(
        'Tu navegador no admite reconocimiento de voz web. Prueba en Chrome, Edge o Safari, o escribe tu búsqueda.'
      );
      return;
    }

    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      setInterimTranscript('');
      return;
    }

    const recognition = createBrowserSpeechRecognition('es-CO');
    if (!recognition) {
      setVoiceError('No fue posible inicializar el micrófono para búsqueda por voz.');
      return;
    }

    recognitionRef.current = recognition;
    setVoiceFeedback('');
    setInterimTranscript('');
    let processedFinal = false;

    recognition.onstart = () => {
      if (!mountedRef.current) return;
      setIsListening(true);
      setVoiceError('');
      setVoiceFeedback('Escuchando comando… Ej: "filtrar vacunas", "buscar examen" o "limpiar filtros".');
    };

    recognition.onresult = (event) => {
      if (!mountedRef.current) return;
      let interim = '';
      let finalText = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res?.[0]?.transcript || '';
        if (res?.isFinal) {
          finalText += piece;
        } else {
          interim += piece;
        }
      }

      if (interim.trim()) {
        setInterimTranscript(interim.trim());
      }

      if (finalText.trim() && !processedFinal) {
        processedFinal = true;
        const spoken = finalText.trim();
        setInterimTranscript('');
        const parsed = parseVoiceHistoryCommand(spoken);

        if (parsed.action === 'clear') {
          setQuery('');
          setOpen(false);
          setVoiceFeedback(`"${spoken}" · ${parsed.summaryEs}`);
          if (onClearVoiceFilter) {
            onClearVoiceFilter();
          } else {
            onApplyFilterToHistory('');
          }
        } else if (parsed.action === 'timeline') {
          const targetQuery = parsed.filterQuery || parsed.displayQuery;
          setQuery(targetQuery);
          setOpen(false);
          setVoiceFeedback(`"${spoken}" · ${parsed.summaryEs}`);
          if (onOpenInTimeline) {
            onOpenInTimeline(targetQuery);
          } else {
            onApplyFilterToHistory(targetQuery);
          }
        } else {
          setQuery(parsed.displayQuery);
          setOpen(Boolean(parsed.displayQuery));
          setVoiceFeedback(`"${spoken}" · ${parsed.summaryEs}`);
          if (onApplyVoiceFilter) {
            onApplyVoiceFilter({
              queryText: parsed.filterQuery,
              typeFilter: parsed.typeFilter,
              facilityFilter: parsed.facilityFilter,
              spokenText: spoken,
            });
          } else {
            onApplyFilterToHistory(parsed.filterQuery || parsed.displayQuery);
          }
        }

        try {
          recognition.stop();
        } catch {
          // Ignore stop errors
        }
      }
    };

    recognition.onerror = (event) => {
      if (!mountedRef.current) return;
      setIsListening(false);
      setInterimTranscript('');
      const msg = mapSpeechRecognitionError(event.error);
      if (msg) {
        setVoiceError(msg);
        setVoiceFeedback('');
      }
    };

    recognition.onend = () => {
      if (!mountedRef.current) return;
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
    };

    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceError('No se pudo iniciar el micrófono. Verifica los permisos del navegador.');
    }
  };

  const handleSelectOption = (item: PredictiveHistoryItem) => {
    if (waitingForLatestQuery) return;
    setOpen(false);
    setActiveIndex(-1);
    onSelectItem(item);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      if (open) {
        setOpen(false);
        setActiveIndex(-1);
      } else if (query) {
        setQuery('');
      }
      return;
    }

    if (waitingForLatestQuery && ['ArrowDown', 'ArrowUp', 'Enter'].includes(e.key)) {
      e.preventDefault();
      return;
    }
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setOpen(true);
      return;
    }

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (displayedItems.length === 0) return;
      setActiveIndex((prev) => (prev + 1) % displayedItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (displayedItems.length === 0) return;
      setActiveIndex((prev) => (prev <= 0 ? displayedItems.length - 1 : prev - 1));
    } else if (e.key === 'Enter') {
      if (open && activeIndex >= 0 && displayedItems[activeIndex]) {
        e.preventDefault();
        handleSelectOption(displayedItems[activeIndex].item);
      } else if (hasQuery && searchResult.totalMatches > 0) {
        e.preventDefault();
        setOpen(false);
        onApplyFilterToHistory(query.trim());
      }
    }
  };

  const activeDescendantId =
    open && activeIndex >= 0 && displayedItems[activeIndex]
      ? `${listboxId}-opt-${displayedItems[activeIndex].item.key}`
      : undefined;

  return (
    <section
      ref={containerRef}
      className={`predictive-search-shell ${embedded ? 'is-embedded' : ''}`}
      aria-label={`Búsqueda predictiva en el historial de ${petName}`}
    >
      <div className={`predictive-search-bar ${isListening ? 'is-listening' : ''}`}>
        <div className="predictive-search-input-wrap">
          <Search size={18} className="predictive-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            id="activePetPredictiveSearch"
            type="search"
            className={`predictive-search-input ${query ? 'has-clear' : ''}`}
            role="combobox"
            aria-label={`Buscar en el historial de ${petName}`}
            aria-autocomplete="list"
            aria-expanded={open}
            aria-controls={listboxId}
            aria-activedescendant={activeDescendantId}
            aria-describedby={statusId}
            placeholder={
              isListening
                ? interimTranscript || 'Escuchando comando de voz…'
                : `Buscar registro o documento de ${petName} (ej. vacuna, examen, clínica)…`
            }
            value={isListening && interimTranscript ? interimTranscript : query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
          />
          <button
            type="button"
            className={`predictive-voice-btn ${isListening ? 'is-listening' : ''} ${
              !voiceSupported ? 'is-unsupported' : ''
            }`}
            aria-label={isListening ? 'Detener búsqueda por voz' : 'Filtrar historial por voz'}
            aria-pressed={isListening}
            title={
              !voiceSupported
                ? 'Reconocimiento de voz no disponible en este navegador'
                : isListening
                ? 'Escuchando… Clic para detener'
                : 'Filtrar historial por voz (ej. "filtrar vacunas", "limpiar filtros")'
            }
            onClick={handleToggleVoiceSearch}
          >
            {isListening ? (
              <span className="recording-pulse-dot" aria-hidden="true" />
            ) : voiceSupported ? (
              <Mic size={16} aria-hidden="true" />
            ) : (
              <MicOff size={16} aria-hidden="true" />
            )}
          </button>
          {query ? (
            <button
              type="button"
              className="predictive-clear-btn"
              aria-label="Limpiar búsqueda predictiva"
              onClick={() => {
                setQuery('');
                setVoiceFeedback('');
                setVoiceError('');
                setActiveIndex(-1);
                onClearVoiceFilter?.();
                inputRef.current?.focus();
              }}
            >
              <X size={16} aria-hidden="true" />
            </button>
          ) : null}
        </div>

        <span id={statusId} className="predictive-search-count tabular-nums" aria-live="polite">
          {waitingForLatestQuery ? 'Actualizando resultados…' : hasQuery
            ? `${searchResult.totalMatches} ${
                searchResult.totalMatches === 1 ? 'coincidencia' : 'coincidencias'
              }`
            : `${items.length} ${items.length === 1 ? 'elemento' : 'elementos'} en ${petName}`}
        </span>
      </div>

      {isListening || voiceFeedback || voiceError ? (
        <div
          className={`predictive-voice-status ${
            voiceError ? 'is-error' : isListening ? 'is-listening' : ''
          }`}
          role="status"
          aria-live="polite"
        >
          {isListening ? (
            <>
              <span className="recording-pulse-dot" aria-hidden="true" />
              <span>
                {interimTranscript
                  ? `Escuchando: “${interimTranscript}”`
                  : voiceFeedback || 'Escuchando comando de voz…'}
              </span>
            </>
          ) : voiceError ? (
            <span>{voiceError}</span>
          ) : (
            <span>{voiceFeedback}</span>
          )}
          {!isListening && (voiceFeedback || voiceError) ? (
            <button
              type="button"
              className="predictive-voice-dismiss"
              aria-label="Cerrar aviso de voz"
              onClick={() => {
                setVoiceFeedback('');
                setVoiceError('');
              }}
            >
              <X size={13} aria-hidden="true" />
            </button>
          ) : null}
        </div>
      ) : null}

      <AnimatePresence>
        {open ? (
          <motion.div
            id={listboxId}
            role="listbox"
            aria-label={`Sugerencias de salud y documentos de ${petName}`}
            aria-busy={waitingForLatestQuery}
            className="predictive-dropdown"
            initial={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={shouldReduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: shouldReduceMotion ? 0.08 : 0.16, ease: [0.16, 1, 0.3, 1] }}
          >
            {!waitingForLatestQuery && !hasQuery && items.length > 0 ? (
              <div className="predictive-starters-row" role="group" aria-label="Búsquedas rápidas">
                <span className="predictive-starters-label">Filtros rápidos:</span>
                {QUICK_STARTERS.map((starter) => (
                  <button
                    key={starter}
                    type="button"
                    className="predictive-starter-btn"
                    onClick={() => {
                      setQuery(starter);
                      inputRef.current?.focus();
                    }}
                  >
                    {starter}
                  </button>
                ))}
              </div>
            ) : null}

            <div className="predictive-dropdown-header">
              <span>
                {waitingForLatestQuery ? 'Actualizando resultados…' : hasQuery
                  ? searchResult.totalMatches > 0
                    ? `Resultados en tiempo real para ${petName}`
                    : `Sin resultados para “${query.trim()}” en ${petName}`
                  : items.length > 0
                  ? `Registros y documentos recientes de ${petName}`
                  : `${petName} aún no tiene registros ni documentos`}
              </span>
              {!waitingForLatestQuery && hasQuery && searchResult.totalMatches > 0 ? (
                <div className="predictive-header-actions">
                  <button
                    type="button"
                    className="predictive-link-btn"
                    onClick={() => {
                      setOpen(false);
                      onApplyFilterToHistory(query.trim());
                    }}
                  >
                    Ver en Expediente ({searchResult.totalMatches})
                    <ArrowRight size={14} aria-hidden="true" />
                  </button>
                </div>
              ) : null}
            </div>

            {waitingForLatestQuery ? <div className="predictive-pending-space" aria-hidden="true" /> : displayedItems.length > 0 ? (
              <ul className="predictive-results-list">
                {displayedItems.map((entry, idx) => {
                  const { item } = entry;
                  const isFocused = idx === activeIndex;
                  const metaLine = [
                    item.kindLabel,
                    item.categoryLabel,
                    item.date,
                    item.clinic,
                    typeof item.weightKg === 'number' ? `${item.weightKg} kg` : '',
                    item.statusLabel,
                  ]
                    .filter(Boolean)
                    .join(' · ');

                  return (
                    <li
                      key={item.key}
                      id={`${listboxId}-opt-${item.key}`}
                      role="option"
                      aria-selected={isFocused}
                      className={`predictive-result-item ${isFocused ? 'active' : ''}`}
                      onMouseEnter={() => setActiveIndex(idx)}
                      onClick={() => handleSelectOption(item)}
                    >
                      <div className="predictive-result-icon" aria-hidden="true">
                        {getItemIcon(item)}
                      </div>

                      <div className="predictive-result-body">
                        <strong className="predictive-result-title">
                          {renderHighlightedText(item.title, entry.titleHighlights)}
                        </strong>
                        <p className="predictive-result-meta tabular-nums">
                          {item.clinic && entry.clinicHighlights.length > 0 ? (
                            <>
                              {[item.kindLabel, item.categoryLabel, item.date]
                                .filter(Boolean)
                                .join(' · ')}
                              {' · '}
                              {renderHighlightedText(item.clinic, entry.clinicHighlights)}
                              {typeof item.weightKg === 'number' ? ` · ${item.weightKg} kg` : ''}
                              {item.statusLabel ? ` · ${item.statusLabel}` : ''}
                            </>
                          ) : (
                            metaLine
                          )}
                        </p>
                        {entry.snippetText ? (
                          <p className="predictive-result-snippet">
                            {renderHighlightedText(entry.snippetText, entry.snippetHighlights)}
                          </p>
                        ) : null}
                      </div>

                      <div
                        className="predictive-result-actions"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {item.hasFile && item.fileDataUrl ? (
                          <>
                            <button
                              type="button"
                              className="pp-btn alt predictive-row-btn"
                              onClick={() => {
                                setOpen(false);
                                onPreviewDocument(item);
                              }}
                            >
                              <Eye size={14} aria-hidden="true" />
                              Ver
                            </button>
                            <button
                              type="button"
                              className="pp-btn alt predictive-row-btn"
                              aria-label={`Descargar ${item.title}`}
                              onClick={() => {
                                setOpen(false);
                                onDownloadDocument(item);
                              }}
                            >
                              <Download size={14} aria-hidden="true" />
                            </button>
                          </>
                        ) : !canEditClinicalRecords ? (
                          <button
                            type="button"
                            className="pp-btn alt predictive-row-btn"
                            onClick={() => handleSelectOption(item)}
                          >
                            <Eye size={14} aria-hidden="true" />
                            Ver
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="pp-btn alt predictive-row-btn"
                            onClick={() => {
                              setOpen(false);
                              onEditItem(item);
                            }}
                          >
                            <Pencil size={14} aria-hidden="true" />
                            {item.kind === 'documento' && !item.sample ? 'Adjuntar' : 'Editar'}
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <div className="predictive-empty-state">
                <p className="muted">
                  {hasQuery
                    ? `No encontramos coincidencias para “${query.trim()}” en los registros o documentos de ${petName}.`
                    : canEditClinicalRecords
                    ? `Agrega un documento clínico para organizar el historial de ${petName}.`
                    : `Aún no hay registros clínicos cargados para ${petName}.`}
                </p>
                {hasQuery ? (
                  <div className="controls">
                    <button
                      type="button"
                      className="pp-btn alt"
                      onClick={() => {
                        setQuery('');
                        setActiveIndex(-1);
                        onClearVoiceFilter?.();
                        inputRef.current?.focus();
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                      Limpiar búsqueda
                    </button>
                  </div>
                ) : canEditClinicalRecords && (onQuickRegisterVisit || onQuickAddDocument) ? (
                  <div className="controls">
                    {onQuickRegisterVisit ? (
                      <button
                        type="button"
                        className="pp-btn"
                        onClick={() => {
                          setOpen(false);
                          onQuickRegisterVisit();
                        }}
                      >
                        <Plus size={15} aria-hidden="true" />
                        Registrar consulta
                      </button>
                    ) : null}
                    {onQuickAddDocument ? (
                      <button
                        type="button"
                        className="pp-btn alt"
                        onClick={() => {
                          setOpen(false);
                          onQuickAddDocument();
                        }}
                      >
                        <Plus size={15} aria-hidden="true" />
                        Añadir documento
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}

