import { useChatPanelMotion, useChatPanelPlacement } from '../hooks/useChatPanelMotion';
import './floating-chat-motion.css';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  CalendarPlus,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  Globe,
  Loader2,
  Minus,
  Maximize2,
  Minimize2,
  PanelRight,
  Paperclip,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  buildPersonalizedPetBotGreeting,
  getPetBotQuickPrompts,
  isSafeHttpUrl,
  PETBOT_LANGUAGE_OPTIONS,
  type PetBotChatMessage,
  type PetBotContextPayload,
  type PetBotLanguage,
  type PetBotNavigationTarget,
  type PetBotOcrExtraction,
  type PetBotOcrSaveDraft,
  type PetBotOwnerPetOption,
  type PetBotReminderDraft,
  type PetBotRoleMode,
  type PetBotTriageLevel,
} from '../lib/petbot';
import type { PetBotShoppingContextPayload } from '../lib/zoovioMarketAi';
import type { TreatmentReminderCategory } from '../types/zoovioPet';

interface PetBotWidgetProps {
  portalMode: PetBotRoleMode;
  petPassContext: PetBotContextPayload;
  ownerPets: PetBotOwnerPetOption[];
  activePetId: string;
  getAuthToken: () => Promise<string | null>;
  onSaveOcrRecord: (draft: PetBotOcrSaveDraft) => Promise<void>;
  onOpenOcrReview?: (draft: PetBotOcrSaveDraft) => void;
  onSaveReminder: (draft: PetBotReminderDraft) => Promise<void>;
  onNavigateOwnerTab: (tab: PetBotNavigationTarget) => void;
  canSaveClinicalOcr?: boolean;
  openTriggerNonce?: number;
  minimizeTriggerNonce?: number;
  onViewOpenChange?: (open: boolean) => void;
  onVetToolsHostChange?: (element: HTMLDivElement | null) => void;
  localToolsOnly?: boolean;
  userDisplayName?: string;
  shoppingMode?: boolean;
  shoppingContext?: PetBotShoppingContextPayload | null;
}

type WidgetViewState = 'closed' | 'minimized' | 'open';
type ActiveSubPanel = 'none' | 'ocr' | 'reminder';

const UI_TEXT: Record<
  PetBotLanguage,
  {
    openLabel: string;
    minimizeLabel: string;
    restoreLabel: string;
    closeLabel: string;
    newChatLabel: string;
    ownerRoleBadge: string;
    vetRoleBadge: string;
    placeholderOwner: string;
    placeholderVet: string;
    sendingLabel: string;
    sendLabel: string;
    ocrBtnLabel: string;
    reminderBtnLabel: string;
    searchToggleLabel: string;
    urgencyBanner: string;
    vetDraftBanner: string;
    clinicalNote: string;
  }
> = {
  es: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Minimizar PetBot',
    restoreLabel: 'Restaurar PetBot',
    closeLabel: 'Cerrar PetBot',
    newChatLabel: 'Nueva charla',
    ownerRoleBadge: 'Modo Propietario',
    vetRoleBadge: 'Copiloto Veterinario',
    placeholderOwner: 'Pregunta sobre salud, vacunas, historial o viajes…',
    placeholderVet: 'Resume fichas, redacta nota SOAP o revisa campos faltantes…',
    sendingLabel: 'PetBot está analizando tu consulta…',
    sendLabel: 'Enviar mensaje',
    ocrBtnLabel: 'Digitalizar doc (OCR)',
    reminderBtnLabel: 'Crear recordatorio',
    searchToggleLabel: 'Búsqueda web verificada',
    urgencyBanner: 'Alerta clínica prioritaria: acude de inmediato a urgencias veterinarias.',
    vetDraftBanner: 'Borrador clínico sugerido: requiere revisión y aprobación del médico veterinario.',
    clinicalNote: 'Orientación informativa basada en evidencia. No reemplaza valoración veterinaria presencial.',
  },
  en: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Minimize PetBot',
    restoreLabel: 'Restore PetBot',
    closeLabel: 'Close PetBot',
    newChatLabel: 'New chat',
    ownerRoleBadge: 'Owner Mode',
    vetRoleBadge: 'Vet Copilot',
    placeholderOwner: 'Ask about pet health, vaccines, records, or travel…',
    placeholderVet: 'Summarize packets, structure SOAP notes, or flag missing data…',
    sendingLabel: 'PetBot is analyzing your request…',
    sendLabel: 'Send message',
    ocrBtnLabel: 'Scan document (OCR)',
    reminderBtnLabel: 'Create reminder',
    searchToggleLabel: 'Verified web search',
    urgencyBanner: 'Priority clinical alert: seek immediate emergency veterinary care.',
    vetDraftBanner: 'Suggested clinical draft: requires review and approval by a veterinarian.',
    clinicalNote: 'Evidence-based informational guidance. Does not replace an in-person veterinary exam.',
  },
  pt: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Minimizar PetBot',
    restoreLabel: 'Restaurar PetBot',
    closeLabel: 'Fechar PetBot',
    newChatLabel: 'Nova conversa',
    ownerRoleBadge: 'Modo Tutor',
    vetRoleBadge: 'Copiloto Veterinário',
    placeholderOwner: 'Pergunte sobre saúde, vacinas, histórico ou viagens…',
    placeholderVet: 'Resuma fichas, organize nota SOAP ou verifique campos ausentes…',
    sendingLabel: 'PetBot está analisando sua consulta…',
    sendLabel: 'Enviar mensagem',
    ocrBtnLabel: 'Digitalizar doc (OCR)',
    reminderBtnLabel: 'Criar lembrete',
    searchToggleLabel: 'Busca web verificada',
    urgencyBanner: 'Alerta clínico prioritário: procure atendimento veterinário de emergência imediatamente.',
    vetDraftBanner: 'Rascunho clínico sugerido: requer validação do médico veterinário.',
    clinicalNote: 'Orientação informativa baseada em evidências. Não substitui consulta presencial.',
  },
  fr: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Réduire PetBot',
    restoreLabel: 'Restaurer PetBot',
    closeLabel: 'Fermer PetBot',
    newChatLabel: 'Nouvelle discussion',
    ownerRoleBadge: 'Mode Propriétaire',
    vetRoleBadge: 'Copilote Vétérinaire',
    placeholderOwner: 'Posez une question santé, vaccins, dossier ou voyage…',
    placeholderVet: 'Résumez des fiches, structurez une note SOAP ou vérifiez les champs…',
    sendingLabel: 'PetBot analyse votre demande…',
    sendLabel: 'Envoyer le message',
    ocrBtnLabel: 'Numériser doc (OCR)',
    reminderBtnLabel: 'Créer un rappel',
    searchToggleLabel: 'Recherche web vérifiée',
    urgencyBanner: 'Alerte clinique prioritaire : consultez immédiatement un service d’urgence vétérinaire.',
    vetDraftBanner: 'Brouillon clinique suggéré : validation requise par le vétérinaire.',
    clinicalNote: 'Information fondée sur des données probantes. Ne remplace pas un examen vétérinaire.',
  },
};

