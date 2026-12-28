import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BookOpen,
  Compass,
  FileText,
  KeyRound,
  ListChecks,
  MessageSquareWarning,
  PawPrint,
  Search,
  Shield,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Stethoscope,
  UserCog,
  X,
} from 'lucide-react';
import { useAccessibleModal } from '../../hooks/useAccessibleModal';
import {
  LEGAL_DOC_TYPE_LABELS,
  PILOT_FAQ_ITEMS,
  PILOT_HELP_TOPIC_CARDS,
  type PilotFaqItem,
} from '../../lib/pilotResources';
import type { LegalDocumentVersion } from '../../types/zoovioPet';

interface HelpCenterModalProps {
  open: boolean;
  publishedLegalDocs: LegalDocumentVersion[];
  canLaunchTour?: boolean;
  canLaunchSetup?: boolean;
  canReportFeedback?: boolean;
  onStartTour?: () => void;
  onOpenSetup?: () => void;
  onOpenFeedback?: () => void;
  onClose: () => void;
  initialCategory?: PilotFaqItem['category'];
  contextLabel?: string;
}

const TOPIC_ICON_MAP: Record<
  PilotFaqItem['category'],
  React.ComponentType<{ size?: number; 'aria-hidden'?: boolean }>
> = {
  cuenta: UserCog,
  seguridad: KeyRound,
  privacidad_piloto: ShieldCheck,
  zoovio_pet: PawPrint,
  zoovio_market: ShoppingBag,
  petbot_ia: Sparkles,
  zoovio_vet: Stethoscope,
  zoovio_admin: Shield,
};

