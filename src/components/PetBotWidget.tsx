import { useChatPanelMotion, useChatPanelPlacement } from '../hooks/useChatPanelMotion';
import './floating-chat-motion.css';
import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BellPlus,
  CalendarPlus,
  Check,
  CheckCircle2,
  Compass,
  ExternalLink,
  FileSearch,
  FileText,
  Globe,
  Loader2,
  Minus,
  Maximize2,
  Minimize2,
  PanelRight,
  Paperclip,
  Plus,
  QrCode,
  RotateCcw,
  Send,
  ShieldAlert,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  Store,
  Trash2,
  Truck,
  X,
  BarChart3,
  Download,
  ListTodo,
  Mic,
  MicOff,
  Package,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  buildPersonalizedPetBotGreeting,
  formatPetListLabel,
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
  type PetBotPetContext,
  type PetBotReminderDraft,
  type PetBotRoleMode,
  type PetBotStoreNavigationTarget,
  type PetBotStoreProductDraft,
  type PetBotTriageLevel,
} from '../lib/petbot';
import {
  advancePetBotTask,
  detectPetBotTaskIntent,
  formatTaskSummaryLines,
  PETBOT_PHASE_LABELS,
  startPetBotTask,
  type PetBotActiveTask,
  type PetBotAgentContext,
  type PetBotAuditItem,
  type PetBotTaskKind,
} from '../lib/petbotAgent';
import {
  getAcceptedMimeString,
  parseStoreCatalogText,
  validatePetBotAttachment,
  type PetBotCatalogImportItem,
} from '../lib/petbotAttachments';
import type { PetBotShoppingContextPayload } from '../lib/zoovioMarketAi';
import { detectShoppingTopic } from '../market/intelligence.ts';
import type { TreatmentReminderCategory } from '../types/zoovioPet';
import { usePetBotVoice } from '../hooks/usePetBotVoice';
import {
  appendPetBotAuditEntry,
  buildOperationIdempotencyKey,
  buildProactiveInsights,
  getToolAutonomyLevel,
  PETBOT_AUTONOMY_LABELS,
  PetBotIdempotencyGuard,
} from '../lib/petbotCore';
import {
  createPetBotTrackedTask,
  getPetBotTasksStorageKey,
  isActiveTrackedTaskStatus,
  loadPetBotTrackedTasks,
  parseCreateTaskIntent,
  PETBOT_TRACKED_TASK_STATUS_LABELS,
  savePetBotTrackedTasks,
  updatePetBotTrackedTaskStatus,
  type PetBotTrackedTask,
} from '../lib/petbotTasks';
import {
  buildRealPetBotReport,
  detectReportIntent,
  triggerReportDownload,
  type PetBotGeneratedReport,
} from '../lib/petbotReports';
import { retrievePetBotKnowledge } from '../lib/petbotKnowledge';

interface PetBotWidgetProps {
  portalMode: PetBotRoleMode;
  petPassContext: PetBotContextPayload;
  petContextsById?: Record<string, PetBotPetContext>;
  ownerPets: PetBotOwnerPetOption[];
  activePetId: string;
  getAuthToken: () => Promise<string | null>;
  onSaveOcrRecord: (draft: PetBotOcrSaveDraft) => Promise<void>;
  onOpenOcrReview?: (draft: PetBotOcrSaveDraft) => void;
  onSaveReminder: (draft: PetBotReminderDraft) => Promise<void>;
  onNavigateOwnerTab: (tab: PetBotNavigationTarget) => void;
  onUpdatePetProfile?: (patch: {
    petId: string;
    size?: 'pequeno' | 'mediano' | 'grande' | 'gigante';
    color?: string;
    habitualClinicName?: string;
  }) => Promise<void>;
  onRequestAppointment?: (draft: {
    petId: string;
    clinicName: string;
    reason: string;
    date: string;
    time?: string;
  }) => Promise<void>;
  knownClinics?: string[];
  onNavigateStoreSection?: (section: PetBotStoreNavigationTarget) => void;
  onCreateStoreProductDraft?: (draft: PetBotStoreProductDraft) => Promise<void>;
  onUpdateStoreProduct?: (
    productId: string,
    patch: { priceCop?: number; stock?: number; description?: string }
  ) => Promise<void>;
  onSetStoreProductStatus?: (
    productId: string,
    action: 'borrador' | 'publicar' | 'pausar'
  ) => Promise<void>;
  onCreateStoreService?: (draft: {
    name: string;
    priceCop: number;
    durationLabel: string;
    description: string;
    publicationIntent: 'borrador' | 'publicar';
  }) => Promise<void>;
  onUpdateStoreProfile?: (patch: {
    commercialName?: string;
    city?: string;
    phone?: string;
    description?: string;
  }) => Promise<void>;
  storeCategories?: Array<{ id: string; name: string }>;
  demoStoreLocalReply?: (query: string) => string | null;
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
type ActiveSubPanel = 'none' | 'ocr' | 'reminder' | 'cart' | 'store_draft' | 'catalog_import' | 'tasks';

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
    storeRoleBadge: string;
    placeholderOwner: string;
    placeholderVet: string;
    placeholderStore: string;
    sendingLabel: string;
    sendLabel: string;
    ocrBtnLabel: string;
    reminderBtnLabel: string;
    searchToggleLabel: string;
    urgencyBanner: string;
    vetDraftBanner: string;
    clinicalNote: string;
    storeNote: string;
  }