export const PetBotRobotDogIcon: React.FC<{ size?: number }> = ({ size = 32 }) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-hidden="true"
  >
    {/* Antenna / telemetry ear node */}
    <rect x="30" y="5" width="4" height="7" rx="2" fill="#00B8A1" />
    <circle cx="32" cy="5" r="3" fill="#00B8A1" />
    {/* Robotic dog ears */}
    <path
      d="M15 21C10 21 7 25.5 7 32.5C7 37.5 9.8 40.5 13.5 40.5H16V21H15Z"
      fill="#00B8A1"
    />
    <path
      d="M49 21C54 21 57 25.5 57 32.5C57 37.5 54.2 40.5 50.5 40.5H48V21H49Z"
      fill="#00B8A1"
    />
    {/* Robot dog head chassis */}
    <rect x="14" y="13" width="36" height="34" rx="13" fill="#FFFFFF" stroke="#23074C" strokeWidth="3" />
    {/* Digital visor band */}
    <rect x="19" y="21" width="26" height="11" rx="5.5" fill="#23074C" />
    {/* Glowing friendly cyan eyes */}
    <circle cx="26.5" cy="26.5" r="2.7" fill="#00B8A1" />
    <circle cx="37.5" cy="26.5" r="2.7" fill="#00B8A1" />
    {/* Snout / friendly smile */}
    <rect x="25" y="34.5" width="14" height="8.5" rx="4.25" fill="#E9F7F5" />
    <path d="M30 37.5H34L32 39.8L30 37.5Z" fill="#23074C" />
    <path
      d="M28.5 40.8C29.6 42 34.4 42 35.5 40.8"
      stroke="#23074C"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
    {/* Zoovio Pet Collar + Medical Cross */}
    <rect x="20" y="47" width="24" height="6" rx="3" fill="#23074C" />
    <circle cx="32" cy="54" r="7" fill="#00B8A1" stroke="#23074C" strokeWidth="2.2" />
    <path d="M32 50.8V57.2M28.8 54H35.2" stroke="#FFFFFF" strokeWidth="2.2" strokeLinecap="round" />
  </svg>
);

function renderSafeFormattedLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={`sp_${idx}`} className="petbot-line-spacer" />;
    }
    const isBullet = /^[-*•]\s+/.test(trimmed);
    const content = isBullet ? trimmed.replace(/^[-*•]\s+/, '') : trimmed;

    // Parse simple **bold** segments safely without HTML injection
    const parts = content.split(/(\*\*[^*]+\*\*)/g);
    const renderedParts = parts.map((segment, segIdx) => {
      if (segment.startsWith('**') && segment.endsWith('**') && segment.length > 4) {
        return <strong key={`b_${idx}_${segIdx}`}>{segment.slice(2, -2)}</strong>;
      }
      return <React.Fragment key={`t_${idx}_${segIdx}`}>{segment}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={`li_${idx}`} className="petbot-msg-bullet">
          <span className="petbot-bullet-dot" aria-hidden="true">
            •
          </span>
          <span>{renderedParts}</span>
        </div>
      );
    }

    return (
      <p key={`p_${idx}`} className="petbot-msg-para">
        {renderedParts}
      </p>
    );
  });
}