export const HelpCenterModal: React.FC<HelpCenterModalProps> = ({
  open,
  publishedLegalDocs,
  canLaunchTour = false,
  canLaunchSetup = false,
  canReportFeedback = false,
  onStartTour,
  onOpenSetup,
  onOpenFeedback,
  onClose,
  initialCategory,
  contextLabel,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);
  useAccessibleModal(open, panelRef, onClose);

  const [activeTab, setActiveTab] = useState<'faq' | 'legal'>('faq');
  const [selectedCategory, setSelectedCategory] = useState<'all' | PilotFaqItem['category']>(
    initialCategory ?? 'all'
  );
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    if (open) {
      setSelectedCategory(initialCategory ?? 'all');
      setSearchQuery('');
      setActiveTab('faq');
    }
  }, [open, initialCategory]);

  const activeCard = useMemo(
    () => PILOT_HELP_TOPIC_CARDS.find((c) => c.id === selectedCategory) || null,
    [selectedCategory]
  );

  const filteredFaq = useMemo(() => {
    const q = searchQuery.trim().toLocaleLowerCase('es');
    return PILOT_FAQ_ITEMS.filter((item) => {
      if (selectedCategory !== 'all' && item.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        item.question.toLocaleLowerCase('es').includes(q) ||
        item.answer.toLocaleLowerCase('es').includes(q) ||
        item.categoryLabel.toLocaleLowerCase('es').includes(q) ||
        item.tags.some((t) => t.toLocaleLowerCase('es').includes(q))
      );
    });
  }, [selectedCategory, searchQuery]);

  if (!open) return null;

  return (
    <div className="pp-modal-overlay" role="presentation" onClick={onClose}>
      <div
        ref={panelRef}
        id="pilotHelpCenterModal"
        className="pp-modal-card pilot-modal-card pilot-modal-card--wide"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pilotHelpCenterTitle"
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pp-modal-head">
          <div className="pilot-modal-head-copy">
            <span className="active-pet-kicker">
              <BookOpen size={13} aria-hidden="true" />
              <span>{contextLabel ?? 'Centro de ayuda'} · Zoovio Pet</span>
            </span>
            <h2 id="pilotHelpCenterTitle">Guía de uso, seguridad, privacidad y soporte</h2>
          </div>
          <button
            type="button"
            className="header-icon-btn"
            aria-label="Cerrar centro de ayuda"
            onClick={onClose}
          >
            <X size={18} aria-hidden="true" />
          </button>
        </div>

        {(canLaunchTour || canLaunchSetup || canReportFeedback) ? (
          <div className="pilot-help-quick-bar">
            {canLaunchTour && onStartTour ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  onClose();
                  onStartTour();
                }}
              >
                <Compass size={15} aria-hidden="true" />
                <span>Iniciar recorrido guiado</span>
              </button>
            ) : null}
            {canLaunchSetup && onOpenSetup ? (
              <button
                type="button"
                className="pp-btn alt"
                onClick={() => {
                  onClose();
                  onOpenSetup();
                }}
              >
                <ListChecks size={15} aria-hidden="true" />
                <span>Asistente de configuración</span>
              </button>
            ) : null}
            {canReportFeedback && onOpenFeedback ? (
              <button
                type="button"
                className="pp-btn"
                onClick={() => {
                  onClose();
                  onOpenFeedback();
                }}
              >
                <MessageSquareWarning size={15} aria-hidden="true" />
                <span>Reportar problema o sugerencia</span>
              </button>
            ) : null}
          </div>
        ) : null}

        <div className="pilot-help-tabs" role="tablist" aria-label="Secciones del centro de ayuda">
          <button
            type="button"
            role="tab"
            id="helpTabFaqBtn"
            aria-selected={activeTab === 'faq'}
            className={`pp-btn ${activeTab === 'faq' ? '' : 'alt'}`}
            onClick={() => setActiveTab('faq')}
          >
            <BookOpen size={15} aria-hidden="true" />
            <span>Temas y preguntas frecuentes</span>
          </button>
          <button
            type="button"
            role="tab"
            id="helpTabLegalBtn"
            aria-selected={activeTab === 'legal'}
            className={`pp-btn ${activeTab === 'legal' ? '' : 'alt'}`}
            onClick={() => setActiveTab('legal')}
          >
            <FileText size={15} aria-hidden="true" />
            <span>Términos, privacidad y consentimientos</span>
          </button>
        </div>

        {activeTab === 'faq' ? (
          <div className="pilot-help-faq-panel">
            <div className="pilot-help-search-row">
              <label className="pp-label pilot-help-search-label" htmlFor="helpCenterSearchInput">
                Buscar en ayuda y guías
                <div className="pilot-search-input-wrap">
                  <Search size={15} aria-hidden="true" />
                  <input
                    id="helpCenterSearchInput"
                    type="search"
                    className="pp-input"
                    placeholder="Ej. contraseña, privacidad, QR, pedidos, clínicas…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                  />
                </div>
              </label>
            </div>

            {selectedCategory === 'all' && !searchQuery.trim() ? (
              <div className="zhelp-topics-grid" role="group" aria-label="Temas del centro de ayuda">
                {PILOT_HELP_TOPIC_CARDS.map((card) => {
                  const Icon = TOPIC_ICON_MAP[card.id];
                  return (
                    <button
                      key={card.id}
                      type="button"
                      className={`zhelp-topic-card zhelp-tone-${card.tone}`}
                      onClick={() => setSelectedCategory(card.id)}
                    >
                      <span className="zhelp-topic-icon" aria-hidden="true">
                        <Icon size={22} aria-hidden={true} />
                      </span>
                      <span className="zhelp-topic-title">{card.title}</span>
                      <span className="zhelp-topic-desc">{card.description}</span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <>
                <div className="zhelp-filter-bar">
                  <button
                    type="button"
                    className="pp-btn alt"
                    onClick={() => {
                      setSelectedCategory('all');
                      setSearchQuery('');
                    }}
                  >
                    <ArrowLeft size={14} aria-hidden="true" />
                    <span>Ver todos los temas</span>
                  </button>
                  {activeCard ? (
                    <span className="muted zhelp-active-topic-label">{activeCard.title}</span>
                  ) : null}
                </div>

                <div
                  className={`zhelp-answer-list ${
                    filteredFaq.length > 1 ? 'zhelp-answer-list--grid' : ''
                  }`}
                >
                  {filteredFaq.length === 0 ? (
                    <p className="muted">
                      No encontramos respuestas para “{searchQuery.trim()}”. Prueba con otra palabra o
                      regresa a todos los temas.
                    </p>
                  ) : (
                    filteredFaq.map((item) => {
                      const cardMeta = PILOT_HELP_TOPIC_CARDS.find((c) => c.id === item.category);
                      const Icon = TOPIC_ICON_MAP[item.category];
                      const tone = cardMeta?.tone ?? 'slate';
                      return (
                        <article
                          key={item.id}
                          className={`zhelp-answer-card zhelp-tone-${tone}`}
                        >
                          <div className="zhelp-answer-head">
                            <span className="zhelp-topic-icon" aria-hidden="true">
                              <Icon size={22} aria-hidden={true} />
                            </span>
                            <div className="zhelp-answer-meta">
                              <span className="zhelp-answer-kicker">{item.categoryLabel}</span>
                              <h3 className="zhelp-topic-title">{item.question}</h3>
                            </div>
                          </div>
                          <p className="zhelp-answer-body">{item.answer}</p>
                        </article>
                      );
                    })
                  )}
                </div>
              </>
            )}
          </div>
        ) : (
          <div className="pilot-help-legal-panel">
            {publishedLegalDocs.length === 0 ? (
              <div className="pilot-empty-box">
                <strong>Aún no hay textos legales publicados en este entorno.</strong>
                <p className="muted">
                  Cuando el equipo administrador apruebe y publique los documentos vigentes en Zoovio
                  Admin, aparecerán aquí con su número de versión y fecha.
                </p>
              </div>
            ) : (
              <div className="pilot-legal-cards">
                {publishedLegalDocs.map((docItem) => (
                  <article key={docItem.id} className="pilot-legal-card">
                    <div className="pilot-legal-card-head">
                      <div>
                        <span className="pilot-faq-cat-tag">
                          {LEGAL_DOC_TYPE_LABELS[docItem.docType]} · v{docItem.version}
                        </span>
                        <h3>{docItem.title}</h3>
                      </div>
                      <span className="muted tabular-nums">
                        Publicado: {(docItem.publishedAtIso || docItem.updatedAtIso).slice(0, 10)}
                      </span>
                    </div>
                    <p className="muted">{docItem.summary}</p>
                    <div className="pilot-legal-body">{docItem.bodyMarkdown}</div>
                    {docItem.reviewerName ? (
                      <p className="muted pilot-legal-review-meta">
                        Revisión previa registrada por {docItem.reviewerName}
                      </p>
                    ) : null}
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="pilot-modal-actions">
          <span className="muted">Zoovio Pet · Centro de ayuda</span>
          <button type="button" className="pp-btn" onClick={onClose}>
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