> = {
  es: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Minimizar PetBot',
    restoreLabel: 'Restaurar PetBot',
    closeLabel: 'Cerrar PetBot',
    newChatLabel: 'Nueva charla',
    ownerRoleBadge: 'Propietario',
    vetRoleBadge: 'Clínica Veterinaria',
    storeRoleBadge: 'Gestión de Tienda',
    placeholderOwner: 'Preguntar a PetBot IA',
    placeholderVet: 'Resume fichas, redacta nota SOAP o gestiona agenda y reportes…',
    placeholderStore: 'Pedidos pendientes, stock bajo, borradores, clientes o ventas…',
    sendingLabel: 'PetBot IA está analizando tu consulta…',
    sendLabel: 'Enviar mensaje',
    ocrBtnLabel: 'Digitalizar doc (OCR)',
    reminderBtnLabel: 'Crear recordatorio',
    searchToggleLabel: 'Búsqueda web verificada',
    urgencyBanner: 'Alerta clínica prioritaria: acude de inmediato a urgencias veterinarias.',
    vetDraftBanner: 'Borrador clínico sugerido: requiere revisión y aprobación del médico veterinario.',
    clinicalNote: 'Asistente único Zoovio. La orientación no reemplaza valoración veterinaria presencial.',
    storeNote: 'Datos aislados de tu tienda en Zoovio Market.',
  },
  en: {
    openLabel: 'Open PetBot',
    minimizeLabel: 'Minimize PetBot',
    restoreLabel: 'Restore PetBot',
    closeLabel: 'Close PetBot',
    newChatLabel: 'New chat',
    ownerRoleBadge: 'Owner',
    vetRoleBadge: 'Veterinary Clinic',
    storeRoleBadge: 'Store Management',
    placeholderOwner: 'Health, vaccines, appointments, Zoovio Market, orders, or tasks…',
    placeholderVet: 'Summarize packets, draft SOAP notes, or review agenda and reports…',
    placeholderStore: 'Pending orders, low stock, product drafts, buyers, or sales…',
    sendingLabel: 'PetBot AI is analyzing your request…',
    sendLabel: 'Send message',
    ocrBtnLabel: 'Scan document (OCR)',
    reminderBtnLabel: 'Create reminder',
    searchToggleLabel: 'Verified web search',
    urgencyBanner: 'Priority clinical alert: seek immediate emergency veterinary care.',
    vetDraftBanner: 'Suggested clinical draft: requires review and approval by a veterinarian.',
    clinicalNote: 'Unified Zoovio assistant. Guidance does not replace an in-person veterinary exam.',
    storeNote: 'Isolated data for your Zoovio Market store.',
  },
  pt: {
    openLabel: 'Abrir PetBot',
    minimizeLabel: 'Minimizar PetBot',
    restoreLabel: 'Restaurar PetBot',
    closeLabel: 'Fechar PetBot',
    newChatLabel: 'Nova conversa',
    ownerRoleBadge: 'Tutor',
    vetRoleBadge: 'Clínica Veterinária',
    storeRoleBadge: 'Gestão de Loja',
    placeholderOwner: 'Saúde, vacinas, consultas, Zoovio Market, pedidos ou pendências…',
    placeholderVet: 'Resuma fichas, organize nota SOAP ou revise agenda e relatórios…',
    placeholderStore: 'Pedidos pendentes, estoque baixo, rascunhos, clientes ou vendas…',
    sendingLabel: 'PetBot IA está analisando sua consulta…',
    sendLabel: 'Enviar mensagem',
    ocrBtnLabel: 'Digitalizar doc (OCR)',
    reminderBtnLabel: 'Criar lembrete',
    searchToggleLabel: 'Busca web verificada',
    urgencyBanner: 'Alerta clínico prioritário: procure atendimento veterinário de emergência imediatamente.',
    vetDraftBanner: 'Rascunho clínico sugerido: requer validação do médico veterinário.',
    clinicalNote: 'Assistente único Zoovio. Não substitui consulta veterinária presencial.',
    storeNote: 'Dados isolados da sua loja no Zoovio Market.',
  },
  fr: {
    openLabel: 'Ouvrir PetBot',
    minimizeLabel: 'Réduire PetBot',
    restoreLabel: 'Restaurer PetBot',
    closeLabel: 'Fermer PetBot',
    newChatLabel: 'Nouvelle discussion',
    ownerRoleBadge: 'Propriétaire',
    vetRoleBadge: 'Clinique Vétérinaire',
    storeRoleBadge: 'Gestion Boutique',
    placeholderOwner: 'Santé, vaccins, rendez-vous, Zoovio Market, commandes ou tâches…',
    placeholderVet: 'Résumez des fiches, structurez une note SOAP ou suivez l’agenda…',
    placeholderStore: 'Commandes en attente, stock bas, brouillons, clients ou ventes…',
    sendingLabel: 'PetBot IA analyse votre demande…',
    sendLabel: 'Envoyer le message',
    ocrBtnLabel: 'Numériser doc (OCR)',
    reminderBtnLabel: 'Créer un rappel',
    searchToggleLabel: 'Recherche web vérifiée',
    urgencyBanner: 'Alerte clinique prioritaire : consultez immédiatement un service d’urgence vétérinaire.',
    vetDraftBanner: 'Brouillon clinique suggéré : validation requise par le vétérinaire.',
    clinicalNote: 'Assistant unique Zoovio. Ne remplace pas un examen vétérinaire.',
    storeNote: 'Données isolées de votre boutique Zoovio Market.',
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

function getPetBotHeadingKind(trimmed: string): 'record' | 'recommendation' | 'conclusion' | 'draft' | null {
  const plain = trimmed.replace(/\*\*/g, '').replace(/^#+\s*/, '').trim();
  if (/^\[?borrador sugerido\s*·\s*requiere criterio veterinario\]?$/i.test(plain)) return 'draft';
  if (/^informaci[oó]n registrada\s*:?$/i.test(plain)) return 'record';
  if (/^recomendaciones\s*:?$/i.test(plain)) return 'recommendation';
  if (/^(conclusiones(\s*\/\s*pr[oó]ximos pasos)?|pr[oó]ximos pasos)\s*:?$/i.test(plain)) return 'conclusion';
  return null;
}

function renderSafeFormattedLines(text: string): React.ReactNode {
  const lines = text.split('\n');
  return lines.map((line, idx) => {
    const trimmed = line.trim();
    if (!trimmed) {
      return <div key={`sp_${idx}`} className="petbot-line-spacer" />;
    }

    const headingKind = getPetBotHeadingKind(trimmed);
    if (headingKind === 'draft') {
      return (
        <div key={`dr_${idx}`} className="petbot-draft-banner" role="note">
          {trimmed.replace(/\*\*/g, '').trim()}
        </div>
      );
    }
    if (headingKind) {
      const label = trimmed.replace(/\*\*/g, '').replace(/^#+\s*/, '').replace(/:$/, '').trim();
      return (
        <div key={`hd_${idx}`} className={`petbot-section-heading is-${headingKind}`}>
          {label}
        </div>
      );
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
  petContextsById,
  ownerPets,
  activePetId,
  getAuthToken,
  onSaveOcrRecord,
  onOpenOcrReview,
  onSaveReminder,
  onNavigateOwnerTab,
  onUpdatePetProfile,
  onRequestAppointment,
  knownClinics,
  onNavigateStoreSection,
  onCreateStoreProductDraft,
  onUpdateStoreProduct,
  onSetStoreProductStatus,
  onCreateStoreService,
  onUpdateStoreProfile,
  storeCategories = [
    { id: 'alimentacion', name: 'Alimentación' },
    { id: 'higiene', name: 'Higiene y cuidado' },
    { id: 'accesorios', name: 'Accesorios' },
    { id: 'juguetes', name: 'Juguetes' },
    { id: 'bienestar', name: 'Bienestar' },
  ],
  demoStoreLocalReply,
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
  const isShoppingContext = portalMode === 'owner' && shoppingMode;
  const activeAssistantMode = isShoppingContext ? 'shopping' : 'general';
  const [marketSuggestions, setMarketSuggestions] = useState<
    Array<{ productId: string; name: string; priceCop: number; providerName: string; stock?: number; reason?: string }>
  >([]);
  const [cartFeedback, setCartFeedback] = useState<Record<string, 'adding' | 'added' | 'error'>>({});
  const [cartError, setCartError] = useState('');
  const [cartItems, setCartItems] = useState<
    Array<{ productId: string; name: string; priceCop: number; quantity: number; providerName?: string }>
  >([]);
  const [cartTotalCop, setCartTotalCop] = useState<number>(0);
  const [cartLoading, setCartLoading] = useState(false);
  const [cartUpdatingId, setCartUpdatingId] = useState<string>('');
  const [storeDraftForm, setStoreDraftForm] = useState({
    name: '',
    description: '',
    categoryId: 'alimentacion',
    brand: '',
    priceCop: '25000',
    stock: '10',
    species: ['perro'] as Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'>,
    publicationIntent: 'borrador' as 'borrador' | 'publicar',
  });
  const [storeDraftSaving, setStoreDraftSaving] = useState(false);
  const [storeDraftError, setStoreDraftError] = useState('');
  const [activeTask, setActiveTask] = useState<PetBotActiveTask | null>(null);
  const [taskBusy, setTaskBusy] = useState(false);
  const [lastAuditItems, setLastAuditItems] = useState<PetBotAuditItem[]>([]);
  const [catalogImportItems, setCatalogImportItems] = useState<PetBotCatalogImportItem[]>([]);
  const [catalogImportWarnings, setCatalogImportWarnings] = useState<string[]>([]);
  const [catalogImportFileName, setCatalogImportFileName] = useState('');
  const [catalogImportLoading, setCatalogImportLoading] = useState(false);
  const [catalogImportSaving, setCatalogImportSaving] = useState(false);
  const [catalogImportError, setCatalogImportError] = useState('');
  const idempotencyGuardRef = useRef(new PetBotIdempotencyGuard(120_000));
  const [dismissedInsightIds, setDismissedInsightIds] = useState<string[]>([]);
  const [latestReport, setLatestReport] = useState<PetBotGeneratedReport | null>(null);
  const storageUserKey =
    (portalMode === 'store' && petPassContext.storeContext?.providerId) ||
    (userDisplayName ? userDisplayName.trim().toLowerCase().slice(0, 40) : 'anon');
  const [trackedTasks, setTrackedTasks] = useState<PetBotTrackedTask[]>(() =>
    loadPetBotTrackedTasks(storageUserKey, portalMode)
  );
  useEffect(() => {
    setTrackedTasks(loadPetBotTrackedTasks(storageUserKey, portalMode));
    const expectedKey = getPetBotTasksStorageKey(storageUserKey, portalMode);
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === expectedKey) {
        setTrackedTasks(loadPetBotTrackedTasks(storageUserKey, portalMode));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [storageUserKey, portalMode]);
  const persistTrackedTasks = (updater: (prev: PetBotTrackedTask[]) => PetBotTrackedTask[]) => {
    setTrackedTasks((prev) => {
      const next = updater(prev);
      savePetBotTrackedTasks(storageUserKey, portalMode, next);
      return next;
    });
  };
  const [liveMarketSummary, setLiveMarketSummary] = useState<{ storesCount: number; availableProductsCount: number } | null>(null);
  const [hasCustomPetSelection, setHasCustomPetSelection] = useState(false);
  const [selectedPetIds, setSelectedPetIds] = useState<string[]>(() => {
    const initial = activePetId || ownerPets[0]?.id || petPassContext.activePet?.id || '';
    return initial ? [initial] : [];
  });
  const [viewState, setViewState] = useState<WidgetViewState>('closed');
  const [vetTab, setVetTab] = useState<'tools' | 'general'>('tools');
  const vetToolsEnabled = portalMode === 'vet' && Boolean(onVetToolsHostChange);
  const showVetTools = vetToolsEnabled && (localToolsOnly || vetTab === 'tools');
  // Clinical Q&A has no provider route that preserves the local-only boundary.
  const generalUnavailable = Boolean(portalMode === 'vet' || localToolsOnly);
  const ownerUploadEnabled = portalMode === 'owner';
  const ocrEnabled = ownerUploadEnabled && canSaveClinicalOcr;
  const attachmentEnabled = ownerUploadEnabled || (portalMode === 'store' && Boolean(onCreateStoreProductDraft));
  const motion = useChatPanelMotion(viewState === 'open');
  const [hasOpened, setHasOpened] = useState(false);
  const panelRef = useRef<HTMLElement>(null);
  const slotRef = useRef<HTMLDivElement>(null);
  useChatPanelPlacement(motion.present, panelRef, slotRef);
  useLayoutEffect(() => { if (viewState === 'open') setHasOpened(true); }, [viewState]);
  useEffect(() => { onViewOpenChange?.(viewState === 'open'); }, [viewState, onViewOpenChange]);
  useEffect(() => () => onViewOpenChange?.(false), [onViewOpenChange]);
  const [presentation,setPresentation] = useState<'floating'|'side'|'expanded'>('floating');
  const handleOwnerNavigation = (tab: PetBotNavigationTarget) => {
    onNavigateOwnerTab(tab);
    if (typeof window !== 'undefined' && window.innerWidth < 1100 && presentation !== 'side') {
      setViewState('minimized');
    }
  };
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
  const voice = usePetBotVoice({
    language,
    getAuthToken,
    allowRemoteTranscription: portalMode !== 'vet',
    onTranscriptReady: (text) =>
      setInput((prev) => (prev.trim() ? `${prev.trim()} ${text}` : text)),
  });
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

  const validOwnerPetIds = ownerPets.map((p) => p.id);
  const effectiveSelectedPetIds =
    portalMode === 'owner' && validOwnerPetIds.length > 0
      ? selectedPetIds.filter((id) => validOwnerPetIds.includes(id))
      : activePetId
      ? [activePetId]
      : [];
  const resolvedSelectedPetIds =
    effectiveSelectedPetIds.length > 0
      ? effectiveSelectedPetIds
      : activePetId
      ? [activePetId]
      : validOwnerPetIds[0]
      ? [validOwnerPetIds[0]]
      : [];
  const selectedOwnerPetOptions = resolvedSelectedPetIds
    .map((id) => ownerPets.find((p) => p.id === id))
    .filter((p): p is PetBotOwnerPetOption => Boolean(p));
  const selectedPetContexts: PetBotPetContext[] =
    portalMode === 'owner'
      ? resolvedSelectedPetIds
          .map((id) => {
            if (petContextsById?.[id]) return petContextsById[id];
            if (petPassContext.activePet?.id === id) return petPassContext.activePet;
            const opt = ownerPets.find((p) => p.id === id);
            if (!opt) return null;
            return {
              id: opt.id,
              name: opt.name,
              species: opt.species,
              breed: 'Por completar',
              sex: 'No especificado',
              age: '',
              weight: 'No registrado',
              microchip: '',
              neutered: false,
              completenessPercent: 0,
              missingFields: [],
              allergies: [],
              noKnownAllergies: false,
              chronicConditions: [],
              permanentMedications: [],
              vaccineAlerts: [],
              passportCode: '',
              habitualClinic: '',
              recentEntries: [],
            } as PetBotPetContext;
          })
          .filter((p): p is PetBotPetContext => Boolean(p))
      : [];
  const primarySelectedPet = selectedPetContexts[0] || petPassContext.activePet || null;
  const selectedPetNames = selectedPetContexts.map((p) => p.name).filter(Boolean);
  const selectedPetNamesLabel = formatPetListLabel(selectedPetNames, language);
  const isMultiPetSelection = portalMode === 'owner' && selectedPetContexts.length > 1;
  const primarySelectedPetId = resolvedSelectedPetIds[0] || activePetId || '';
  const effectiveContextForUi: PetBotContextPayload =
    portalMode === 'owner'
      ? {
          ...petPassContext,
          activePet: primarySelectedPet,
          selectedPets: selectedPetContexts,
          otherPets: ownerPets
            .filter((p) => !resolvedSelectedPetIds.includes(p.id))
            .map((p) => ({
              name: p.name,
              species: p.species,
              age: petContextsById?.[p.id]?.age || '',
              weight: petContextsById?.[p.id]?.weight || 'Registrado en perfil',
              vaccineAlerts: petContextsById?.[p.id]?.vaccineAlerts || [],
            })),
          assistantMode: activeAssistantMode,
          shoppingContext: shoppingContext || null,
        }
      : petPassContext;

  const togglePetInSelection = (petId: string) => {
    setHasCustomPetSelection(true);
    setSelectedPetIds((prev) => {
      const cleanPrev = prev.filter((id) => validOwnerPetIds.includes(id));
      if (cleanPrev.includes(petId)) {
        if (cleanPrev.length <= 1) return cleanPrev;
        return cleanPrev.filter((id) => id !== petId);
      }
      return [...cleanPrev, petId];
    });
  };

  const toggleAllPetsSelection = () => {
    setHasCustomPetSelection(true);
    const allSelected = ownerPets.length > 1 && resolvedSelectedPetIds.length === ownerPets.length;
    if (allSelected) {
      const fallbackId = activePetId && validOwnerPetIds.includes(activePetId) ? activePetId : ownerPets[0]?.id;
      setSelectedPetIds(fallbackId ? [fallbackId] : []);
    } else {
      setSelectedPetIds(ownerPets.map((p) => p.id));
    }
  };

  useEffect(() => {
    if (portalMode !== 'owner') return;
    if (!hasCustomPetSelection) {
      const target = activePetId || ownerPets[0]?.id || '';
      if (target) setSelectedPetIds([target]);
      return;
    }
    setSelectedPetIds((prev) => {
      const kept = prev.filter((id) => ownerPets.some((p) => p.id === id));
      if (kept.length > 0) return kept;
      const fallback = activePetId || ownerPets[0]?.id || '';
      return fallback ? [fallback] : [];
    });
  }, [portalMode, activePetId, ownerPets, hasCustomPetSelection]);

  useEffect(() => {
    if (portalMode !== 'owner' || viewState !== 'open' || liveMarketSummary) return;
    let cancelled = false;
    void fetch('/api/market/products')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { products?: Array<{ stock?: number }>; providers?: unknown[] } | null) => {
        if (cancelled || !data) return;
        const storesCount = Array.isArray(data.providers) ? data.providers.length : 0;
        const availableProductsCount = Array.isArray(data.products)
          ? data.products.filter((item) => (item.stock ?? 0) > 0).length
          : 0;
        setLiveMarketSummary({ storesCount, availableProductsCount });
      })
      .catch(() => {
        // Keep PetBot functional even if Market catalog endpoint is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [portalMode, viewState, liveMarketSummary]);

  const labels = UI_TEXT[language];
  const welcomeText = buildPersonalizedPetBotGreeting({
    roleMode: portalMode,
    language,
    context: effectiveContextForUi,
    userDisplayName,
    historyAuthorized,
    assistantMode: activeAssistantMode,
  });
  const quickPrompts = getPetBotQuickPrompts(
    portalMode,
    language,
    primarySelectedPet?.name || petPassContext.activePet?.name,
    activeAssistantMode,
    selectedPetNames
  );

  useEffect(() => {
    if (primarySelectedPetId) {
      setRemPetId(primarySelectedPetId);
    }
  }, [primarySelectedPetId]);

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

  const buildAgentContext = (): PetBotAgentContext => {
    if (portalMode === 'store') {
      const store = petPassContext.storeContext;
      return {
        roleMode: 'store',
        store: {
          providerId: store?.providerId,
          commercialName: store?.commercialName,
          city: store?.city,
          categories: storeCategories,
          products: store?.products || [],
          services: store?.services || [],
          pendingOrdersCount: store?.pendingOrdersCount || 0,
          unshippedOrdersCount: store?.unshippedOrdersCount || 0,
        },
      };
    }
    return {
      roleMode: 'owner',
      owner: {
        activePetId: primarySelectedPetId,
        activePetName: primarySelectedPet?.name,
        pets: ownerPets.map((opt) => {
          const ctx = petContextsById?.[opt.id] || (petPassContext.activePet?.id === opt.id ? petPassContext.activePet : undefined);
          return {
            id: opt.id,
            name: opt.name,
            species: opt.species,
            breed: ctx?.breed,
            weight: ctx?.weight,
            microchip: ctx?.microchip,
            neutered: ctx?.neutered,
            habitualClinic: ctx?.habitualClinic,
            missingFields: ctx?.missingFields,
            vaccineAlerts: ctx?.vaccineAlerts,
            allergies: ctx?.allergies,
            completenessPercent: ctx?.completenessPercent,
          };
        }),
        knownClinics: knownClinics || [],
        upcomingAppointmentsCount: petPassContext.upcomingAppointments?.length || 0,
        activeMedicationsCount: petPassContext.activeMedications?.length || 0,
        pendingTasks: petPassContext.pendingTasks?.map((t) => ({
          title: t.title,
          category: t.category,
          dueDate: t.dueDate,
        })),
      },
    };
  };

  const executeActiveTask = async (task: PetBotActiveTask) => {
    const autonomyLevel = getToolAutonomyLevel(task.kind);
    const idempotencyKey = buildOperationIdempotencyKey(portalMode, task.kind, task.values);
    if (idempotencyGuardRef.current.hasExecuted(idempotencyKey)) {
      appendPetBotAuditEntry({
        userId: storageUserKey,
        roleMode: portalMode,
        toolId: task.kind,
        autonomyLevel,
        idempotencyKey,
        outcome: 'blocked',
        summary: `Ejecución duplicada evitada: ${task.title}`,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_idem_${Date.now()}`,
          role: 'model',
          text: `Ya ejecutaste **${task.title}** hace un momento con los mismos datos. Bloqueé el duplicado por seguridad.`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setActiveTask(null);
      return;
    }

    setTaskBusy(true);
    try {
      const v = task.values;
      if (task.kind === 'owner_update_pet') {
        const targetPetId = v.petId || primarySelectedPetId || ownerPets[0]?.id || '';
        if (!targetPetId) throw new Error('Selecciona una mascota para actualizar.');
        if (!onUpdatePetProfile) throw new Error('La actualización rápida de ficha no está disponible en esta vista.');
        await onUpdatePetProfile({
          petId: targetPetId,
          size: (v.size || undefined) as 'pequeno' | 'mediano' | 'grande' | 'gigante' | undefined,
          color: v.color || undefined,
          habitualClinicName: v.habitualClinicName || undefined,
        });
        const okText = `Listo: actualicé la ficha en Zoovio Pet.\n${formatTaskSummaryLines(task).join('\n')}`;
        setMessages((prev) => [
          ...prev,
          { id: `pb_ok_${Date.now()}`, role: 'model', text: okText, createdAtIso: new Date().toISOString() },
        ]);
        voice.speakText('Listo, actualicé la ficha de tu mascota.');
      } else if (task.kind === 'owner_create_reminder') {
        const targetPetId = v.petId || primarySelectedPetId || ownerPets[0]?.id || '';
        if (!targetPetId) throw new Error('Selecciona una mascota para el recordatorio.');
        await onSaveReminder({
          petId: targetPetId,
          category: (v.category || 'control') as TreatmentReminderCategory,
          title: (v.title || 'Recordatorio de cuidado').trim(),
          date: v.date,
          clinic: '',
          notes: (v.notes || '').trim(),
          exportIcs: true,
        });
        const okText = `Recordatorio creado para **${v.title}** (${v.date})${canSaveClinicalOcr ? ' en Zoovio Pet.' : ' y archivo .ics descargado.'}`;
        setMessages((prev) => [
          ...prev,
          { id: `pb_ok_${Date.now()}`, role: 'model', text: okText, createdAtIso: new Date().toISOString() },
        ]);
        voice.speakText(`Recordatorio creado para ${v.title}.`);
      } else if (task.kind === 'owner_request_appointment') {
        const targetPetId = v.petId || primarySelectedPetId || ownerPets[0]?.id || '';
        if (onRequestAppointment) {
          await onRequestAppointment({
            petId: targetPetId,
            clinicName: v.clinicName || '',
            reason: v.reason || 'Control veterinario',
            date: v.date,
            time: v.time || undefined,
          });
        } else {
          handleOwnerNavigation('reservas');
        }
        const okText = `Listo: abrí **Reservas y Citas** con los datos preparados para tu solicitud (**${v.clinicName}** · ${v.date}${v.time ? ` ${v.time}` : ''}). Revisa y confirma el envío allí.`;
        setMessages((prev) => [
          ...prev,
          { id: `pb_ok_${Date.now()}`, role: 'model', text: okText, createdAtIso: new Date().toISOString() },
        ]);
        voice.speakText('Listo, abrí Reservas y Citas con los datos preparados.');
      } else if (task.kind === 'store_create_product') {
        if (!onCreateStoreProductDraft) throw new Error('La creación de productos no está disponible.');
        const speciesVal = (v.species || 'perro') as 'perro' | 'gato' | 'aves' | 'pequenos' | 'todos';
        const intentVal = v.publicationIntent === 'publicar' ? 'publicar' : 'borrador';
        await onCreateStoreProductDraft({
          name: (v.name || '').trim(),
          description: (v.description || '').trim() || `${(v.name || '').trim()} disponible en Zoovio Market.`,
          categoryId: v.categoryId || storeCategories[0]?.id || 'alimentacion',
          brand: '',
          priceCop: Math.max(1, Math.round(Number(v.priceCop) || 0)),
          stock: Math.max(0, Math.round(Number(v.stock) || 0)),
          species: [speciesVal],
          publicationIntent: intentVal,
        });
        const okText = `Producto creado: **${v.name}** ($${Number(v.priceCop).toLocaleString('es-CO')} COP · stock ${v.stock}) como **${intentVal === 'borrador' ? 'borrador' : 'pendiente de revisión'}**.`;
        setMessages((prev) => [
          ...prev,
          { id: `pb_ok_${Date.now()}`, role: 'model', text: okText, createdAtIso: new Date().toISOString() },
        ]);
        voice.speakText(`Producto ${v.name} creado.`);
      } else if (task.kind === 'store_update_product') {
        const productId = v.productId;
        if (!productId) throw new Error('No se identificó el producto a actualizar.');
        const patch: { priceCop?: number; stock?: number; description?: string } = {};
        if (v.priceCop) patch.priceCop = Math.max(1, Math.round(Number(v.priceCop)));
        if (v.stock !== undefined && v.stock !== '') patch.stock = Math.max(0, Math.round(Number(v.stock)));
        if (v.description) patch.description = v.description.trim();
        if (Object.keys(patch).length > 0 && onUpdateStoreProduct) {
          await onUpdateStoreProduct(productId, patch);
        }
        if ((v.action === 'borrador' || v.action === 'publicar' || v.action === 'pausar') && onSetStoreProductStatus) {
          await onSetStoreProductStatus(productId, v.action);
        }
        const prodName =
          petPassContext.storeContext?.products.find((p) => p.id === productId)?.name || 'producto';
        setMessages((prev) => [
          ...prev,
          {
            id: `pb_ok_${Date.now()}`,
            role: 'model',
            text: `Actualización aplicada a **${prodName}** en tu catálogo de Zoovio Market.\n${formatTaskSummaryLines(task).join('\n')}`,
            createdAtIso: new Date().toISOString(),
          },
        ]);
        voice.speakText(`Actualización aplicada a ${prodName}.`);
      } else if (task.kind === 'store_create_service') {
        if (!onCreateStoreService) throw new Error('La creación de servicios no está disponible.');
        const intentVal = v.publicationIntent === 'publicar' ? 'publicar' : 'borrador';
        await onCreateStoreService({
          name: (v.name || '').trim(),
          priceCop: Math.max(1, Math.round(Number(v.priceCop) || 0)),
          durationLabel: (v.durationLabel || '45 min').trim(),
          description: (v.description || '').trim() || `${(v.name || '').trim()} en Zoovio Market.`,
          publicationIntent: intentVal,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `pb_ok_${Date.now()}`,
            role: 'model',
            text: `Servicio creado: **${v.name}** ($${Number(v.priceCop).toLocaleString('es-CO')} COP · ${v.durationLabel}) como **${intentVal === 'borrador' ? 'borrador' : 'pendiente de revisión'}**.`,
            createdAtIso: new Date().toISOString(),
          },
        ]);
        voice.speakText(`Servicio ${v.name} creado.`);
      } else if (task.kind === 'store_update_profile') {
        if (!onUpdateStoreProfile) throw new Error('La actualización de perfil no está disponible.');
        await onUpdateStoreProfile({
          commercialName: v.commercialName || undefined,
          city: v.city || undefined,
          phone: v.phone || undefined,
          description: v.description || undefined,
        });
        setMessages((prev) => [
          ...prev,
          {
            id: `pb_ok_${Date.now()}`,
            role: 'model',
            text: `Perfil comercial de tu tienda actualizado en Zoovio Market.\n${formatTaskSummaryLines(task).join('\n')}`,
            createdAtIso: new Date().toISOString(),
          },
        ]);
        voice.speakText('Perfil comercial actualizado.');
      }

      idempotencyGuardRef.current.markExecuted(idempotencyKey);
      appendPetBotAuditEntry({
        userId: storageUserKey,
        roleMode: portalMode,
        toolId: task.kind,
        autonomyLevel,
        idempotencyKey,
        outcome: 'ok',
        summary: `Ejecutado: ${task.title}`,
      });
      persistTrackedTasks((prev) => [
        createPetBotTrackedTask({
          userId: storageUserKey,
          roleMode: portalMode,
          title: task.title,
          detail: formatTaskSummaryLines(task).map((l) => l.replace(/\*\*/g, '')).join(' · '),
          status: 'completada',
          linkedKind: task.kind,
        }),
        ...prev,
      ]);
      setActiveTask(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'No se pudo completar la operación.';
      appendPetBotAuditEntry({
        userId: storageUserKey,
        roleMode: portalMode,
        toolId: task.kind,
        autonomyLevel,
        idempotencyKey,
        outcome: 'error',
        summary: `${task.title}: ${msg}`,
      });
      persistTrackedTasks((prev) => [
        createPetBotTrackedTask({
          userId: storageUserKey,
          roleMode: portalMode,
          title: task.title,
          detail: msg,
          status: 'fallida',
          linkedKind: task.kind,
        }),
        ...prev,
      ]);
      setActiveTask((prev) =>
        prev ? { ...prev, phase: 'validar', validationErrors: [msg] } : null
      );
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_err_${Date.now()}`,
          role: 'model',
          text: `No se pudo ejecutar **${task.title}**: ${msg}`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
    } finally {
      setTaskBusy(false);
    }
  };

  const launchOperationalTask = (
    kind: PetBotTaskKind,
    inputText: string,
    seedValues?: Record<string, string>
  ) => {
    const res = startPetBotTask(kind, inputText, buildAgentContext(), seedValues);
    setMessages((prev) => [
      ...prev,
      {
        id: `pb_task_${Date.now()}`,
        role: 'model',
        text: res.reply,
        createdAtIso: new Date().toISOString(),
      },
    ]);
    if (res.openAttachmentPicker) {
      if (portalMode === 'store') {
        setSubPanel('catalog_import');
      } else if (ownerUploadEnabled) {
        setSubPanel('ocr');
      }
      setActiveTask(null);
      return;
    }
    if (res.task.phase === 'completado') {
      setLastAuditItems(res.task.auditItems || []);
      setActiveTask(null);
      return;
    }
    if (res.cancelled) {
      setActiveTask(null);
      return;
    }
    setLastAuditItems([]);
    setActiveTask(res.task);
  };

  const sendMessageToPetBot = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending || taskBusy || requestInFlight.current || showVetTools || generalUnavailable) return;

    const userMsg: PetBotChatMessage = {
      id: `pb_u_${Date.now()}`,
      role: 'user',
      text: trimmed,
      createdAtIso: new Date().toISOString(),
    };

    // 1. Continue an active guided workflow locally (works even under quota pause / offline).
    if (activeTask && activeTask.phase !== 'completado' && activeTask.phase !== 'cancelado') {
      setMessages((prev) => [...prev, userMsg]);
      setInput('');
      setErrorMsg('');
      const step = advancePetBotTask(activeTask, trimmed);
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_step_${Date.now()}`,
          role: 'model',
          text: step.reply,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      if (step.cancelled) {
        setActiveTask(null);
        return;
      }
      if (step.readyToExecute) {
        setActiveTask(step.task);
        await executeActiveTask(step.task);
        return;
      }
      setActiveTask(step.task);
      return;
    }

    // 2. Detect new operational workflow intent locally (works even under quota pause / offline).
    const detectedKind = detectPetBotTaskIntent(trimmed, portalMode, buildAgentContext());
    if (detectedKind) {
      const canRun =
        (detectedKind === 'owner_update_pet' && Boolean(onUpdatePetProfile)) ||
        detectedKind === 'owner_request_appointment' ||
        detectedKind === 'owner_create_reminder' ||
        detectedKind === 'owner_pending_audit' ||
        (detectedKind === 'owner_upload_document' && ownerUploadEnabled) ||
        (detectedKind === 'store_create_product' && Boolean(onCreateStoreProductDraft)) ||
        (detectedKind === 'store_update_product' && Boolean(onUpdateStoreProduct || onSetStoreProductStatus)) ||
        detectedKind === 'store_catalog_audit' ||
        (detectedKind === 'store_create_service' && Boolean(onCreateStoreService)) ||
        (detectedKind === 'store_update_profile' && Boolean(onUpdateStoreProfile)) ||
        (detectedKind === 'store_upload_catalog' && Boolean(onCreateStoreProductDraft));

      if (canRun) {
        setMessages((prev) => [...prev, userMsg]);
        setInput('');
        setErrorMsg('');
        launchOperationalTask(detectedKind, trimmed);
        return;
      }
    }

    // 3. Create tracked task locally from natural language.
    const parsedTask = parseCreateTaskIntent(trimmed);
    if (parsedTask) {
      const created = createPetBotTrackedTask({
        userId: storageUserKey,
        roleMode: portalMode,
        title: parsedTask.title,
        dueDate: parsedTask.dueDate,
        status: 'pendiente',
      });
      persistTrackedTasks((prev) => [created, ...prev]);
      const replyText = `Tarea guardada en tu lista: **${created.title}**${created.dueDate ? ` (fecha: ${created.dueDate})` : ''} · Estado: **Pendiente**.`;
      setMessages((prev) => [
        ...prev,
        userMsg,
        { id: `pb_tk_${Date.now()}`, role: 'model', text: replyText, createdAtIso: new Date().toISOString() },
      ]);
      setInput('');
      setErrorMsg('');
      voice.speakText(`Tarea guardada: ${created.title}`);
      return;
    }

    // 4. Generate real-data downloadable report locally (no hallucinated stats).
    if (detectReportIntent(trimmed)) {
      const report = buildRealPetBotReport(portalMode, effectiveContextForUi, buildAgentContext());
      setLatestReport(report);
      appendPetBotAuditEntry({
        userId: storageUserKey,
        roleMode: portalMode,
        toolId: 'report_export',
        autonomyLevel: 'nivel_1_directo',
        outcome: 'ok',
        summary: `Informe generado: ${report.title}`,
      });
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `pb_rep_${Date.now()}`,
          role: 'model',
          text: `${report.summaryText}\n\nPuedes descargarlo en **CSV**, **JSON** o **Markdown** desde la tarjeta inferior.`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setInput('');
      setErrorMsg('');
      voice.speakText(report.summaryText);
      return;
    }

    // 5. Specialized Zoovio knowledge base (role-scoped, instant, clearly sourced).
    const kbEntry = retrievePetBotKnowledge(trimmed, portalMode);
    if (kbEntry) {
      setMessages((prev) => [
        ...prev,
        userMsg,
        {
          id: `pb_kb_${Date.now()}`,
          role: 'model',
          text: `${kbEntry.answer}\n\n*Fuente: ${kbEntry.sourceLabel}*`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setInput('');
      setErrorMsg('');
      return;
    }

    if (quotaPaused) return;
    requestInFlight.current = true;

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

      const selectedNameSet = new Set(selectedPetNames.map((n) => n.toLowerCase()));

      // In demo store mode, answer immediately using real local store data without failing network/auth calls.
      if (portalMode === 'store' && demoStoreLocalReply) {
        const localReply = demoStoreLocalReply(trimmed);
        if (localReply) {
          setMessages((prev) => [
            ...prev,
            {
              id: `pb_m_${Date.now()}`,
              role: 'model',
              text: localReply,
              isUrgency: false,
              isVetDraft: false,
              triageLevel: 'orientacion_general',
              usedAuthorizedHistory: true,
              usedSearchGrounding: false,
              sources: [],
              createdAtIso: new Date().toISOString(),
            },
          ]);
          return;
        }
      }

      const outboundContext: PetBotContextPayload =
        portalMode === 'vet'
          ? { portalMode: 'vet', vetClinic: null, historyAuthorized: true }
          : portalMode === 'store'
          ? {
              portalMode: 'store',
              storeContext: petPassContext.storeContext || null,
              historyAuthorized: true,
            }
          : historyAuthorized
          ? {
              ...effectiveContextForUi,
              upcomingAppointments:
                isMultiPetSelection || selectedNameSet.size === 0
                  ? (petPassContext.upcomingAppointments || []).filter(
                      (a) => selectedNameSet.size === 0 || selectedNameSet.has((a.petName || '').toLowerCase())
                    )
                  : (petPassContext.upcomingAppointments || []).filter((a) =>
                      selectedNameSet.has((a.petName || '').toLowerCase())
                    ),
              activeMedications:
                (petPassContext.activeMedications || []).filter(
                  (m) => selectedNameSet.size === 0 || selectedNameSet.has((m.petName || '').toLowerCase())
                ),
              assistantMode: activeAssistantMode,
              shoppingContext: shoppingContext || null,
              historyAuthorized: true,
            }
          : {
              portalMode: 'owner',
              assistantMode: activeAssistantMode,
              shoppingContext: shoppingContext || null,
              historyAuthorized: false,
              activePet: null,
              selectedPets: [],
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

      if (portalMode === 'owner' && token && detectShoppingTopic(trimmed)) {
        try {
          const suggestionRes = await fetch('/api/market/ai/petbot-suggestions', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              query: trimmed,
              pets:
                selectedPetContexts.length > 0
                  ? selectedPetContexts.slice(0, 6).map((pet) => ({
                      petName: pet.name,
                      species: pet.species,
                      lifeStage: pet.age,
                    }))
                  : [],
            }),
          });
          const suggestionData = (await suggestionRes.json().catch(() => ({}))) as {
            products?: Array<{
              productId: string;
              name: string;
              priceCop: number;
              providerName: string;
              stock?: number;
              reason?: string;
            }>;
          };
          setCartError('');
          setCartFeedback({});
          setMarketSuggestions(Array.isArray(suggestionData.products) ? suggestionData.products.slice(0, 4) : []);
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

  const handleStoreCatalogFileChange = async (file: File) => {
    const check = validatePetBotAttachment(file, 'store');
    if (!check.ok) {
      setSubPanel('catalog_import');
      setCatalogImportError(check.error);
      return;
    }
    setSubPanel('catalog_import');
    setCatalogImportError('');
    setCatalogImportWarnings([]);
    setCatalogImportItems([]);
    setCatalogImportFileName(check.preview.fileName);
    setCatalogImportLoading(true);

    try {
      const existingNames = (petPassContext.storeContext?.products || []).map((p) => p.name);
      if (check.preview.isStructuredLocalCatalog) {
        const text = await file.text();
        const parsed = parseStoreCatalogText(text, check.preview.mimeType, existingNames, storeCategories);
        if (parsed.items.length === 0) {
          throw new Error(parsed.warnings[0] || 'No se encontraron filas válidas de productos en el archivo.');
        }
        setCatalogImportItems(parsed.items);
        setCatalogImportWarnings(parsed.warnings);
        return;
      }

      const token = await getAuthToken();
      if (!token) {
        throw new Error('Inicia sesión verificada para analizar imágenes o PDF de catálogo. Para vista previa instantánea sin IA usa CSV, TXT o JSON.');
      }
      const { processUploadedFile } = await import('../lib/files');
      const processed = await processUploadedFile(file);
      const resp = await fetch('/api/petbot/analyze-document', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          portalMode: 'store',
          docPurpose: 'catalog',
          providerId: petPassContext.storeContext?.providerId || '',
          fileDataUrl: processed.fileDataUrl,
          mimeType: processed.mimeType,
          fileName: processed.fileName,
          language,
        }),
      });
      const payload = (await resp.json().catch(() => ({}))) as {
        catalogItems?: Array<{
          name: string;
          description?: string;
          categoryId?: string;
          brand?: string;
          priceCop?: number;
          stock?: number;
          species?: Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'>;
        }>;
        warnings?: string[];
        error?: string;
      };
      if (!resp.ok || !Array.isArray(payload.catalogItems)) {
        throw new Error(payload.error || 'No se pudo analizar el catálogo.');
      }
      const existingSet = new Set(existingNames.map((n) => n.toLowerCase().trim()));
      const mapped: PetBotCatalogImportItem[] = payload.catalogItems.map((it, idx) => {
        const isDuplicate = existingSet.has(it.name.toLowerCase().trim());
        const warnings: string[] = [];
        const priceCop = Math.max(0, Math.round(Number(it.priceCop) || 0));
        if (isDuplicate) warnings.push('Posible duplicado en tu catálogo');
        if (priceCop <= 0) warnings.push('Falta precio válido');
        return {
          id: `rem_cat_${idx}_${Date.now()}`,
          name: it.name,
          description: it.description || `${it.name} disponible en Zoovio Market.`,
          categoryId: it.categoryId || storeCategories[0]?.id || 'alimentacion',
          brand: it.brand || '',
          priceCop,
          stock: Math.max(0, Math.round(Number(it.stock) || 0)),
          species: Array.isArray(it.species) && it.species.length > 0 ? it.species : ['perro'],
          selected: !isDuplicate && priceCop > 0,
          warnings,
          isDuplicate,
        };
      });
      setCatalogImportItems(mapped);
      setCatalogImportWarnings(Array.isArray(payload.warnings) ? payload.warnings : []);
    } catch (err) {
      setCatalogImportError(
        err instanceof Error ? err.message : 'No pudimos procesar el archivo de catálogo.'
      );
    } finally {
      setCatalogImportLoading(false);
    }
  };

  const handleConfirmCatalogImport = async () => {
    if (!onCreateStoreProductDraft || catalogImportSaving) return;
    const selected = catalogImportItems.filter((it) => it.selected && it.priceCop > 0);
    if (selected.length === 0) {
      setCatalogImportError('Selecciona al menos un producto con precio válido mayor a 0 COP.');
      return;
    }
    setCatalogImportSaving(true);
    setCatalogImportError('');
    let createdCount = 0;
    try {
      for (const item of selected) {
        await onCreateStoreProductDraft({
          name: item.name,
          description: item.description,
          categoryId: item.categoryId,
          brand: item.brand,
          priceCop: item.priceCop,
          stock: item.stock,
          species: item.species,
          publicationIntent: 'borrador',
        });
        createdCount += 1;
      }
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_cat_${Date.now()}`,
          role: 'model',
          text: `Listo: importé **${createdCount}** producto(s) desde **${catalogImportFileName}** como **borradores** en tu catálogo real de Zoovio Market. Revísalos en Catálogo antes de publicar.`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setCatalogImportItems([]);
      setCatalogImportWarnings([]);
      setCatalogImportFileName('');
      setSubPanel('none');
    } catch (err) {
      setCatalogImportError(
        err instanceof Error
          ? `Se crearon ${createdCount} de ${selected.length}. Error: ${err.message}`
          : 'No se pudo completar la importación.'
      );
    } finally {
      setCatalogImportSaving(false);
    }
  };

  const handleOcrFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !attachmentEnabled || viewState !== 'open') return;

    if (portalMode === 'store') {
      await handleStoreCatalogFileChange(file);
      return;
    }

    if (!ownerUploadEnabled) return;
    const attachmentCheck = validatePetBotAttachment(
      { name: file.name, type: file.type, size: file.size },
      'owner'
    );
    setSubPanel('ocr');
    setOcrError('');
    setOcrDraft(null);
    if (!attachmentCheck.ok) {
      setOcrError(attachmentCheck.error || 'Archivo no compatible.');
      return;
    }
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
          portalMode: 'owner',
          docPurpose: 'clinical',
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
        primarySelectedPetId || activePetId || ownerPets[0]?.id || petPassContext.activePet?.id || '';

      const nextDraft: PetBotOcrSaveDraft = {
        ...payload.extraction,
        petId: targetPetId,
        fileName: processed.fileName,
        mimeType: processed.mimeType,
        fileDataUrl: processed.fileDataUrl,
      };
      if (ocrEnabled && onOpenOcrReview) {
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

  const loadOwnerCart = async () => {
    if (portalMode !== 'owner') return;
    setCartLoading(true);
    setCartError('');
    try {
      const token = await getAuthToken();
      if (!token) {
        setCartItems([]);
        setCartTotalCop(0);
        setCartError('Inicia sesión verificada para consultar tu carrito real de Zoovio Market.');
        return;
      }
      const res = await fetch('/api/market/cart', {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json().catch(() => ({}))) as {
        cart?: { items?: Array<{ productId: string; name?: string; unitPriceCop?: number; priceCop?: number; quantity: number; providerName?: string }> };
        quote?: { totalCop?: number; subtotalCop?: number; items?: Array<{ productId: string; name: string; unitPriceCop: number; quantity: number; providerName?: string }> };
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'No se pudo cargar tu carrito.');
      const quotedItems = Array.isArray(data.quote?.items) ? data.quote.items : null;
      const rawItems = quotedItems
        ? quotedItems.map((it) => ({
            productId: it.productId,
            name: it.name,
            priceCop: Number(it.unitPriceCop) || 0,
            quantity: Number(it.quantity) || 1,
            providerName: it.providerName,
          }))
        : Array.isArray(data.cart?.items)
        ? data.cart.items.map((it) => ({
            productId: it.productId,
            name: it.name || it.productId,
            priceCop: Number(it.unitPriceCop ?? it.priceCop) || 0,
            quantity: Number(it.quantity) || 1,
            providerName: it.providerName,
          }))
        : [];
      setCartItems(rawItems);
      setCartTotalCop(
        Number(data.quote?.totalCop ?? data.quote?.subtotalCop) ||
          rawItems.reduce((sum, item) => sum + item.priceCop * item.quantity, 0)
      );
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'No pudimos consultar tu carrito.');
    } finally {
      setCartLoading(false);
    }
  };

  const handleUpdateCartQty = async (productId: string, nextQty: number) => {
    setCartUpdatingId(productId);
    setCartError('');
    try {
      const token = await getAuthToken();
      if (!token) return;
      const res = await fetch(`/api/market/cart/items/${encodeURIComponent(productId)}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ quantity: Math.max(0, nextQty) }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'No se pudo actualizar el producto.');
      }
      await loadOwnerCart();
    } catch (err) {
      setCartError(err instanceof Error ? err.message : 'Error al actualizar el carrito.');
    } finally {
      setCartUpdatingId('');
    }
  };

  const handleAddSuggestionToCart = async (productId: string) => {
    setCartError('');
    setCartFeedback((prev) => ({ ...prev, [productId]: 'adding' }));
    try {
      const token = await getAuthToken();
      if (!token) {
        setCartFeedback((prev) => ({ ...prev, [productId]: 'error' }));
        setCartError('Inicia sesión verificada para agregar productos a tu carrito real de Zoovio Market.');
        return;
      }
      const res = await fetch('/api/market/cart/items', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ productId, quantity: 1 }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error || 'No se pudo agregar al carrito.');
      }
      setCartFeedback((prev) => ({ ...prev, [productId]: 'added' }));
      void loadOwnerCart();
    } catch (err) {
      setCartFeedback((prev) => ({ ...prev, [productId]: 'error' }));
      setCartError(err instanceof Error ? err.message : 'No se pudo agregar al carrito en este momento.');
    }
  };

  const handleConfirmStoreDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateStoreProductDraft || storeDraftSaving) return;
    if (!storeDraftForm.name.trim()) {
      setStoreDraftError('Escribe un nombre claro para el producto.');
      return;
    }
    const price = Number(storeDraftForm.priceCop);
    const stock = Number(storeDraftForm.stock);
    if (!Number.isFinite(price) || price <= 0) {
      setStoreDraftError('Ingresa un precio válido mayor a 0 COP.');
      return;
    }
    setStoreDraftSaving(true);
    setStoreDraftError('');
    try {
      await onCreateStoreProductDraft({
        name: storeDraftForm.name.trim(),
        description: storeDraftForm.description.trim() || `${storeDraftForm.name.trim()} disponible en Zoovio Market.`,
        categoryId: storeDraftForm.categoryId,
        brand: storeDraftForm.brand.trim(),
        priceCop: Math.round(price),
        stock: Number.isFinite(stock) && stock >= 0 ? Math.round(stock) : 0,
        species: storeDraftForm.species.length > 0 ? storeDraftForm.species : ['perro'],
        publicationIntent: storeDraftForm.publicationIntent,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `pb_sd_${Date.now()}`,
          role: 'model',
          text: `Listo: creé **${storeDraftForm.name.trim()}** (${Math.round(price).toLocaleString('es-CO')} COP · stock ${Math.max(0, Math.round(stock))}) como **${storeDraftForm.publicationIntent === 'borrador' ? 'borrador' : 'pendiente de revisión'}** en tu catálogo real de Zoovio Market.`,
          createdAtIso: new Date().toISOString(),
        },
      ]);
      setStoreDraftForm((prev) => ({
        ...prev,
        name: '',
        description: '',
        brand: '',
        priceCop: '25000',
        stock: '10',
      }));
      setSubPanel('none');
    } catch (err) {
      setStoreDraftError(err instanceof Error ? err.message : 'No se pudo crear el borrador.');
    } finally {
      setStoreDraftSaving(false);
    }
  };

  const displayStoresCount = shoppingContext?.totalStores || liveMarketSummary?.storesCount || 0;
  const displayAvailCount = shoppingContext?.availableItemsCount || liveMarketSummary?.availableProductsCount || 0;
  const storeSummary = petPassContext.storeContext;
  const scopeSummaryText =
    portalMode === 'store'
      ? `${storeSummary?.commercialName || 'Tu tienda'} · ${storeSummary?.productsCount || 0} prod. · ${storeSummary?.pendingOrdersCount || 0} ped. pend.`
      : portalMode === 'vet'
      ? `Clínica: ${petPassContext.vetClinic?.name || 'Portal Veterinario'}`
      : isMultiPetSelection
      ? `Consultando (${selectedPetContexts.length}): ${selectedPetNamesLabel}`
      : `Mascota: ${primarySelectedPet?.name || 'Zoovio Pet'}${
          displayStoresCount > 0 ? ` · Market: ${displayStoresCount} tiendas` : ''
        }`;
  const botDisplayName = 'PetBot IA';
  const launcherLabel = labels.openLabel;
  const cartItemsCount = cartItems.reduce((sum, it) => sum + it.quantity, 0);

  return (
    <div className="petbot-root" data-petbot-transition="true">
      <input
        ref={fileInputRef}
        type="file"
        accept={getAcceptedMimeString(portalMode)}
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
          <span aria-hidden="true">PetBot</span>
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
                    {portalMode === 'store'
                      ? labels.storeRoleBadge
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
              {voice.ttsSupported ? (
                <button
                  type="button"
                  className={`petbot-icon-btn ${voice.ttsEnabled ? 'text-[#007a6e] dark:text-teal-300' : ''}`}
                  aria-label={voice.ttsEnabled ? 'Silenciar lectura de voz' : 'Activar lectura de voz'}
                  title={voice.ttsEnabled ? 'Silenciar lectura de voz' : 'Activar lectura de voz'}
                  aria-pressed={voice.ttsEnabled}
                  onClick={voice.toggleTts}
                >
                  {voice.ttsEnabled ? <Volume2 size={15} aria-hidden="true" /> : <VolumeX size={15} aria-hidden="true" />}
                </button>
              ) : null}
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
                    setMarketSuggestions([]);
                    setCartFeedback({});
                    setCartError('');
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
            {ownerUploadEnabled ? (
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
                {ocrEnabled ? (
                  <FileSearch size={14} aria-hidden="true" />
                ) : (
                  <Paperclip size={14} aria-hidden="true" />
                )}
                <span>{ocrEnabled ? labels.ocrBtnLabel : 'Subir archivo'}</span>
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
                  onClick={() => handleOwnerNavigation('pasaporte')}
                  title="Ir a Identificación QR"
                >
                  <Compass size={14} aria-hidden="true" />
                  <span>Identificación QR</span>
                </button>
                <button
                  type="button"
                  className="petbot-tool-btn"
                  onClick={() => handleOwnerNavigation('reservas')}
                  title="Ir a Reservas y Citas"
                >
                  <CalendarPlus size={14} aria-hidden="true" />
                  <span>Citas</span>
                </button>
                <button
                  type="button"
                  className={`petbot-tool-btn ${subPanel === 'cart' ? 'active' : ''}`}
                  onClick={() => {
                    if (subPanel === 'cart') {
                      setSubPanel('none');
                    } else {
                      setSubPanel('cart');
                      void loadOwnerCart();
                    }
                  }}
                  title="Ver y editar tu carrito de Zoovio Market"
                >
                  <ShoppingCart size={14} aria-hidden="true" />
                  <span>{cartItemsCount > 0 ? `Carrito (${cartItemsCount})` : 'Carrito'}</span>
                </button>
                <button
                  type="button"
                  className="petbot-tool-btn"
                  onClick={() => handleOwnerNavigation('market')}
                  title="Explorar tiendas y catálogo de Zoovio Market"
                >
                  <ShoppingBag size={14} aria-hidden="true" />
                  <span>Market</span>
                </button>
                <button
                  type="button"
                  className={`petbot-tool-btn ${subPanel === 'tasks' ? 'active' : ''}`}
                  onClick={() => setSubPanel((prev) => (prev === 'tasks' ? 'none' : 'tasks'))}
                  title="Seguimiento de tareas guardadas en este dispositivo"
                >
                  <ListTodo size={14} aria-hidden="true" />
                  <span>
                    Tareas
                    {trackedTasks.filter((t) => isActiveTrackedTaskStatus(t.status)).length > 0
                      ? ` (${trackedTasks.filter((t) => isActiveTrackedTaskStatus(t.status)).length})`
                      : ''}
                  </span>
                </button>
                <button
                  type="button"
                  className="petbot-tool-btn"
                  onClick={() => void sendMessageToPetBot('generar informe')}
                  title="Generar informe descargable con datos reales"
                >
                  <BarChart3 size={14} aria-hidden="true" />
                  <span>Informe</span>
                </button>
              </>
            ) : null}
          </div> : portalMode === 'store' ? (
            <div className="petbot-toolbar" role="toolbar" aria-label="Herramientas de tienda en PetBot">
              {onCreateStoreProductDraft ? (
                <>
                  <button
                    type="button"
                    className={`petbot-tool-btn ${subPanel === 'store_draft' ? 'active' : ''}`}
                    onClick={() => setSubPanel((prev) => (prev === 'store_draft' ? 'none' : 'store_draft'))}
                  >
                    <Plus size={14} aria-hidden="true" />
                    <span>Crear borrador</span>
                  </button>
                  <button
                    type="button"
                    className={`petbot-tool-btn ${subPanel === 'catalog_import' ? 'active' : ''}`}
                    onClick={() => setSubPanel((prev) => (prev === 'catalog_import' ? 'none' : 'catalog_import'))}
                  >
                    <Paperclip size={14} aria-hidden="true" />
                    <span>Importar archivo</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className="petbot-tool-btn"
                onClick={() => launchOperationalTask('store_catalog_audit', 'auditar catalogo')}
              >
                <FileSearch size={14} aria-hidden="true" />
                <span>Auditar</span>
              </button>
              {onNavigateStoreSection ? (
                <>
                  <button type="button" className="petbot-tool-btn" onClick={() => onNavigateStoreSection('catalogo')}>
                    <Package size={14} aria-hidden="true" />
                    <span>Catálogo</span>
                  </button>
                  <button type="button" className="petbot-tool-btn" onClick={() => onNavigateStoreSection('pedidos')}>
                    <ShoppingBag size={14} aria-hidden="true" />
                    <span>Pedidos</span>
                  </button>
                  <button type="button" className="petbot-tool-btn" onClick={() => onNavigateStoreSection('logistica')}>
                    <Truck size={14} aria-hidden="true" />
                    <span>Envíos</span>
                  </button>
                  <button type="button" className="petbot-tool-btn" onClick={() => onNavigateStoreSection('ventas')}>
                    <BarChart3 size={14} aria-hidden="true" />
                    <span>Ventas</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                className={`petbot-tool-btn ${subPanel === 'tasks' ? 'active' : ''}`}
                onClick={() => setSubPanel((prev) => (prev === 'tasks' ? 'none' : 'tasks'))}
                title="Seguimiento de tareas guardadas en este dispositivo"
              >
                <ListTodo size={14} aria-hidden="true" />
                <span>
                  Tareas
                  {trackedTasks.filter((t) => isActiveTrackedTaskStatus(t.status)).length > 0
                    ? ` (${trackedTasks.filter((t) => isActiveTrackedTaskStatus(t.status)).length})`
                    : ''}
                </span>
              </button>
              <button
                type="button"
                className="petbot-tool-btn"
                onClick={() => void sendMessageToPetBot('generar informe')}
                title="Generar informe descargable de la tienda"
              >
                <Download size={14} aria-hidden="true" />
                <span>Informe</span>
              </button>
            </div>
          ) : null}

          {portalMode === 'owner' && ownerPets.length > 1 ? (
            <div
              className="px-3.5 py-2 border-b border-[var(--border-row)] bg-white/90 dark:bg-slate-900/70"
              role="group"
              aria-label="Seleccionar mascotas para consultar en PetBot"
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="text-[11px] font-semibold text-[#3a2366] dark:text-violet-200">
                  {isMultiPetSelection
                    ? `Consultando ${selectedOwnerPetOptions.length} de ${ownerPets.length} mascotas`
                    : 'Cambiar o elegir varias mascotas'}
                </span>
                <button
                  type="button"
                  onClick={toggleAllPetsSelection}
                  className="text-[11px] font-semibold text-[#007a6e] dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                >
                  {resolvedSelectedPetIds.length === ownerPets.length ? 'Solo principal' : `Todas (${ownerPets.length})`}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {ownerPets.map((pet) => {
                  const selected = resolvedSelectedPetIds.includes(pet.id);
                  return (
                    <button
                      key={pet.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => togglePetInSelection(pet.id)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#007a6e] text-white border-[#007a6e] dark:bg-teal-600 dark:border-teal-500'
                          : 'bg-[#f6f4fe] text-[#3a2366] border-[#d6cef2] hover:border-[#8e74d4] dark:bg-slate-800 dark:text-violet-200 dark:border-violet-800'
                      }`}
                    >
                      {selected ? <Check size={11} aria-hidden="true" /> : null}
                      <span>{pet.name}</span>
                      <span className={`text-[10px] font-normal ${selected ? 'text-teal-100' : 'text-[var(--text-muted)]'}`}>
                        · {pet.species}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}

          {portalMode === 'owner' && selectedPetNames.length > 0 ? (
            <div className="px-3.5 py-2 border-b border-[var(--border-row)] bg-[#f6f4fe]/80 dark:bg-violet-950/30 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <strong className="block text-[var(--text-primary)] truncate">
                  {historyAuthorized
                    ? `Historial autorizado: ${selectedPetNamesLabel}`
                    : `Sin acceso al historial de ${selectedPetNamesLabel}`}
                </strong>
                <span className="text-[11px] text-[var(--text-muted)] block truncate">
                  {historyAuthorized
                    ? displayStoresCount > 0
                      ? `Salud + Zoovio Market (${displayStoresCount} tiendas · ${displayAvailCount} disponibles).`
                      : 'Consulta vacunas, tratamientos, controles y Zoovio Market.'
                    : 'Autoriza para respuestas personalizadas de salud.'}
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

          {/* Sub-panel: Owner File Upload / OCR Analysis + Pre-save Verification */}
          {subPanel === 'ocr' && ownerUploadEnabled ? (
            <section className="petbot-subpanel" aria-label={ocrEnabled ? 'Digitalización de documento veterinario' : 'Cargar y analizar archivo con PetBot'}>
              <div className="petbot-subpanel-head">
                <strong>{ocrEnabled ? 'Digitalizar documento clínico (OCR)' : 'Subir y analizar archivo'}</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar panel de carga de archivo"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p className="petbot-subpanel-hint">
                {ocrEnabled
                  ? 'Sube una foto (JPG, PNG, WEBP) o PDF (hasta 2 MB) de carné, examen, fórmula o consulta. Revisarás los datos antes de guardar.'
                  : 'Sube una foto (JPG, PNG, WEBP) o PDF (hasta 2 MB) de carné, examen, fórmula o documento para analizarlo con PetBot en lenguaje sencillo.'}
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

              {ocrDraft && !ocrEnabled ? (
                <div className="petbot-ocr-form">
                  {ocrDraft.warnings.length > 0 ? (
                    <div className="petbot-ocr-warnings" role="status">
                      <AlertTriangle size={14} aria-hidden="true" />
                      <span>Verifica: {ocrDraft.warnings.join(' · ')}</span>
                    </div>
                  ) : null}
                  <div className="space-y-1.5 text-xs text-[var(--text-primary)]">
                    <p className="m-0"><strong>Archivo:</strong> {ocrDraft.fileName}</p>
                    {ocrDraft.title ? <p className="m-0"><strong>Título detectado:</strong> {ocrDraft.title}</p> : null}
                    {ocrDraft.date ? <p className="m-0"><strong>Fecha:</strong> {ocrDraft.date}</p> : null}
                    {ocrDraft.clinic ? <p className="m-0"><strong>Clínica:</strong> {ocrDraft.clinic}</p> : null}
                    {ocrDraft.weightKg ? <p className="m-0"><strong>Peso detectado:</strong> {ocrDraft.weightKg} kg</p> : null}
                    {ocrDraft.medicationsOrVaccines.length > 0 ? (
                      <p className="m-0"><strong>Elementos detectados:</strong> {ocrDraft.medicationsOrVaccines.join(', ')}</p>
                    ) : null}
                    {ocrDraft.summary ? <p className="m-0 leading-relaxed"><strong>Resumen:</strong> {ocrDraft.summary}</p> : null}
                  </div>
                  <p className="petbot-subpanel-hint m-0">
                    Análisis informativo de tu archivo. No se guarda automáticamente como registro clínico oficial ni reemplaza valoración veterinaria.
                  </p>
                  <div className="petbot-ocr-actions">
                    <button
                      type="button"
                      className="pp-btn petbot-compact-btn"
                      onClick={() => {
                        const details = [
                          `Archivo "${ocrDraft.fileName}"`,
                          ocrDraft.title ? `título: ${ocrDraft.title}` : '',
                          ocrDraft.date ? `fecha: ${ocrDraft.date}` : '',
                          ocrDraft.medicationsOrVaccines.length > 0
                            ? `elementos: ${ocrDraft.medicationsOrVaccines.join(', ')}`
                            : '',
                          ocrDraft.summary ? `resumen: ${ocrDraft.summary}` : '',
                        ].filter(Boolean).join('. ');
                        setSubPanel('none');
                        setOcrDraft(null);
                        void sendMessageToPetBot(
                          `Explícame en lenguaje sencillo este documento que acabo de subir y qué preguntas debería hacerle al veterinario (sin emitir diagnóstico). ${details}`
                        );
                      }}
                    >
                      <Sparkles size={14} aria-hidden="true" />
                      <span>Explicar con PetBot</span>
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt petbot-compact-btn"
                      onClick={() => setOcrDraft(null)}
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              ) : ocrDraft && ocrEnabled ? (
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

          {/* Sub-panel: Owner Cart integrated inside PetBot */}
          {subPanel === 'cart' && portalMode === 'owner' ? (
            <section className="petbot-subpanel" aria-label="Mi carrito de Zoovio Market">
              <div className="petbot-subpanel-head">
                <strong>Mi carrito de Zoovio Market</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar carrito"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              {cartLoading ? (
                <p className="petbot-subpanel-hint">Cargando tu carrito…</p>
              ) : cartItems.length === 0 ? (
                <p className="petbot-subpanel-hint">
                  Tu carrito está vacío. Pídeme recomendaciones de productos para agregarlos directamente desde aquí.
                </p>
              ) : (
                <div className="space-y-2">
                  <ul className="list-none p-0 m-0 space-y-1.5">
                    {cartItems.map((item) => (
                      <li
                        key={item.productId}
                        className="rounded-xl border border-[var(--border-row)] bg-white/80 dark:bg-slate-900/60 p-2 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <strong className="block text-[var(--text-primary)] truncate">{item.name}</strong>
                          <span className="text-[11px] text-[var(--text-muted)]">
                            ${item.priceCop.toLocaleString('es-CO')} · Cant: {item.quantity}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            aria-label={`Restar ${item.name}`}
                            disabled={cartUpdatingId === item.productId}
                            onClick={() => void handleUpdateCartQty(item.productId, item.quantity - 1)}
                          >
                            −
                          </button>
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            aria-label={`Sumar ${item.name}`}
                            disabled={cartUpdatingId === item.productId}
                            onClick={() => void handleUpdateCartQty(item.productId, item.quantity + 1)}
                          >
                            +
                          </button>
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            aria-label={`Quitar ${item.name}`}
                            disabled={cartUpdatingId === item.productId}
                            onClick={() => void handleUpdateCartQty(item.productId, 0)}
                          >
                            <Trash2 size={12} aria-hidden="true" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="flex items-center justify-between pt-2 border-t border-[var(--border-row)] text-xs">
                    <strong>Total estimado: ${cartTotalCop.toLocaleString('es-CO')}</strong>
                    <button
                      type="button"
                      className="pp-btn petbot-compact-btn"
                      onClick={() => {
                        setSubPanel('none');
                        handleOwnerNavigation('market');
                      }}
                    >
                      <ShoppingBag size={13} aria-hidden="true" />
                      <span>Ir a checkout</span>
                    </button>
                  </div>
                </div>
              )}
              {cartError ? (
                <p role="alert" className="petbot-error-text mt-2">{cartError}</p>
              ) : null}
            </section>
          ) : null}

          {/* Sub-panel: Store Product Draft Creator inside PetBot */}
          {subPanel === 'store_draft' && portalMode === 'store' && onCreateStoreProductDraft ? (
            <section className="petbot-subpanel" aria-label="Crear borrador de producto en Zoovio Market">
              <div className="petbot-subpanel-head">
                <strong>Nuevo producto para tu tienda</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar creador de producto"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <form className="petbot-ocr-form" onSubmit={handleConfirmStoreDraft}>
                <div className="petbot-ocr-grid">
                  <label className="petbot-field petbot-field-wide">
                    <span>Nombre del producto</span>
                    <input
                      className="pp-input"
                      type="text"
                      required
                      maxLength={120}
                      placeholder="Ej. Alimento natural adultos 2 kg"
                      value={storeDraftForm.name}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  </label>
                  <label className="petbot-field">
                    <span>Categoría</span>
                    <select
                      className="pp-select"
                      value={storeDraftForm.categoryId}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, categoryId: e.target.value }))}
                    >
                      {storeCategories.map((cat) => (
                        <option key={cat.id} value={cat.id}>{cat.name}</option>
                      ))}
                    </select>
                  </label>
                  <label className="petbot-field">
                    <span>Marca (opcional)</span>
                    <input
                      className="pp-input"
                      type="text"
                      maxLength={80}
                      value={storeDraftForm.brand}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, brand: e.target.value }))}
                    />
                  </label>
                  <label className="petbot-field">
                    <span>Precio (COP)</span>
                    <input
                      className="pp-input"
                      type="number"
                      min="1"
                      required
                      value={storeDraftForm.priceCop}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, priceCop: e.target.value }))}
                    />
                  </label>
                  <label className="petbot-field">
                    <span>Stock inicial</span>
                    <input
                      className="pp-input"
                      type="number"
                      min="0"
                      required
                      value={storeDraftForm.stock}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, stock: e.target.value }))}
                    />
                  </label>
                  <label className="petbot-field">
                    <span>Guardar como</span>
                    <select
                      className="pp-select"
                      value={storeDraftForm.publicationIntent}
                      onChange={(e) =>
                        setStoreDraftForm((prev) => ({
                          ...prev,
                          publicationIntent: e.target.value as 'borrador' | 'publicar',
                        }))
                      }
                    >
                      <option value="borrador">Borrador</option>
                      <option value="publicar">Enviar a aprobación</option>
                    </select>
                  </label>
                  <label className="petbot-field petbot-field-wide">
                    <span>Descripción comercial</span>
                    <textarea
                      className="pp-textarea"
                      rows={2}
                      maxLength={600}
                      placeholder="Describe beneficios, tamaño y modo de uso…"
                      value={storeDraftForm.description}
                      onChange={(e) => setStoreDraftForm((prev) => ({ ...prev, description: e.target.value }))}
                    />
                  </label>
                </div>
                {storeDraftError ? (
                  <p role="alert" className="petbot-error-text">{storeDraftError}</p>
                ) : null}
                <div className="petbot-ocr-actions">
                  <button type="submit" className="pp-btn petbot-compact-btn" disabled={storeDraftSaving}>
                    <Store size={14} aria-hidden="true" />
                    <span>{storeDraftSaving ? 'Guardando…' : 'Guardar en catálogo'}</span>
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

          {/* Sub-panel: Store Catalog File Import (CSV/TXT/JSON local + PDF/Image AI) */}
          {subPanel === 'catalog_import' && portalMode === 'store' && onCreateStoreProductDraft ? (
            <section className="petbot-subpanel" aria-label="Importar catálogo desde archivo">
              <div className="petbot-subpanel-head">
                <strong>Importar catálogo desde archivo</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar importador de catálogo"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p className="petbot-subpanel-hint">
                Sube CSV, TXT, JSON (vista previa instantánea), o PDF/foto de tu lista. Detectamos duplicados y datos faltantes antes de crear borradores.
              </p>
              <div className="petbot-subpanel-upload-row">
                <button
                  type="button"
                  className="pp-btn alt petbot-compact-btn"
                  disabled={catalogImportLoading || catalogImportSaving}
                  onClick={() => fileInputRef.current?.click()}
                >
                  <Paperclip size={14} aria-hidden="true" />
                  <span>{catalogImportItems.length > 0 ? 'Cambiar archivo' : 'Seleccionar archivo'}</span>
                </button>
                {catalogImportLoading ? (
                  <span className="petbot-inline-status">
                    <Loader2 size={14} className="petbot-spin" aria-hidden="true" />
                    Analizando catálogo…
                  </span>
                ) : null}
              </div>
              {catalogImportError ? (
                <p role="alert" className="petbot-error-text">{catalogImportError}</p>
              ) : null}
              {catalogImportWarnings.length > 0 ? (
                <div className="petbot-ocr-warnings" role="status">
                  <AlertTriangle size={14} aria-hidden="true" />
                  <span>{catalogImportWarnings.join(' · ')}</span>
                </div>
              ) : null}
              {catalogImportItems.length > 0 ? (
                <div className="space-y-2 mt-2">
                  <ul className="list-none p-0 m-0 space-y-1.5 max-h-48 overflow-y-auto">
                    {catalogImportItems.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-[var(--border-row)] bg-white/85 dark:bg-slate-900/60 p-2 text-xs flex items-start gap-2"
                      >
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          checked={item.selected}
                          disabled={item.priceCop <= 0 || catalogImportSaving}
                          onChange={(e) =>
                            setCatalogImportItems((prev) =>
                              prev.map((row) =>
                                row.id === item.id ? { ...row, selected: e.target.checked } : row
                              )
                            )
                          }
                        />
                        <div className="min-w-0 flex-1">
                          <strong className="block text-[var(--text-primary)] truncate">{item.name}</strong>
                          <span className="text-[11px] text-[var(--text-muted)] block">
                            ${item.priceCop.toLocaleString('es-CO')} COP · Stock: {item.stock} · {item.categoryId}
                          </span>
                          {item.warnings.length > 0 ? (
                            <span className="text-[10px] text-amber-700 dark:text-amber-300 block">
                              {item.warnings.join(' · ')}
                            </span>
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                  <div className="petbot-ocr-actions">
                    <button
                      type="button"
                      className="pp-btn petbot-compact-btn"
                      disabled={catalogImportSaving || catalogImportItems.every((i) => !i.selected)}
                      onClick={() => void handleConfirmCatalogImport()}
                    >
                      <CheckCircle2 size={14} aria-hidden="true" />
                      <span>
                        {catalogImportSaving
                          ? 'Importando…'
                          : `Importar ${catalogImportItems.filter((i) => i.selected).length} borrador(es)`}
                      </span>
                    </button>
                    <button
                      type="button"
                      className="pp-btn alt petbot-compact-btn"
                      onClick={() => {
                        setCatalogImportItems([]);
                        setCatalogImportWarnings([]);
                        setCatalogImportFileName('');
                      }}
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              ) : null}
            </section>
          ) : null}

          {/* Sub-panel: Persistent Task Tracking (local scoped per user:role) */}
          {subPanel === 'tasks' ? (
            <section className="petbot-subpanel" aria-label="Seguimiento de tareas de PetBot">
              <div className="petbot-subpanel-head">
                <strong>Tareas y seguimiento</strong>
                <button
                  type="button"
                  className="petbot-subpanel-close"
                  aria-label="Cerrar panel de tareas"
                  onClick={() => setSubPanel('none')}
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
              <p className="petbot-subpanel-hint">
                Guardado local en este navegador para tu perfil ({trackedTasks.length}). La sincronización en la nube entre dispositivos está pendiente de habilitación en reglas.
              </p>
              {trackedTasks.length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">
                  Aún no hay tareas. Escribe por ejemplo: «crea una tarea para revisar vacunas mañana».
                </p>
              ) : (
                <ul className="list-none p-0 m-0 space-y-1.5 max-h-52 overflow-y-auto">
                  {trackedTasks.slice(0, 20).map((t) => (
                    <li
                      key={t.id}
                      className="rounded-xl border border-[var(--border-row)] bg-white/85 dark:bg-slate-900/60 p-2 text-xs space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <strong className="text-[var(--text-primary)]">{t.title}</strong>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#e9f7f5] dark:bg-teal-950/60 text-[#006e65] dark:text-teal-300 shrink-0">
                          {PETBOT_TRACKED_TASK_STATUS_LABELS[t.status]}
                        </span>
                      </div>
                      {t.detail ? <p className="text-[11px] text-[var(--text-muted)] m-0">{t.detail}</p> : null}
                      {t.dueDate ? <p className="text-[10px] text-[var(--text-muted)] m-0">Fecha: {t.dueDate}</p> : null}
                      {isActiveTrackedTaskStatus(t.status) ? (
                        <div className="flex flex-wrap gap-1 pt-0.5">
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() =>
                              persistTrackedTasks((prev) =>
                                updatePetBotTrackedTaskStatus(prev, t.id, 'completada')
                              )
                            }
                          >
                            <Check size={11} aria-hidden="true" /> Completar
                          </button>
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() =>
                              persistTrackedTasks((prev) =>
                                updatePetBotTrackedTaskStatus(prev, t.id, 'cancelada')
                              )
                            }
                          >
                            <X size={11} aria-hidden="true" /> Cancelar
                          </button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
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

            {/* Proactive Insight Banner (anti-noise: shows top active insight only) */}
            {!activeTask && (() => {
              const insights = buildProactiveInsights(buildAgentContext(), dismissedInsightIds);
              const top = insights[0];
              if (!top) return null;
              return (
                <article
                  className="petbot-msg petbot-msg-model border border-[#d6cef2] dark:border-violet-800/70"
                  role="status"
                  aria-label={`Sugerencia proactiva: ${top.title}`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <strong className="text-xs text-[#3a2366] dark:text-violet-200 block">
                        {top.title}
                      </strong>
                      <p className="text-[11px] text-[var(--text-muted)] m-0 mt-0.5">{top.detail}</p>
                    </div>
                    <button
                      type="button"
                      className="petbot-subpanel-close shrink-0"
                      aria-label="Descartar sugerencia"
                      onClick={() => setDismissedInsightIds((prev) => [...prev, top.id])}
                    >
                      <X size={12} aria-hidden="true" />
                    </button>
                  </div>
                  {top.suggestedTaskKind ? (
                    <div className="mt-1.5">
                      <button
                        type="button"
                        className="petbot-tool-btn"
                        onClick={() =>
                          launchOperationalTask(
                            top.suggestedTaskKind!,
                            top.title,
                            top.suggestedSeedValues
                          )
                        }
                      >
                        <Sparkles size={12} aria-hidden="true" />
                        <span>{top.actionLabel || 'Atender'}</span>
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })()}

            {/* Quick Suggestion Prompts */}
            {(portalMode === 'owner' || portalMode === 'store') && messages.length === 0 ? (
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

                {msg.role === 'model' && portalMode === 'owner' && (() => {
                  const needsCare =
                    msg.triageLevel === 'senal_alarma' ||
                    msg.triageLevel === 'atencion_inmediata' ||
                    /control|vacuna|refuerzo|cita|recordatorio/i.test(msg.text);
                  const mentionsHistory = /historial|expediente|examen|resultado|vacuna|tratamiento/i.test(msg.text);
                  const mentionsPassport = /pasaporte|\bqr\b|viaje|certificado/i.test(msg.text);
                  const mentionsMarket = /zoovio market|tienda|alimento|producto|stock|cop\b|comprar/i.test(msg.text);
                  if (!needsCare && !mentionsHistory && !mentionsPassport && !mentionsMarket) return null;
                  return (
                    <div className="petbot-action-card" role="group" aria-label="Acciones rápidas sugeridas">
                      <span className="petbot-action-card-label">Acciones contextuales</span>
                      <div className="flex flex-wrap gap-1.5">
                        {needsCare ? (
                          <>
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
                              onClick={() => handleOwnerNavigation('reservas')}
                            >
                              <CalendarPlus size={12} aria-hidden="true" />
                              <span>Agendar cita</span>
                            </button>
                          </>
                        ) : null}
                        {mentionsHistory ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => handleOwnerNavigation('timeline')}
                          >
                            <FileSearch size={12} aria-hidden="true" />
                            <span>Ver expediente</span>
                          </button>
                        ) : null}
                        {(needsCare || mentionsHistory) && selectedPetNamesLabel ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => {
                              setInput(`Prepara un resumen breve y ordenado para compartir con la veterinaria de ${selectedPetNamesLabel}, incluyendo motivo, antecedentes autorizados y preguntas clave (sin emitir diagnóstico).`);
                              inputRef.current?.focus();
                            }}
                          >
                            <FileText size={12} aria-hidden="true" />
                            <span>Resumen para veterinaria</span>
                          </button>
                        ) : null}
                        {mentionsPassport ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => handleOwnerNavigation('pasaporte')}
                          >
                            <QrCode size={12} aria-hidden="true" />
                            <span>Pasaporte QR</span>
                          </button>
                        ) : null}
                        {mentionsMarket ? (
                          <>
                            <button
                              type="button"
                              className="petbot-tool-btn"
                              onClick={() => {
                                setSubPanel('cart');
                                void loadOwnerCart();
                              }}
                            >
                              <ShoppingCart size={12} aria-hidden="true" />
                              <span>Ver carrito</span>
                            </button>
                            <button
                              type="button"
                              className="petbot-tool-btn"
                              onClick={() => handleOwnerNavigation('market')}
                            >
                              <ShoppingBag size={12} aria-hidden="true" />
                              <span>Ir a Zoovio Market</span>
                            </button>
                          </>
                        ) : null}
                      </div>
                    </div>
                  );
                })()}

                {msg.role === 'model' && portalMode === 'store' && (() => {
                  const mentionsProduct = /borrador|producto|cat[aá]logo|descripci[oó]n|stock|agotado|inventario|aprobaci[oó]n/i.test(msg.text);
                  const mentionsOrder = /pedido|subpedido|orden|comprador|cliente|devoluci[oó]n/i.test(msg.text);
                  const mentionsShip = /env[ií]o|despacho|despach|gu[ií]a|transportadora/i.test(msg.text);
                  const mentionsSales = /venta|ingreso|ticket|comisi[oó]n|liquidaci[oó]n|reporte|indicador/i.test(msg.text);
                  if (!mentionsProduct && !mentionsOrder && !mentionsShip && !mentionsSales) return null;
                  return (
                    <div className="petbot-action-card" role="group" aria-label="Acciones rápidas de tienda">
                      <span className="petbot-action-card-label">Acciones contextuales</span>
                      <div className="flex flex-wrap gap-1.5">
                        {mentionsProduct && onCreateStoreProductDraft ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => setSubPanel('store_draft')}
                          >
                            <Plus size={12} aria-hidden="true" />
                            <span>Crear borrador</span>
                          </button>
                        ) : null}
                        {mentionsProduct && onNavigateStoreSection ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => onNavigateStoreSection('catalogo')}
                          >
                            <Package size={12} aria-hidden="true" />
                            <span>Ir a catálogo</span>
                          </button>
                        ) : null}
                        {mentionsOrder && onNavigateStoreSection ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => onNavigateStoreSection('pedidos')}
                          >
                            <ShoppingBag size={12} aria-hidden="true" />
                            <span>Ir a pedidos</span>
                          </button>
                        ) : null}
                        {mentionsShip && onNavigateStoreSection ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => onNavigateStoreSection('logistica')}
                          >
                            <Truck size={12} aria-hidden="true" />
                            <span>Ir a envíos</span>
                          </button>
                        ) : null}
                        {mentionsSales && onNavigateStoreSection ? (
                          <button
                            type="button"
                            className="petbot-tool-btn"
                            onClick={() => onNavigateStoreSection('ventas')}
                          >
                            <BarChart3 size={12} aria-hidden="true" />
                            <span>Ver ventas</span>
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })()}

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

            {/* Guided Operational Task Card */}
            {activeTask && activeTask.phase !== 'completado' && activeTask.phase !== 'cancelado' ? (
              <article
                className="petbot-msg petbot-msg-model border border-[#b9e5de] dark:border-teal-800/70"
                role="region"
                aria-label={`Flujo guiado: ${activeTask.title}`}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <strong className="text-xs text-[#005f56] dark:text-teal-300">
                    {activeTask.title}
                  </strong>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-[#e9f7f5] dark:bg-teal-950/60 text-[#006e65] dark:text-teal-300">
                    Paso: {PETBOT_PHASE_LABELS[activeTask.phase]}
                  </span>
                </div>
                <span className="block text-[10px] text-[var(--text-muted)] mb-1.5">
                  {PETBOT_AUTONOMY_LABELS[getToolAutonomyLevel(activeTask.kind)]}
                </span>
                {formatTaskSummaryLines(activeTask).length > 0 ? (
                  <div className="text-[11px] text-[var(--text-primary)] mb-2">
                    {renderSafeFormattedLines(formatTaskSummaryLines(activeTask).join('\n'))}
                  </div>
                ) : null}
                {activeTask.validationErrors.length > 0 ? (
                  <div role="alert" className="text-[11px] text-rose-700 dark:text-rose-300 mb-2">
                    {activeTask.validationErrors.join(' · ')}
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-1.5">
                  {activeTask.phase === 'validar' ? (
                    <>
                      <button
                        type="button"
                        className="petbot-tool-btn active"
                        disabled={taskBusy}
                        onClick={() => void sendMessageToPetBot('confirmar')}
                      >
                        <CheckCircle2 size={12} aria-hidden="true" />
                        <span>{taskBusy ? 'Ejecutando…' : 'Confirmar y ejecutar'}</span>
                      </button>
                      <button
                        type="button"
                        className="petbot-tool-btn"
                        disabled={taskBusy}
                        onClick={() => void sendMessageToPetBot('editar')}
                      >
                        <span>Editar</span>
                      </button>
                    </>
                  ) : (
                    <>
                      {activeTask.fields
                        .find((f) => f.key === activeTask.currentFieldKey)
                        ?.options?.slice(0, 4)
                        .map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            className="petbot-tool-btn"
                            disabled={taskBusy}
                            onClick={() => void sendMessageToPetBot(opt.label)}
                          >
                            <span>{opt.label}</span>
                          </button>
                        ))}
                      {activeTask.fields.find((f) => f.key === activeTask.currentFieldKey)?.required === false ? (
                        <button
                          type="button"
                          className="petbot-tool-btn"
                          disabled={taskBusy}
                          onClick={() => void sendMessageToPetBot('omitir')}
                        >
                          <span>Omitir</span>
                        </button>
                      ) : null}
                    </>
                  )}
                  <button
                    type="button"
                    className="petbot-tool-btn"
                    disabled={taskBusy}
                    onClick={() => void sendMessageToPetBot('cancelar')}
                  >
                    <X size={12} aria-hidden="true" />
                    <span>Cancelar</span>
                  </button>
                </div>
              </article>
            ) : null}

            {/* Audit Actionable Items */}
            {lastAuditItems.length > 0 && !activeTask ? (
              <article className="petbot-msg petbot-msg-model" role="region" aria-label="Elementos por corregir">
                <span className="petbot-action-card-label">Corregir paso a paso</span>
                <ul className="list-none p-0 m-0 space-y-1.5 mt-1">
                  {lastAuditItems.slice(0, 5).map((item) => (
                    <li
                      key={item.id}
                      className="rounded-xl border border-[var(--border-row)] bg-white/85 dark:bg-slate-900/60 p-2 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <strong className="block text-[var(--text-primary)] truncate">{item.title}</strong>
                        <span className="text-[11px] text-[var(--text-muted)] block truncate">{item.detail}</span>
                      </div>
                      {item.actionKind ? (
                        <button
                          type="button"
                          className="petbot-tool-btn shrink-0"
                          onClick={() =>
                            launchOperationalTask(item.actionKind!, item.title, item.actionSeedValues)
                          }
                        >
                          <span>{item.actionLabel || 'Corregir'}</span>
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </article>
            ) : null}

            {/* Downloadable Real-Data Report Card */}
            {latestReport ? (
              <article
                className="petbot-msg petbot-msg-model border border-[#b9e5de] dark:border-teal-800/70"
                role="region"
                aria-label={latestReport.title}
              >
                <div className="flex items-start justify-between gap-2 mb-1">
                  <strong className="text-xs text-[#005f56] dark:text-teal-300">{latestReport.title}</strong>
                  <button
                    type="button"
                    className="petbot-subpanel-close shrink-0"
                    aria-label="Cerrar informe"
                    onClick={() => setLatestReport(null)}
                  >
                    <X size={12} aria-hidden="true" />
                  </button>
                </div>
                <p className="text-[10px] text-[var(--text-muted)] m-0 mb-1.5">
                  {latestReport.periodLabel} · {latestReport.sourceLabel}
                </p>
                <ul className="list-none p-0 m-0 space-y-1 text-[11px] mb-2">
                  {latestReport.rows.map((r, idx) => (
                    <li key={`${r.label}_${idx}`} className="flex items-center justify-between gap-2 border-b border-[var(--border-row)] pb-0.5">
                      <span className="text-[var(--text-muted)]">{r.label}</span>
                      <strong className="text-[var(--text-primary)] text-right">{r.value}</strong>
                    </li>
                  ))}
                </ul>
                <p className="text-[10px] text-[var(--text-muted)] m-0 mb-2">{latestReport.limitations}</p>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'csv')}>
                    <Download size={11} aria-hidden="true" /> CSV
                  </button>
                  <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'markdown')}>
                    <Download size={11} aria-hidden="true" /> Markdown
                  </button>
                  <button type="button" className="petbot-tool-btn" onClick={() => triggerReportDownload(latestReport, 'json')}>
                    <Download size={11} aria-hidden="true" /> JSON
                  </button>
                </div>
              </article>
            ) : null}

            {marketSuggestions.length > 0 ? (
              <article className="petbot-msg petbot-msg-model">
                <div className="flex items-center justify-between gap-2 mb-2">
                  <strong className="text-xs text-[#3a2366] dark:text-violet-200 inline-flex items-center gap-1.5">
                    <ShoppingBag size={13} aria-hidden="true" />
                    <span>Sugerencias de Zoovio Market</span>
                  </strong>
                  <button
                    type="button"
                    className="text-[11px] font-semibold text-[#007a6e] dark:text-teal-300 hover:underline cursor-pointer"
                    onClick={() => handleOwnerNavigation('market')}
                  >
                    Ver tiendas y carrito
                  </button>
                </div>
                <p className="text-[11px] text-[var(--text-muted)] mb-2">
                  Opciones publicadas según tu consulta (no son un diagnóstico ni receta veterinaria).
                </p>
                <ul className="space-y-2 list-none p-0 m-0">
                  {marketSuggestions.map((item) => {
                    const outOfStock = typeof item.stock === 'number' && item.stock <= 0;
                    const fb = cartFeedback[item.productId];
                    return (
                      <li
                        key={item.productId}
                        className="rounded-xl border border-[var(--border-row)] bg-white/80 dark:bg-slate-900/60 p-2.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <strong className="block text-[var(--text-primary)] truncate">{item.name}</strong>
                          <span className="text-[11px] text-[var(--text-muted)] block truncate">
                            {item.providerName} · ${item.priceCop.toLocaleString('es-CO')}
                            {typeof item.stock === 'number'
                              ? outOfStock
                                ? ' · Agotado'
                                : ` · ${item.stock} disp.`
                              : ''}
                          </span>
                        </div>
                        <button
                          type="button"
                          className="petbot-tool-btn shrink-0"
                          disabled={outOfStock || fb === 'adding'}
                          onClick={() => void handleAddSuggestionToCart(item.productId)}
                        >
                          {outOfStock
                            ? 'Agotado'
                            : fb === 'adding'
                            ? 'Agregando…'
                            : fb === 'added'
                            ? 'Agregado ✓'
                            : 'Agregar'}
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {cartError ? (
                  <p role="alert" className="petbot-error-text mt-2">
                    {cartError}
                  </p>
                ) : null}
              </article>
            ) : null}

            {sending ? (
              <article className="petbot-msg petbot-msg-model petbot-msg-loading">
                <div className="petbot-loading-row">
                  <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                  <span>{labels.sendingLabel}</span>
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
              {portalMode !== 'store' ? (
                <label className="petbot-search-toggle">
                  <input
                    type="checkbox"
                    checked={useSearchGrounding}
                    onChange={(e) => setUseSearchGrounding(e.target.checked)}
                  />
                  <Globe size={13} aria-hidden="true" />
                  <span>{labels.searchToggleLabel}</span>
                </label>
              ) : null}
              <span className="petbot-clinical-micro">
                {portalMode === 'store' ? labels.storeNote : labels.clinicalNote}
              </span>
            </div>

            {voice.voiceError ? (
              <p role="alert" className="petbot-error-text mb-1">
                {voice.voiceError}
              </p>
            ) : null}

            <div className="petbot-input-row">
              {attachmentEnabled ? <button
                type="button"
                className="petbot-attach-btn"
                aria-label={
                  portalMode === 'store'
                    ? 'Subir archivo de catálogo (CSV, TSV, TXT, MD, JSON, PDF o foto)'
                    : 'Subir imagen o PDF para analizar con PetBot'
                }
                title={
                  portalMode === 'store'
                    ? 'Subir catálogo (CSV, TSV, TXT, MD, JSON, PDF o foto)'
                    : 'Subir archivo (JPG, PNG, WEBP o PDF ≤ 2 MB)'
                }
                disabled={sending || ocrLoading || catalogImportLoading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Paperclip size={17} aria-hidden="true" />
              </button> : null}

              {voice.canDictate ? (
                <button
                  type="button"
                  className={`petbot-attach-btn ${voice.listening ? 'text-rose-600 dark:text-rose-400' : ''}`}
                  aria-label={voice.listening ? 'Detener dictado de voz' : 'Dictar mensaje por voz'}
                  title={
                    voice.transcribing
                      ? 'Transcribiendo audio…'
                      : voice.listening
                      ? 'Detener dictado'
                      : 'Dictar por voz (editable antes de enviar)'
                  }
                  disabled={sending || taskBusy || voice.transcribing}
                  onClick={voice.toggleListening}
                >
                  {voice.transcribing ? (
                    <Loader2 size={16} className="petbot-spin" aria-hidden="true" />
                  ) : voice.listening ? (
                    <MicOff size={16} aria-hidden="true" />
                  ) : (
                    <Mic size={16} aria-hidden="true" />
                  )}
                </button>
              ) : null}

              <textarea
                ref={inputRef}
                className="petbot-textarea"
                rows={1}
                maxLength={2500}
                aria-label="Escribe tu mensaje para PetBot"
                placeholder={
                  portalMode === 'store'
                    ? labels.placeholderStore
                    : portalMode === 'vet'
                    ? labels.placeholderVet
                    : labels.placeholderOwner
                }
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleComposerKeyDown}
                disabled={sending || taskBusy}
              />

              <button
                type="submit"
                className="petbot-send-btn"
                aria-label={labels.sendLabel}
                title={labels.sendLabel}
                disabled={sending || taskBusy || !input.trim()}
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