export const PetBotWidget: React.FC<PetBotWidgetProps> = ({
  portalMode,
  petPassContext,
  ownerPets,
  activePetId,
  getAuthToken,
  onSaveOcrRecord,
  onOpenOcrReview,
  onSaveReminder,
  onNavigateOwnerTab,
  canSaveClinicalOcr = true,
  openTriggerNonce = 0,
  minimizeTriggerNonce = 0,
  onViewOpenChange,
  onVetToolsHostChange,
  localToolsOnly = false,
  userDisplayName,
  shoppingMode = false,
  shoppingContext = null,
}) => {
  const isShoppingAi = portalMode === 'owner' && shoppingMode;
  const activeAssistantMode = isShoppingAi ? 'shopping' : 'general';
  const [marketSuggestions, setMarketSuggestions] = useState<Array<{ productId: string; name: string; priceCop: number; providerName: string }>>([]);
  const [viewState, setViewState] = useState<WidgetViewState>('closed');
  const [vetTab, setVetTab] = useState<'tools' | 'general'>('tools');
  const vetToolsEnabled = portalMode === 'vet' && Boolean(onVetToolsHostChange);
  const showVetTools = vetToolsEnabled && (localToolsOnly || vetTab === 'tools');
  // Clinical Q&A has no provider route that preserves the local-only boundary.
  const generalUnavailable = Boolean(portalMode === 'vet' || localToolsOnly);
  const ocrEnabled = portalMode === 'owner' && canSaveClinicalOcr;
  const motion = useChatPanelMotion(viewState === 'open');
  const [hasOpened, setHasOpened] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useChatPanelPlacement(motion.present, panelRef, slotRef);
  useLayoutEffect(() => { if (viewState === 'open') setHasOpened(true); }, [viewState]);
  useEffect(() => { onViewOpenChange?.(viewState === 'open'); }, [viewState, onViewOpenChange]);
  useEffect(() => () => onViewOpenChange?.(false), [onViewOpenChange]);
  const [presentation,setPresentation] = useState<'floating'|'side'|'expanded'>('floating');
  useEffect(()=>{
    const docked = viewState==='open' && presentation==='side';
    document.body.classList.toggle('zds-petbot-docked',docked);
    return ()=>document.body.classList.remove('zds-petbot-docked');
  },[viewState,presentation]);

  const lastHandledOpenNonceRef = useRef(openTriggerNonce);
  const lastHandledMinimizeNonceRef = useRef(minimizeTriggerNonce);

  useEffect(() => {
    if (openTriggerNonce === 0) {
      lastHandledOpenNonceRef.current = 0;
      return;
    }
    if (openTriggerNonce > lastHandledOpenNonceRef.current) {
      lastHandledOpenNonceRef.current = openTriggerNonce;
      setViewState('open');
    }
  }, [openTriggerNonce]);
  useEffect(() => {
    if (minimizeTriggerNonce === 0) {
      lastHandledMinimizeNonceRef.current = 0;
      return;
    }
    if (minimizeTriggerNonce > lastHandledMinimizeNonceRef.current) {
      lastHandledMinimizeNonceRef.current = minimizeTriggerNonce;
      setViewState((previous) => previous === 'open' ? 'minimized' : previous);
    }
  }, [minimizeTriggerNonce]);
  const [language, setLanguage] = useState<PetBotLanguage>('es');
  const [messages, setMessages] = useState<PetBotChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [quotaPaused, setQuotaPaused] = useState(false);
  const [serviceUnavailable, setServiceUnavailable] = useState(false);
  const requestInFlight = useRef(false);
  const authStorageKey = `zoovio:petbot-history-auth:v1:${activePetId || petPassContext.activePet?.id || 'default'}`;
  const [historyAuthorized, setHistoryAuthorized] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(authStorageKey) === 'true';
    } catch {
      return false;
    }
  });
  useEffect(() => {
    try {
      setHistoryAuthorized(window.localStorage.getItem(authStorageKey) === 'true');
    } catch {
      setHistoryAuthorized(false);
    }
  }, [authStorageKey]);
  const toggleHistoryAuthorized = () => {
    setHistoryAuthorized((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(authStorageKey, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };
  useEffect(() => { if (!quotaPaused) return; const timer=window.setTimeout(()=>setQuotaPaused(false),60000); return ()=>window.clearTimeout(timer); },[quotaPaused]);
  const [useSearchGrounding, setUseSearchGrounding] = useState(false);
  const [subPanel, setSubPanel] = useState<ActiveSubPanel>('none');

  // OCR state
  const [ocrLoading, setOcrLoading] = useState(false);
  const [ocrSaving, setOcrSaving] = useState(false);
  const [ocrError, setOcrError] = useState('');
  const [ocrDraft, setOcrDraft] = useState<PetBotOcrSaveDraft | null>(null);

  // Reminder state
  const [remPetId, setRemPetId] = useState(activePetId);
  const [remCategory, setRemCategory] = useState<TreatmentReminderCategory>('vacuna');
  const [remTitle, setRemTitle] = useState('');
  const [remDate, setRemDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remClinic, setRemClinic] = useState('');
  const [remNotes, setRemNotes] = useState('');
  const [remExportIcs, setRemExportIcs] = useState(true);
  const [remSaving, setRemSaving] = useState(false);
  const [remError, setRemError] = useState('');

  const launcherBtnRef = useRef<HTMLButtonElement | null>(null);
  const restoreBtnRef = useRef<HTMLButtonElement | null>(null);
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const returnFocus = useRef<'minimized' | 'closed' | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const threadRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const titleId = useId();
  const subtitleId = useId();
  const panelId = useId();

  const labels = UI_TEXT[language];
  const welcomeText = buildPersonalizedPetBotGreeting({
    roleMode: portalMode,
    language,
    context: isShoppingAi ? { ...petPassContext, assistantMode: 'shopping', shoppingContext } : petPassContext,
    userDisplayName,
    historyAuthorized,
    assistantMode: activeAssistantMode,
  });
  const quickPrompts = getPetBotQuickPrompts(
    portalMode,
    language,
    petPassContext.activePet?.name,
    activeAssistantMode
  );

  useEffect(() => {
    if (activePetId) {
      setRemPetId(activePetId);
    }
  }, [activePetId]);

  useEffect(() => {
    if (viewState === 'open' && threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, sending, viewState, subPanel, ocrDraft]);

  useLayoutEffect(() => {
    if (viewState === 'open') {
      returnFocus.current = null;
      // Don't activate an OS keyboard until the user chooses to compose.
      headingRef.current?.focus({ preventScroll: true });
    } else if (returnFocus.current === viewState) {
      returnFocus.current = null;
      (viewState === 'minimized' ? restoreBtnRef.current : launcherBtnRef.current)?.focus({ preventScroll: true });
    }
  }, [viewState]);

  const handleCloseWidget = () => {
    returnFocus.current = 'closed';
    setViewState('closed');
  };

  const handleMinimizeWidget = () => {
    returnFocus.current = 'minimized';
    setViewState('minimized');
  };

  const handleKeyDownDialog = (e: React.KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Escape' && !e.defaultPrevented && !e.nativeEvent.isComposing) {
      e.preventDefault();
      e.stopPropagation();
      if (subPanel !== 'none') {
        setSubPanel('none');
      } else {
        handleMinimizeWidget();
      }
    }
  };

  const sendMessageToPetBot = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending || requestInFlight.current || quotaPaused || showVetTools || generalUnavailable) return;
    requestInFlight.current = true;

    const userMsg: PetBotChatMessage = {
      id: `pb_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAtIso: new Date().toISOString(),
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInput('');
    setErrorMsg('');
    setServiceUnavailable(false);
    setSending(true);

    try {
      const token = await getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const outboundContext: PetBotContextPayload =
        portalMode === 'vet'
          ? { portalMode: 'vet', vetClinic: null, historyAuthorized: true }
          : historyAuthorized
          ? {
              ...petPassContext,
              assistantMode: activeAssistantMode,
              shoppingContext: isShoppingAi ? shoppingContext : null,
              historyAuthorized: true,
            }
          : {
              portalMode: 'owner',
              assistantMode: activeAssistantMode,
              shoppingContext: isShoppingAi ? shoppingContext : null,
              historyAuthorized: false,
              activePet: null,
              otherPets: [],
              upcomingAppointments: [],
              activeMedications: [],
            };

      const response = await fetch('/api/petbot/chat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          portalMode,
          assistantMode: activeAssistantMode,
          language,
          useSearchGrounding,
          petPassContext: outboundContext,
          messages: nextMessages.map((m) => ({ role: m.role, text: m.text })),
        }),
      });

      const data = (await response.json().catch(() => ({}))) as {
        reply?: string;
        isUrgency?: boolean;
        isVetDraft?: boolean;
        triageLevel?: PetBotTriageLevel;
        usedAuthorizedHistory?: boolean;
        usedSearchGrounding?: boolean;
        sources?: Array<{ title: string; uri: string }>;
        error?: string;
        code?: string;
        fallbackReply?: string;
      };

      if (response.status === 429) {
        setQuotaPaused(true);
        setErrorMsg(language === 'es' ? 'PetBot está temporalmente sin cuota de IA. Tu pregunta se conserva. Puedes revisar el expediente, la identificación o las citas sin usar IA.' : [data.error, data.fallbackReply].filter(Boolean).join(' '));
        return;
      }

      if (response.status === 503 || data.code === 'PETBOT_PROVIDER_UNAVAILABLE') {
        // Restore the composer on a service outage; don't silently retry or
        // append a failed prompt to the next requests' conversation history.
        setMessages(prev => prev.filter(message => message.id !== userMsg.id));
        setInput(previous => previous || rawText);
        setServiceUnavailable(true);
        setErrorMsg('No se pudo conectar con la IA. Tu pregunta sigue en el editor. Puedes abrir el expediente o las citas sin usar IA.');
        return;
      }

      if (!response.ok || !data.reply) {
        throw new Error(data.error || 'PetBot no pudo generar una respuesta en este momento.');
      }

      if (portalMode === 'owner' && token && /(alimento|comida|higiene|shampoo|juguete|accesorio|market|comprar)/i.test(trimmed)) {
        try {
          const suggestionRes = await fetch('/api/market/ai/petbot-suggestions', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              query: trimmed,
              pets: petPassContext.activePet
                ? [{ petName: petPassContext.activePet.name, species: petPassContext.activePet.species }]
                : [],
            }),
          });
          const suggestionData = (await suggestionRes.json().catch(() => ({}))) as {
            products?: Array<{ productId: string; name: string; priceCop: number; providerName: string }>;
          };
          setMarketSuggestions(Array.isArray(suggestionData.products) ? suggestionData.products.slice(0, 3) : []);
        } catch {
          setMarketSuggestions([]);
        }
      }

      const safeSources = Array.isArray(data.sources)
        ? data.sources.filter((s) => s && typeof s.uri === 'string' && isSafeHttpUrl(s.uri))
        : [];

      const modelMsg: PetBotChatMessage = {
        id: `pb_m_${Date.now()}`,
        role: 'model',
        text: data.reply,
        isUrgency: Boolean(data.isUrgency || data.triageLevel === 'atencion_inmediata'),
        isVetDraft: Boolean(data.isVetDraft),
        triageLevel:
          data.triageLevel || (data.isUrgency ? 'atencion_inmediata' : 'orientacion_general'),
        usedSearchGrounding: Boolean(data.usedSearchGrounding),
        usedAuthorizedHistory: Boolean(data.usedAuthorizedHistory),
        sources: safeSources,
        createdAtIso: new Date().toISOString(),
      };
      setMessages((prev) => [...prev, modelMsg]);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'No fue posible conectar con PetBot.'
      );
    } finally {
      requestInFlight.current = false;
      setSending(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void sendMessageToPetBot(input);
  };

  const handleComposerKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode !== 229) {
      e.preventDefault();
      void sendMessageToPetBot(input);
    }
  };

  const handleOcrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !ocrEnabled || viewState !== 'open') return;

    setSubPanel('ocr');
    setOcrError('');
    setOcrDraft(null);
    setOcrLoading(true);

    try {
      const { processUploadedFile } = await import('../lib/files');
      const processed = await processUploadedFile(file);
      const token = await getAuthToken();
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }

      const resp = await fetch('/api/petbot/analyze-document', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          fileDataUrl: processed.fileDataUrl,
          mimeType: processed.mimeType,
          fileName: processed.fileName,
          language,
          petName: petPassContext.activePet?.name || '',
          petSpecies: petPassContext.activePet?.species || '',
        }),
      });

      const payload = (await resp.json().catch(() => ({}))) as {
        extraction?: PetBotOcrExtraction;
        error?: string;
      };

      if (!resp.ok || !payload.extraction) {
        throw new Error(payload.error || 'No se pudo analizar el documento.');
      }

      const targetPetId =
        activePetId || ownerPets[0]?.id || petPassContext.activePet?.id || '';

      const nextDraft: PetBotOcrSaveDraft = {
        ...payload.extraction,
        petId: targetPetId,
        fileName: processed.fileName,
        mimeType: processed.mimeType,
        fileDataUrl: processed.fileDataUrl,
      };
      if (onOpenOcrReview) {
        setSubPanel('none');
        setOcrDraft(null);
        onOpenOcrReview(nextDraft);
      } else {
        setOcrDraft(nextDraft);
      }
    } catch (err) {
      setOcrError(
        err instanceof Error
          ? err.message
          : 'No pudimos leer el documento. Intenta con una foto más clara o PDF liviano.'
      );
    } finally {
      setOcrLoading(false);
    }
  };

  const handleConfirmOcrSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ocrDraft || ocrSaving) return;
    if (!ocrDraft.title.trim()) {
      setOcrError('Escribe un título para guardar el registro.');
      return;
    }

    setOcrSaving(true);
    setOcrError('');
    try {
      await onSaveOcrRecord(ocrDraft);
      const savedPetName =
        ownerPets.find((p) => p.id === ocrDraft.petId)?.name ||
        petPassContext.activePet?.name ||
        'tu mascota';
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_ocr_${Date.now()}`,
          role: 'model',
          text: `Documento verificado y guardado en Zoovio Pet para ${savedPetName}: **${ocrDraft.title}** (${ocrDraft.docCategory}${ocrDraft.date ? ` · ${ocrDraft.date}` : ''}).`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setOcrDraft(null);
      setSubPanel('none');
    } catch (err) {
      setOcrError(
        err instanceof Error ? err.message : 'No se pudo guardar el registro verificado.'
      );
    } finally {
      setOcrSaving(false);
    }
  };

  const handleConfirmReminderSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (remSaving) return;
    const targetPet = remPetId || activePetId || ownerPets[0]?.id || '';
    if (!targetPet || !remTitle.trim() || !remDate) {
      setRemError('Selecciona la mascota, un título y una fecha válida.');
      return;
    }

    setRemSaving(true);
    setRemError('');
    try {
      const effectiveExportIcs = canSaveClinicalOcr ? remExportIcs : true;
      await onSaveReminder({
        petId: targetPet,
        category: remCategory,
        title: remTitle.trim(),
        date: remDate,
        clinic: remClinic.trim(),
        notes: remNotes.trim(),
        exportIcs: effectiveExportIcs,
      });
      const petLabel =
        ownerPets.find((p) => p.id === targetPet)?.name ||
        petPassContext.activePet?.name ||
        'tu mascota';
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_rem_${Date.now()}`,
          role: 'model',
          text: canSaveClinicalOcr
            ? `Recordatorio guardado en Zoovio Pet para ${petLabel}: **${remTitle.trim()}** el ${remDate}${effectiveExportIcs ? ' (y archivo .ics descargado)' : ''}. Puedes consultarlo en Tratamientos e Historial.`
            : `Recordatorio de calendario (.ics) generado para ${petLabel}: **${remTitle.trim()}** el ${remDate}. Los registros clínicos oficiales en el expediente solo los registra una clínica veterinaria verificada; puedes agendar la cita desde Reservas y Citas.`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setRemTitle('');
      setRemClinic('');
      setRemNotes('');
      setSubPanel('none');
    } catch (err) {
      setRemError(
        err instanceof Error ? err.message : 'No se pudo crear el recordatorio.'
      );
    } finally {
      setRemSaving(false);
    }
  };

  const scopeSummaryText =
    isShoppingAi
      ? `Zoovio Market · ${shoppingContext?.totalStores || 0} tiendas · ${shoppingContext?.availableItemsCount || 0} disponibles`
      : portalMode === 'vet'
      ? `Clínica: ${petPassContext.vetClinic?.name || 'Portal Veterinario'}`
      : `Mascota activa: ${petPassContext.activePet?.name || 'Zoovio Pet'}${
          petPassContext.activePet?.species ? ` · ${petPassContext.activePet.species}` : ''
        }`;
  const botDisplayName = isShoppingAi ? 'Zoovio Shopping AI' : 'PetBot IA';
  const launcherLabel = isShoppingAi ? 'Abrir Zoovio Shopping AI' : labels.openLabel;

  return (
    <div className="petbot-root" data-petbot-transition="true">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        className="petbot-sr-only"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(e) => void handleOcrFileChange(e)}
      />

      <div ref={slotRef} className="petbot-launcher-slot">
        <button
          ref={launcherBtnRef}
          type="button"
          className="petbot-launcher-btn"
          aria-label={launcherLabel}
          aria-hidden={viewState !== 'closed' || undefined}
          aria-expanded={viewState === 'open'}
          aria-controls={hasOpened ? panelId : undefined}
          inert={viewState !== 'closed'}
          title={launcherLabel}
          onClick={() => setViewState('open')}
        >
          <PetBotRobotDogIcon size={26} />
          <span aria-hidden="true">{isShoppingAi ? 'Shopping AI' : 'PetBot'}</span>
        </button>
        {viewState === 'minimized' && (
          <div className="petbot-minimized-bar" role="region" aria-label="PetBot minimizado">
            <button
              ref={restoreBtnRef}
              type="button"
              className="petbot-minimized-restore"
              aria-label={labels.restoreLabel}
              title={labels.restoreLabel}
              aria-controls={panelId}
              onClick={() => setViewState('open')}
            >
              <PetBotRobotDogIcon size={26} />
            </button>
            <button type="button" className="petbot-icon-btn" aria-label={labels.closeLabel}
              title={labels.closeLabel} onClick={handleCloseWidget}>
              <X size={16} aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {(motion.present || hasOpened) ? (
        <section
          ref={panelRef} id={panelId} hidden={!motion.present}
          className={`petbot-window zds-petbot-${presentation}`}
          data-chat-panel-phase={motion.phase}
          inert={viewState !== 'open'}
          aria-hidden={viewState !== 'open' || undefined}
          onTransitionEnd={motion.onPanelTransitionEnd}
          role="dialog"
          aria-modal="false"
          aria-labelledby={titleId}
          aria-describedby={subtitleId}
          onKeyDown={handleKeyDownDialog}
        >
          {/* Header */}
          <header className="petbot-header">
            <div className="petbot-header-identity">
              <div className="petbot-header-avatar">
                <PetBotRobotDogIcon size={28} />
              </div>
              <div>
                <div className="petbot-header-title-row">
                  <h2 ref={headingRef} tabIndex={-1} id={titleId} className="petbot-title">
                    {botDisplayName}
                  </h2>
                  <span className="petbot-role-tag">
                    {isShoppingAi
                      ? 'Especialista de compras'
                      : portalMode === 'vet'
                      ? labels.vetRoleBadge
                      : labels.ownerRoleBadge}
                  </span>
                </div>
                <p id={subtitleId} className="petbot-subtitle">
                  {scopeSummaryText}
                </p>
              </div>
            </div>

            <div className="petbot-header-controls">
              <button type="button" className="petbot-icon-btn" aria-label={presentation==='side'?'Ventana flotante':'Acoplar panel lateral'} title={presentation==='side'?'Ventana flotante':'Acoplar panel lateral'} onClick={()=>setPresentation(p=>p==='side'?'floating':'side')}><PanelRight size={16}/></button>
              <button type="button" className="petbot-icon-btn" aria-label={presentation==='expanded'?'Reducir ventana':'Ampliar ventana'} title={presentation==='expanded'?'Reducir ventana':'Ampliar ventana'} onClick={()=>setPresentation(p=>p==='expanded'?'floating':'expanded')}>{presentation==='expanded'?<Minimize2 size={16}/>:<Maximize2 size={16}/>}</button>
              <select
                className="petbot-lang-select"
                aria-label="Idioma de PetBot"
                value={language}
                onChange={(e) => setLanguage(e.target.value as PetBotLanguage)}
              >
                {PETBOT_LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
              {messages.length > 0 ? (
                <button
                  type="button"
                  className="petbot-icon-btn"
                  aria-label={labels.newChatLabel}
                  title={labels.newChatLabel}
                  disabled={sending}
                  onClick={() => {
                    setMessages([]);
                    setErrorMsg('');
                  }}
                >
                  <RotateCcw size={15} aria-hidden="true" />
                </button>
              ) : null}
              <button
                type="button"
                className="petbot-icon-btn"
                aria-label={labels.minimizeLabel}
                title={labels.minimizeLabel}
                onClick={handleMinimizeWidget}
              >
                <Minus size={16} aria-hidden="true" />
              </button>
              <button
                type="button"
                className="petbot-icon-btn"
                aria-label={labels.closeLabel}
                title={labels.closeLabel}
                onClick={handleCloseWidget}
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
          </header>

          {vetToolsEnabled && !localToolsOnly ? (
            <div className="petbot-toolbar" role="group" aria-label="Modo de PetBot para clínicas">
              <button type="button" className={`petbot-tool-btn${showVetTools ? ' active' : ''}`}
                aria-pressed={showVetTools} onClick={() => setVetTab('tools')}>Trabajo clínico</button>
              <button type="button" className={`petbot-tool-btn${!showVetTools ? ' active' : ''}`}
                aria-pressed={!showVetTools} onClick={() => setVetTab('general')}>Preguntas generales</button>
            </div>
          ) : null}
          {showVetTools ? <div ref={onVetToolsHostChange} className="petbot-vet-tools-host" /> : generalUnavailable ? (
            <div className="petbot-thread">
              <div className="petbot-msg petbot-msg-model" role="status">
                <strong>Preguntas generales no disponibles</strong>
                <p>Esta función de IA no está habilitada en el portal de clínicas. Las herramientas locales siguen disponibles en Trabajo clínico.</p>
              </div>
              {vetToolsEnabled && <button type="button" className="petbot-tool-btn" onClick={() => setVetTab('tools')}>Volver a Trabajo clínico</button>}
            </div>
          ) : <>
          {/* Action Toolbar */}
          {portalMode === 'owner' ? <div className="petbot-toolbar" role="toolbar" aria-label="Herramientas de PetBot">
            {ocrEnabled ? (
              <button
                type="button"
                className={`petbot-tool-btn ${subPanel === 'ocr' ? 'active' : ''}`}
                onClick={() => {
                  if (subPanel === 'ocr' && !ocrDraft) {
                    setSubPanel('none');
                  } else {
                    setSubPanel('ocr');
                  }
                }}
              >
                <FileSearch size={14} aria-hidden="true" />
                <span>{labels.ocrBtnLabel}</span>
              </button>
            ) : null}

            {portalMode === 'owner' ? (
              <>
                <button
                  type="button"
                  className={`petbot-tool-btn ${subPanel === 'reminder' ? 'active' : ''}`}
                  onClick={() =>
                    setSubPanel((prev) => (prev === 'reminder' ? 'none' : 'reminder'))
                  }
                >
                  <BellPlus size={14} aria-hidden="true" />
                  <span>{labels.reminderBtnLabel}</span>
                </button>
                <button
                  type="button"
                  className="petbot-tool-btn"
                  onClick={() => onNavigateOwnerTab('pasaporte')}
                  title="Ir a Identificación QR"
                >
                  <Compass size={14} aria-hidden="true" />
                  <span>Identificación QR</span>
                </button>
                <button
                  type="button"
                  className="petbot-tool-btn"
                  onClick={() => onNavigateOwnerTab('reservas')}
                  title="Ir a Reservas y Citas"
                >
                  <CalendarPlus size={14} aria-hidden="true" />
                  <span>Citas</span>
                </button>
              </>
            ) : null}
          </div> : null}

          {portalMode === 'owner' && petPassContext.activePet?.name ? (
            <div className="px-3.5 py-2 border-b border-[var(--border-row)] bg-[#f6f4fe]/80 dark:bg-violet-950/30 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <strong className="block text-[var(--text-primary)] truncate">
                  {historyAuthorized
                    ? `Historial autorizado: ${petPassContext.activePet.name}`
                    : `Sin acceso al historial de ${petPassContext.activePet.name}`}
                </strong>
                <span className="text-[11px] text-[var(--text-muted)] block truncate">
                  {historyAuthorized
                    ? 'Consulta vacunas, tratamientos y controles.'
                    : 'Autoriza para respuestas personalizadas.'}
                </span>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={historyAuthorized}
                onClick={toggleHistoryAuthorized}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-colors cursor-pointer shrink-0 whitespace-nowrap border ${
                  historyAuthorized
                    ? 'bg-[#520077] text-white border-[#520077]'
                    : 'bg-white dark:bg-slate-900 text-[#3a2366] dark:text-violet-200 border-[#d6cef2] dark:border-violet-700'
                }`}
              >
                {historyAuthorized ? 'Autorizado' : 'Autorizar'}
              </button>
            </div>
          ) : null}

          {/* Sub-panel: OCR Document Digitization + Pre-save Verification */}
          {subPanel === 'ocr' && ocrEnabled ? (
            <section className="petbot-subpanel" aria-label="Digitalización de documento veterinario">
              <div className="petbot-subpanel-head">
                <strong>Digitalizar documento clínico (OCR)</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar panel de digitalización"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p className="petbot-subpanel-hint">
                Sube una foto (JPG, PNG, WEBP) o PDF (hasta 2 MB) de carné, examen, fórmula o
                consulta. Revisarás los datos antes de guardar.
              </p>

              <div className="petbot-subpanel-upload-row">
                <button
                  type="button"
                  className="pp-btn alt petbot-compact-btn"
                  disabled={ocrLoading || ocrSaving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip size={14} aria-hidden="true" />
                  <span>{ocrDraft ? 'Cambiar archivo' : 'Seleccionar imagen o PDF'}</span>
                </button>
                {ocrLoading ? (
                  <span className="petbot-inline-status">
                    <Loader2 size={14} className="petbot-spin" aria-hidden="true" />
                    Analizando documento…
                  </span>
                ) : null}
              </div>

              {ocrError ? (
                <p role="alert" className="petbot-error-text">
                  {ocrError}
                </p>
              ) : null}

              {ocrDraft ? (
                <form className="petbot-ocr-form" onSubmit={handleConfirmOcrSave}>
                  {ocrDraft.warnings.length > 0 ? (
                    <div className="petbot-ocr-warnings" role="status">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>Verifica: {ocrDraft.warnings.join(' · ')}</span>
                    </div>
                  ) : null}

                  <div className="petbot-ocr-grid">
                    {ownerPets.length > 0 ? (
                      <label className="petbot-field">
                        <span>Mascota</span>
                        <select
                          className="pp-select"
                          value={ocrDraft.petId}
                          onChange={(e) =>
                            setOcrDraft((prev) => (prev ? { ...prev, petId: e.target.value } : prev))
                          }
                        >
                          {ownerPets.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.species})
                            </option>
                          ))}
                        </select>
                      </label>
                    ) : null}

                    <label className="petbot-field">
                      <span>Guardar como</span>
                      <select
                        className="pp-select"
                        value={ocrDraft.suggestedSaveType}
                        onChange={(e) =>
                          setOcrDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  suggestedSaveType: e.target.value as 'documento' | 'consulta',
                                }
                              : prev
                          )
                        }
                      >
                        <option value="documento">Documento en Historial</option>
                        <option value="consulta">Consulta veterinaria</option>
                      </select>
                    </label>

                    <label className="petbot-field">
                      <span>Categoría</span>
                      <select
                        className="pp-select"
                        value={ocrDraft.docCategory}
                        onChange={(e) =>
                          setOcrDraft((prev) =>
                            prev
                              ? {
                                  ...prev,
                                  docCategory: e.target.value as PetBotOcrExtraction['docCategory'],
                                }
                              : prev
                          )
                        }
                      >
                        <option value="Vacuna">Vacuna</option>
                        <option value="Examen">Examen</option>
                        <option value="Fórmula">Fórmula</option>
                        <option value="Historia clínica">Historia clínica</option>
                        <option value="Consulta">Consulta</option>
                      </select>
                    </label>

                    <label className="petbot-field petbot-field-wide">
                      <span>Título</span>
                      <input
                        className="pp-input"
                        type="text"
                        required
                        maxLength={120}
                        value={ocrDraft.title}
                        onChange={(e) =>
                          setOcrDraft((prev) => (prev ? { ...prev, title: e.target.value } : prev))
                        }
                      />
                    </label>

                    <label className="petbot-field">
                      <span>Fecha</span>
                      <input
                        className="pp-input"
                        type="date"
                        value={ocrDraft.date}
                        onChange={(e) =>
                          setOcrDraft((prev) => (prev ? { ...prev, date: e.target.value } : prev))
                        }
                      />
                    </label>

                    <label className="petbot-field">
                      <span>Próximo refuerzo / control</span>
                      <input
                        className="pp-input"
                        type="date"
                        value={ocrDraft.nextDueDate}
                        onChange={(e) =>
                          setOcrDraft((prev) =>
                            prev ? { ...prev, nextDueDate: e.target.value } : prev
                          )
                        }
                      />
                    </label>

                    <label className="petbot-field">
                      <span>Veterinaria</span>
                      <input
                        className="pp-input"
                        type="text"
                        maxLength={100}
                        value={ocrDraft.clinic}
                        onChange={(e) =>
                          setOcrDraft((prev) => (prev ? { ...prev, clinic: e.target.value } : prev))
                        }
                      />
                    </label>

                    <label className="petbot-field">
                      <span>Peso detectado (kg)</span>
                      <input
                        className="pp-input"
                        type="number"
                        step="0.01"
                        min="0.01"
                        max="250"
                        value={ocrDraft.weightKg}
                        onChange={(e) =>
                          setOcrDraft((prev) =>
                            prev ? { ...prev, weightKg: e.target.value } : prev
                          )
                        }
                      />
                    </label>

                    <label className="petbot-field petbot-field-wide">
                      <span>Resumen extraído (editable)</span>
                      <textarea
                        className="pp-textarea"
                        rows={2}
                        maxLength={650}
                        value={ocrDraft.summary}
                        onChange={(e) =>
                          setOcrDraft((prev) =>
                            prev ? { ...prev, summary: e.target.value } : prev
                          )
                        }
                      />
                    </label>
                  </div>

                  <div className="petbot-ocr-actions">
                    <button
                      type="submit"
                      className="pp-btn petbot-compact-btn"
                      disabled={ocrSaving}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>{ocrSaving ? 'Guardando…' : 'Confirmar y guardar'}</span>
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt petbot-compact-btn"
                      onClick={() => setOcrDraft(null)}
                    >
                      Descartar
                    </button>
                  </div>
                </form>
              ) : null}
            </section>
          ) : null}

          {/* Sub-panel: Reminder Creator integrated with Zoovio Pet */}
          {subPanel === 'reminder' && portalMode === 'owner' ? (
            <section className="petbot-subpanel" aria-label="Crear recordatorio en Zoovio Pet">
              <div className="petbot-subpanel-head">
                <strong>Nuevo recordatorio en Zoovio Pet</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar creador de recordatorios"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <form className="petbot-ocr-form" onSubmit={handleConfirmReminderSave}>
                <div className="petbot-ocr-grid">
                  {ownerPets.length > 0 ? (
                    <label className="petbot-field">
                      <span>Mascota</span>
                      <select
                        className="pp-select"
                        value={remPetId}
                        onChange={(e) => setRemPetId(e.target.value)}
                      >
                        {ownerPets.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.species})
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}

                  <label className="petbot-field">
                    <span>Tipo</span>
                    <select
                      className="pp-select"
                      value={remCategory}
                      onChange={(e) =>
                        setRemCategory(e.target.value as TreatmentReminderCategory)
                      }
                    >
                      <option value="vacuna">Vacuna</option>
                      <option value="desparasitacion">Desparasitación</option>
                      <option value="control">Control médico</option>
                      <option value="medicamento">Medicamento / Dosis</option>
                      <option value="cita">Cita preventiva</option>
                    </select>
                  </label>

                  <label className="petbot-field petbot-field-wide">
                    <span>Título del recordatorio</span>
                    <input
                      className="pp-input"
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Ej. Refuerzo vacuna antirrábica"
                      value={remTitle}
                      onChange={(e) => setRemTitle(e.target.value)}
                    />
                  </label>

                  <label className="petbot-field">
                    <span>Fecha programada</span>
                    <input
                      className="pp-input"
                      type="date"
                      required
                      value={remDate}
                      onChange={(e) => setRemDate(e.target.value)}
                    />
                  </label>

                  <label className="petbot-field">
                    <span>Clínica (opcional)</span>
                    <input
                      className="pp-input"
                      type="text"
                      maxLength={100}
                      value={remClinic}
                      onChange={(e) => setRemClinic(e.target.value)}
                    />
                  </label>

                  <label className="petbot-field petbot-field-wide">
                    <span>Notas (opcional)</span>
                    <input
                      className="pp-input"
                      type="text"
                      maxLength={250}
                      placeholder="Ej. Llevar carné y verificar peso"
                      value={remNotes}
                      onChange={(e) => setRemNotes(e.target.value)}
                    />
                  </label>
                </div>

                {canSaveClinicalOcr ? (
                  <label className="petbot-checkbox-line">
                    <input
                      type="checkbox"
                      checked={remExportIcs}
                      onChange={(e) => setRemExportIcs(e.target.checked)}
                    />
                    <span>Descargar también evento de calendario (.ics)</span>
                  </label>
                ) : (
                  <p className="petbot-subpanel-hint">
                    Para propietarios verificados, este recordatorio descarga un evento de calendario (.ics) sin alterar los registros clínicos verificados por veterinaria.
                  </p>
                )}

                {remError ? (
                  <p role="alert" className="petbot-error-text">
                    {remError}
                  </p>
                ) : null}

                <div className="petbot-ocr-actions">
                  <button
                    type="submit"
                    className="pp-btn petbot-compact-btn"
                    disabled={remSaving}
                  >
                    <BellPlus size={14} aria-hidden="true" />
                    <span>
                      {remSaving
                        ? 'Procesando…'
                        : canSaveClinicalOcr
                        ? 'Guardar recordatorio'
                        : 'Descargar recordatorio (.ics)'}
                    </span>
                  </button>
                  <button
                    type="button"
                    className="pp-btn alt petbot-compact-btn"
                    onClick={() => setSubPanel('none')}
                  >
                    Cancelar
                  </button>
                </div>
              </form>
            </section>
          ) : null}

          {/* Messages Stream */}
          <div
            ref={threadRef}
            className="petbot-thread"
            aria-live="polite"
            aria-busy={sending}
          >
            {/* Welcome Message */}
            <article className="petbot-msg petbot-msg-model">
              <div className="petbot-msg-meta">
                <span className="petbot-msg-author">PetBot IA</span>
              </div>
              <div className="petbot-msg-body">
                <p className="petbot-msg-para">{welcomeText}</p>
              </div>
            </article>

            {/* Quick Suggestion Prompts */}
            {portalMode === 'owner' && messages.length === 0 ? (
              <div className="petbot-suggestions" aria-label="Sugerencias rápidas">
                {quickPrompts.map((qp) => (
                  <button
                    key={qp.id}
                    type="button"
                    className="petbot-suggestion-btn"
                    disabled={sending || quotaPaused}
                    onClick={() => void sendMessageToPetBot(qp.prompt)}
                  >
                    <Sparkles size={13} aria-hidden="true" />
                    <span>{qp.label}</span>
                  </button>
                ))}
              </div>
            ) : null}

            {/* Conversation Messages */}
            {messages.map((msg) => (
              <article
                key={msg.id}
                className={`petbot-msg ${
                  msg.role === 'user' ? 'petbot-msg-user' : 'petbot-msg-model'
                } ${msg.isUrgency ? 'petbot-msg-urgent' : ''}`}
              >
                <div className="petbot-msg-meta">
                  <span className="petbot-msg-author">
                    {msg.role === 'user'
                      ? portalMode === 'vet'
                        ? 'Veterinaria'
                        : 'Tú'
                      : 'PetBot IA'}
                  </span>
                  {msg.role === 'model' && msg.usedAuthorizedHistory ? (
                    <span className="petbot-grounded-badge">
                      <CheckCircle2 size={11} aria-hidden="true" />
                      Con historial autorizado
                    </span>
                  ) : null}
                  {msg.usedSearchGrounding ? (
                    <span className="petbot-grounded-badge">
                      <Globe size={11} aria-hidden="true" />
                      Verificado web
                    </span>
                  ) : null}
                </div>

                {msg.role === 'model' && (msg.triageLevel === 'atencion_inmediata' || msg.isUrgency) ? (
                  <div className="petbot-alert-banner" role="alert">
                    <ShieldAlert size={16} aria-hidden="true" />
                    <span><strong>Atención veterinaria inmediata:</strong> {labels.urgencyBanner}</span>
                  </div>
                ) : msg.role === 'model' && msg.triageLevel === 'senal_alarma' ? (
                  <div
                    role="status"
                    className="mb-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/50 px-3 py-2 flex items-center gap-2 text-xs text-amber-900 dark:text-amber-200"
                  >
                    <AlertTriangle size={15} aria-hidden="true" />
                    <span><strong>Señal de alarma:</strong> Vigila evolución y agenda revisión veterinaria prioritaria.</span>
                  </div>
                ) : msg.role === 'model' && msg.triageLevel === 'orientacion_general' ? (
                  <div className="mb-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-[#006e65] dark:text-teal-300">
                    <CheckCircle2 size={12} aria-hidden="true" />
                    <span>Orientación general</span>
                  </div>
                ) : null}

                {msg.isVetDraft ? (
                  <div className="petbot-vet-draft-banner">
                    <AlertTriangle size={14} aria-hidden="true" />
                    <span>{labels.vetDraftBanner}</span>
                  </div>
                ) : null}

                <div className="petbot-msg-body">{renderSafeFormattedLines(msg.text)}</div>

                {msg.role === 'model' && portalMode === 'owner' && (msg.triageLevel === 'senal_alarma' || msg.triageLevel === 'atencion_inmediata' || /control|vacuna|refuerzo|cita|recordatorio/i.test(msg.text)) ? (
                  <div className="flex flex-wrap gap-1.5 mt-2 pt-2 border-t border-[var(--border-row)]">
                    <button
                      type="button"
                      className="petbot-tool-btn"
                      onClick={() => setSubPanel('reminder')}
                    >
                      <BellPlus size={12} aria-hidden="true" />
                      <span>Crear recordatorio</span>
                    </button>
                    <button
                      type="button"
                      className="petbot-tool-btn"
                      onClick={() => onNavigateOwnerTab('reservas')}
                    >
                      <CalendarPlus size={12} aria-hidden="true" />
                      <span>Agendar cita</span>
                    </button>
                  </div>
                ) : null}

                {msg.sources && msg.sources.length > 0 ? (
                  <div className="petbot-sources">
                    <span className="petbot-sources-title">Fuentes consultadas:</span>
                    <ul className="petbot-sources-list">
                      {msg.sources.map((src) => (
                        <li key={src.uri}>
                          <a
                            href={src.uri}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="petbot-source-link"
                          >
                            <span>{src.title}</span>
                            <ExternalLink size={11} aria-hidden="true" />
                          </a>
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </article>
            ))}

            {marketSuggestions.length > 0 ? (
              <article className="petbot-msg petbot-msg-model">
                <p>Sugerencias de Zoovio Market (opcionales, no son un diagnóstico):</p>
                <ul>
                  {marketSuggestions.map((item) => (
                    <li key={item.productId}>
                      {item.name} · {item.providerName} · ${item.priceCop.toLocaleString('es-CO')}
                      <button
                        type="button"
                        className="petbot-tool-btn"
                        onClick={() => {
                          void getAuthToken().then(async (token) => {
                            if (!token) return;
                            await fetch('/api/market/cart/items', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
                              body: JSON.stringify({ productId: item.productId, quantity: 1 }),
                            });
                          });
                        }}
                      >
                        Agregar al carrito
                      </button>
                    </li>
                  ))}
                </ul>
              </article>
            ) : null}

            {sending ? (
              <article className="petbot-msg petbot-msg-model petbot-msg-loading">
                <div className="petbot-loading-row">
                  <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                  <span>
                    {isShoppingAi
                      ? 'Zoovio Shopping AI está revisando el catálogo y disponibilidad…'
                      : labels.sendingLabel}
                  </span>
                </div>
              </article>
            ) : null}
          </div>

          {errorMsg ? (
            <div role="alert" className="petbot-error-bar">
              <AlertTriangle size={17} aria-hidden="true" /><div><strong>{quotaPaused || serviceUnavailable ? 'IA temporalmente no disponible' : 'No pudimos completar la consulta'}</strong><p>{errorMsg}</p>
              {quotaPaused && <p>Espera un minuto antes de intentar nuevamente. No se harán reintentos automáticos.</p>}
              <div className="petbot-recovery-actions">
                {!serviceUnavailable && messages.at(-1)?.role === 'user' && <button type="button" className="petbot-tool-btn" disabled={sending} onClick={()=>{setInput(messages.at(-1)?.text||'');setMessages(prev=>prev.slice(0,-1));setErrorMsg('');inputRef.current?.focus();}}>Recuperar pregunta</button>}
                {portalMode === 'owner' && <><button type="button" className="petbot-tool-btn" onClick={()=>{onNavigateOwnerTab('timeline');setViewState('minimized');}}>Ver expediente</button><button type="button" className="petbot-tool-btn" onClick={()=>{onNavigateOwnerTab('reservas');setViewState('minimized');}}>Ver citas</button></>}
              </div></div>
            </div>
          ) : null}

          {/* Composer */}
          <form className="petbot-composer" onSubmit={handleFormSubmit}>
            <div className="petbot-composer-options">
              <label className="petbot-search-toggle">
                <input
                  type="checkbox"
                  checked={useSearchGrounding}
                  onChange={(e) => setUseSearchGrounding(e.target.checked)}
                />
                <Globe size={13} aria-hidden="true" />
                <span>{labels.searchToggleLabel}</span>
              </label>
              <span className="petbot-clinical-micro">{labels.clinicalNote}</span>
            </div>

            <div className="petbot-input-row">
              {ocrEnabled ? <button
                type="button"
                className="petbot-attach-btn"
                aria-label="Subir documento para análisis OCR"
                title="Subir documento o foto clínica (OCR)"
                disabled={sending || ocrLoading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={17} aria-hidden="true" />
              </button> : null}

              <textarea
                ref={inputRef}
                className="petbot-textarea"
                rows={1}
                maxLength={2500}
                aria-label="Escribe tu mensaje para PetBot"
                placeholder={
                  isShoppingAi
                    ? 'Pregunta por productos, disponibilidad, tiendas o reposición…'
                    : portalMode === 'vet'
                    ? labels.placeholderVet
                    : labels.placeholderOwner
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={sending}
              />

              <button
                type="submit"
                className="petbot-send-btn"
                aria-label={labels.sendLabel}
                title={labels.sendLabel}
                disabled={sending || quotaPaused || !input.trim()}
              >
                <Send size={17} aria-hidden="true" />
              </button>
            </div>
          </form>
          </>}
        </section>
      ) : null}
    </div>
  );
};
