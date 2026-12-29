import type { TreatmentReminderCategory } from '../types/zoovioPet';
import type { PetBotShoppingContextPayload } from './zoovioMarketAi';

export type PetBotLanguage = 'es' | 'en' | 'pt' | 'fr';
export type PetBotRoleMode = 'owner' | 'vet' | 'store';
export type PetBotAssistantMode = 'general' | 'shopping';

export interface PetBotSourceLink {
  title: string;
  uri: string;
}

export type PetBotTriageLevel = 'orientacion_general' | 'senal_alarma' | 'atencion_inmediata';

export interface PetBotChatAttachment {
  id: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  dataUrl: string;
  savedToRecord?: boolean;
}

export interface PetBotChatMessage {
  id: string;
  role: 'user' | 'model';
  text: string;
  isUrgency?: boolean;
  isVetDraft?: boolean;
  triageLevel?: PetBotTriageLevel;
  usedSearchGrounding?: boolean;
  usedAuthorizedHistory?: boolean;
  sources?: PetBotSourceLink[];
  attachments?: PetBotChatAttachment[];
  createdAtIso?: string;
}

export interface PetBotOcrExtraction {
  suggestedSaveType: 'documento' | 'consulta';
  docCategory: 'Vacuna' | 'Examen' | 'Fórmula' | 'Historia clínica' | 'Consulta';
  title: string;
  date: string;
  clinic: string;
  nextDueDate: string;
  weightKg: string;
  summary: string;
  medicationsOrVaccines: string[];
  warnings: string[];
}

export interface PetBotOcrSaveDraft extends PetBotOcrExtraction {
  petId: string;
  fileName: string;
  mimeType: string;
  fileDataUrl: string;
  sourceType?: 'document_upload' | 'petbot_ocr';
}

export interface PetBotReminderDraft {
  petId: string;
  category: TreatmentReminderCategory;
  title: string;
  date: string;
  clinic: string;
  notes: string;
  exportIcs: boolean;
}

export interface PetBotOwnerPetOption {
  id: string;
  name: string;
  species: string;
}

export interface PetBotPetContext {
  id: string;
  name: string;
  species: string;
  breed: string;
  sex: string;
  age: string;
  weight: string;
  microchip: string;
  neutered: boolean;
  completenessPercent: number;
  missingFields: string[];
  allergies: string[];
  noKnownAllergies: boolean;
  chronicConditions: string[];
  permanentMedications: string[];
  vaccineAlerts: string[];
  passportCode: string;
  zoovioId?: string;
  allergiesStatus?: string;
  verifiedRecordsCount?: number;
  ownerSubmittedRecordsCount?: number;
  ocrPendingCount?: number;
  authorizedClinicsCount?: number;
  nutritionSummary?: string;
  homeWeightsSummary?: string;
  wellnessSummary?: string;
  personalRemindersCount?: number;
  insuranceCount?: number;
  collaboratorsCount?: number;
  lostAlertActive?: boolean;
  habitualClinic: string;
  recentEntries: string[];
}

export interface PetBotContextPayload {
  portalMode: PetBotRoleMode;
  assistantMode?: PetBotAssistantMode;
  shoppingContext?: PetBotShoppingContextPayload | null;
  historyAuthorized?: boolean;
  userDisplayName?: string;
  activePet?: PetBotPetContext | null;
  selectedPets?: PetBotPetContext[];
  otherPets?: Array<{
    name: string;
    species: string;
    age: string;
    weight: string;
    vaccineAlerts: string[];
  }>;
  upcomingAppointments?: Array<{
    petName: string;
    clinicName: string;
    reason: string;
    date: string;
    time: string;
    status: string;
  }>;
  activeMedications?: Array<{
    petName: string;
    medicationName: string;
    dosage: string;
    timesPerDay: number;
    status: string;
  }>;
  vetClinic?: {
    clinicId?: string;
    branchId?: string;
    activePatientId?: string;
    activePatientName?: string;
    activePatientSpecies?: string;
    name: string;
    specialty: string;
    city: string;
    vetName: string;
    appointmentsCount: number;
    packetsCount: number;
    threadsCount: number;
    appointments: Array<{
      petName: string;
      petSpecies: string;
      ownerName: string;
      reason: string;
      date: string;
      time: string;
      status: string;
      notes: string;
    }>;
    packets: Array<{
      petName: string;
      petSpecies: string;
      petBreed: string;
      petWeightKg: number;
      reason: string;
      status: string;
      allergies: string[];
      medications: string[];
      vaccines: string[];
      summaryNotes: string;
      missingClinicalFields: string[];
    }>;
  } | null;
  pendingTasks?: Array<{
    title: string;
    category: string;
    priority?: string;
    dueDate?: string;
    detail?: string;
  }>;
  storeContext?: PetBotStoreContext | null;
}

export interface PetBotStoreContext {
  providerId?: string;
  commercialName: string;
  city?: string;
  vendorType?: string;
  status?: string;
  categories?: string[];
  productsCount: number;
  servicesCount: number;
  lowStockCount: number;
  outOfStockCount: number;
  pendingApprovalCount: number;
  ordersCount: number;
  pendingOrdersCount: number;
  unshippedOrdersCount: number;
  unansweredThreadsCount?: number;
  salesStats?: {
    paidCount: number;
    merchandiseCop: number;
    commissionCop: number;
    payoutCop: number;
    averageTicketCop: number;
    repurchaseBuyers: number;
  };
  products: Array<{
    id: string;
    name: string;
    categoryId: string;
    priceCop: number;
    stock: number;
    publicationStatus: string;
    description?: string;
  }>;
  services?: Array<{
    id: string;
    name: string;
    priceCop: number;
    durationLabel: string;
    publicationStatus: string;
  }>;
  orders: Array<{
    id: string;
    status: string;
    totalCop: number;
    shippingCity?: string;
    itemSummary: string;
    carrier?: string;
    trackingCode?: string;
  }>;
}

export interface PetBotStoreProductDraft {
  name: string;
  description: string;
  categoryId: string;
  brand?: string;
  priceCop: number;
  stock: number;
  species: Array<'perro' | 'gato' | 'aves' | 'pequenos' | 'todos'>;
  publicationIntent: 'borrador' | 'publicar';
}

export type PetBotStoreNavigationTarget =
  | 'resumen'
  | 'tienda'
  | 'catalogo'
  | 'inventario'
  | 'servicios'
  | 'pedidos'
  | 'logistica'
  | 'ventas'
  | 'market'
  | 'verificacion';

export type PetBotNavigationTarget = 'pasaporte' | 'timeline' | 'reservas' | 'tratamientos' | 'chat' | 'market';

export const PETBOT_WELCOME_BY_LANG: Record<PetBotLanguage, string> = {
  es: '¡Hola! Soy PetBot IA, tu asistente contextual de Zoovio Pet. Con tu autorización puedo leer el historial de tu mascota para responder dudas específicas, explicar tratamientos y recordar controles. También diferencio orientación general, señales de alarma y urgencias inmediatas.',
  en: 'Hello! I am PetBot AI, your contextual Zoovio Pet assistant. With your authorization I can review your pet’s record to answer specific questions, explain treatments, and remind you about checkups. I also clearly distinguish general guidance, warning signs, and emergencies.',
  pt: 'Olá! Sou o PetBot IA, seu assistente contextual do Zoovio Pet. Com sua autorização posso consultar o histórico do seu pet para explicar tratamentos, lembrar controles e diferenciar orientação geral, sinais de alerta e emergências.',
  fr: 'Bonjour ! Je suis PetBot IA, votre assistant contextuel Zoovio Pet. Avec votre autorisation, je peux consulter le dossier de votre animal pour expliquer ses traitements, rappeler ses contrôles et distinguer conseils généraux, signes d’alerte et urgences.',
};

function cleanGreetingName(raw?: string): string {
  const cleaned = String(raw || '').replace(/\s+/g, ' ').trim();
  if (!cleaned) return '';
  return cleaned.slice(0, 60);
}

function firstNameOnly(raw?: string): string {
  const cleaned = cleanGreetingName(raw);
  if (!cleaned) return '';
  const withoutEmail = cleaned.includes('@') ? cleaned.split('@')[0] : cleaned;
  const part = withoutEmail.split(/\s+/)[0] || '';
  return part.replace(/[.,;:!?]+$/, '');
}

export interface PersonalizedGreetingInput {
  roleMode: PetBotRoleMode;
  language: PetBotLanguage;
  context?: PetBotContextPayload | null;
  userDisplayName?: string;
  historyAuthorized?: boolean;
  assistantMode?: PetBotAssistantMode;
}

export function formatPetListLabel(names: readonly string[], language: PetBotLanguage = 'es'): string {
  const cleaned = names.map((n) => cleanGreetingName(n)).filter(Boolean);
  if (cleaned.length === 0) return '';
  if (cleaned.length === 1) return cleaned[0];
  const conj = language === 'en' ? 'and' : language === 'pt' ? 'e' : language === 'fr' ? 'et' : 'y';
  if (cleaned.length === 2) return `${cleaned[0]} ${conj} ${cleaned[1]}`;
  return `${cleaned.slice(0, -1).join(', ')} ${conj} ${cleaned[cleaned.length - 1]}`;
}

export function buildPersonalizedPetBotGreeting({
  roleMode,
  language,
  context,
  userDisplayName,
  historyAuthorized,
  assistantMode,
}: PersonalizedGreetingInput): string {
  const canReadHistory = historyAuthorized ?? context?.historyAuthorized ?? false;
  const resolvedOwnerName = firstNameOnly(userDisplayName || context?.userDisplayName);
  const resolvedMode: PetBotAssistantMode = assistantMode || context?.assistantMode || 'general';
  const selectedPetsList =
    Array.isArray(context?.selectedPets) && context.selectedPets.length > 0
      ? context.selectedPets.filter((p): p is PetBotPetContext => Boolean(p?.name))
      : context?.activePet?.name
      ? [context.activePet]
      : [];
  const selectedNamesLabel = formatPetListLabel(
    selectedPetsList.map((p) => p.name),
    language
  );

  if (roleMode === 'store') {
    const store = context?.storeContext;
    const storeName = cleanGreetingName(store?.commercialName || userDisplayName);
    const productsCount = Number(store?.productsCount || 0);
    const lowStock = Number(store?.lowStockCount || 0);
    const outOfStock = Number(store?.outOfStockCount || 0);
    const pendingOrders = Number(store?.pendingOrdersCount || 0);
    const unshipped = Number(store?.unshippedOrdersCount || 0);
    const pendingApproval = Number(store?.pendingApprovalCount || 0);

    if (language === 'en') {
      const hello = storeName ? `Hello, ${storeName}!` : 'Hello!';
      const stats = [
        productsCount > 0 ? `${productsCount} product(s)` : '',
        outOfStock > 0 ? `${outOfStock} out of stock` : '',
        lowStock > 0 ? `${lowStock} low stock` : '',
        pendingOrders > 0 ? `${pendingOrders} pending order(s)` : '',
        unshipped > 0 ? `${unshipped} awaiting dispatch` : '',
      ].filter(Boolean);
      const statsLine = stats.length > 0 ? ` Live snapshot: ${stats.join(', ')}.` : '';
      return `${hello} I'm PetBot AI, your unified assistant for managing products, inventory, orders, customer care, and sales reports in Zoovio Market.${statsLine}`;
    }

    const hello = storeName ? `¡Hola, ${storeName}!` : '¡Hola!';
    const stats = [
      productsCount > 0 ? `${productsCount} producto(s)` : '',
      outOfStock > 0 ? `${outOfStock} agotado(s)` : '',
      lowStock > 0 ? `${lowStock} con stock bajo` : '',
      pendingApproval > 0 ? `${pendingApproval} pendiente(s) de aprobación` : '',
      pendingOrders > 0 ? `${pendingOrders} pedido(s) pendiente(s)` : '',
      unshipped > 0 ? `${unshipped} sin despachar` : '',
    ].filter(Boolean);
    const statsLine = stats.length > 0 ? ` Ahora mismo tienes: ${stats.join(', ')}.` : '';
    return `${hello} Soy PetBot IA, tu asistente único para gestionar tu tienda en Zoovio Market: borradores de productos, catálogo, inventario, pedidos, envíos, atención a compradores y reportes de ventas.${statsLine} ¿Qué gestión quieres ejecutar?`;
  }

  if (resolvedMode === 'shopping') {
    const shop = context?.shoppingContext;
    const petName = selectedPetsList.length > 1 ? selectedNamesLabel : cleanGreetingName(context?.activePet?.name);
    const petSpecies = selectedPetsList.length === 1 ? cleanGreetingName(context?.activePet?.species) : '';
    const storesCount = Number(shop?.totalStores || 0);
    const availCount = Number(shop?.availableItemsCount || 0);
    const outCount = Number(shop?.outOfStockItemsCount || 0);
    const remindersDue = Number(shop?.dueRemindersCount || 0);

    if (language === 'en') {
      const hello = resolvedOwnerName ? `Hello, ${resolvedOwnerName}!` : 'Hello!';
      const petPart = petName ? ` for ${petName}${petSpecies ? ` (${petSpecies})` : ''}` : '';
      const inv = storesCount > 0 ? ` I see ${storesCount} partner store(s) and ${availCount} available item(s)${outCount > 0 ? ` (${outCount} currently out of stock)` : ''}.` : '';
      return `${hello} I'm PetBot AI, your unified Zoovio assistant${petPart} — ready to help with Zoovio Market, your cart and orders, as well as pet health and pending tasks.${inv}`;
    }
    if (language === 'pt') {
      const hello = resolvedOwnerName ? `Olá, ${resolvedOwnerName}!` : 'Olá!';
      const petPart = petName ? ` para ${petName}${petSpecies ? ` (${petSpecies})` : ''}` : '';
      const inv = storesCount > 0 ? ` Conheço ${storesCount} loja(s) parceira(s) e ${availCount} item(ns) disponível(is)${outCount > 0 ? ` (${outCount} esgotado(s) no momento)` : ''}.` : '';
      return `${hello} Sou o PetBot IA, seu assistente único no Zoovio${petPart} — pronto para compras no Zoovio Market, pedidos e saúde dos seus pets.${inv}`;
    }
    if (language === 'fr') {
      const hello = resolvedOwnerName ? `Bonjour ${resolvedOwnerName} !` : 'Bonjour !';
      const petPart = petName ? ` pour ${petName}${petSpecies ? ` (${petSpecies})` : ''}` : '';
      const inv = storesCount > 0 ? ` Je connais ${storesCount} boutique(s) partenaire(s) et ${availCount} article(s) disponible(s)${outCount > 0 ? ` (${outCount} en rupture)` : ''}.` : '';
      return `${hello} Je suis PetBot IA, votre assistant unique sur Zoovio${petPart} — prêt pour vos achats sur Zoovio Market, vos commandes et le suivi santé.${inv}`;
    }

    const hello = resolvedOwnerName ? `¡Hola, ${resolvedOwnerName}!` : '¡Hola!';
    const petPart = petName ? ` para ${petName}${petSpecies ? ` (${petSpecies})` : ''}` : '';
    const invParts: string[] = [];
    if (storesCount > 0) invParts.push(`${storesCount} tiendas y aliados`);
    if (availCount > 0) invParts.push(`${availCount} opciones disponibles`);
    if (outCount > 0) invParts.push(`${outCount} agotada(s) por ahora`);
    if (remindersDue > 0) invParts.push(`${remindersDue} recordatorio(s) de reposición`);
    const invLine = invParts.length > 0 ? ` Tengo a la vista ${invParts.join(', ')}.` : '';
    const healthLine = canReadHistory && petName
      ? ` Desde esta misma conversación sigo teniendo el perfil autorizado de ${petName}, tus citas y tus pendientes.`
      : ' Desde esta misma conversación también puedo orientarte sobre salud, citas y tus pendientes.';
    return `${hello} Soy PetBot IA, tu asistente único en todo Zoovio${petPart}.${invLine}${healthLine} ¿Qué necesitas hoy?`;
  }

  if (roleMode === 'vet') {
    const clinic = context?.vetClinic;
    const vetName = cleanGreetingName(clinic?.vetName || userDisplayName || context?.userDisplayName);
    const clinicName = cleanGreetingName(clinic?.name);
    const specialty = cleanGreetingName(clinic?.specialty);
    const city = cleanGreetingName(clinic?.city);
    const appointmentsCount = Number(clinic?.appointmentsCount || 0);
    const packetsCount = Number(clinic?.packetsCount || 0);
    const threadsCount = Number(clinic?.threadsCount || 0);

    const hasCounts = appointmentsCount > 0 || packetsCount > 0 || threadsCount > 0;

    if (language === 'en') {
      const hello = vetName ? `Hello, ${vetName}!` : clinicName ? `Hello, ${clinicName} team!` : 'Hello!';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` I'm PetBot AI, your clinical copilot for ${clinicBits}.`
        : " I'm PetBot AI, your clinical copilot at Zoovio Pet.";
      const statsLine = hasCounts
        ? ` Right now I see ${appointmentsCount} appointment(s), ${packetsCount} shared packet(s), and ${threadsCount} active thread(s) in your workspace.`
        : ' I can help summarize authorized packets, draft SOAP notes for your review, and flag missing clinical fields.';
      return `${hello}${contextLine}${statsLine}`;
    }

    if (language === 'pt') {
      const hello = vetName ? `Olá, ${vetName}!` : clinicName ? `Olá, equipe ${clinicName}!` : 'Olá!';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` Sou o PetBot IA, seu copiloto clínico em ${clinicBits}.`
        : ' Sou o PetBot IA, seu copiloto clínico no Zoovio Pet.';
      const statsLine = hasCounts
        ? ` No momento vejo ${appointmentsCount} agendamento(s), ${packetsCount} ficha(s) compartilhada(s) e ${threadsCount} conversa(s) ativa(s).`
        : ' Posso ajudar a resumir fichas autorizadas, estruturar notas SOAP e destacar dados clínicos pendentes.';
      return `${hello}${contextLine}${statsLine}`;
    }

    if (language === 'fr') {
      const hello = vetName ? `Bonjour ${vetName} !` : clinicName ? `Bonjour l’équipe ${clinicName} !` : 'Bonjour !';
      const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
      const contextLine = clinicBits
        ? ` Je suis PetBot IA, votre copilote clinique pour ${clinicBits}.`
        : ' Je suis PetBot IA, votre copilote clinique sur Zoovio Pet.';
      const statsLine = hasCounts
        ? ` Je vois actuellement ${appointmentsCount} rendez-vous, ${packetsCount} dossier(s) partagé(s) et ${threadsCount} échange(s) actif(s).`
        : ' Je peux résumer les dossiers autorisés, structurer des notes SOAP et signaler les champs manquants.';
      return `${hello}${contextLine}${statsLine}`;
    }

    const hello = vetName
      ? `¡Hola, ${vetName}!`
      : clinicName
        ? `¡Hola, equipo de ${clinicName}!`
        : '¡Hola!';
    const clinicBits = [clinicName, specialty, city].filter(Boolean).join(' · ');
    const contextLine = clinicBits
      ? ` Soy PetBot IA, tu copiloto clínico en ${clinicBits}.`
      : ' Soy PetBot IA, tu copiloto clínico en Zoovio Pet.';
    const statsLine = hasCounts
      ? ` Actualmente tienes ${appointmentsCount} cita(s), ${packetsCount} ficha(s) clínica(s) compartida(s) y ${threadsCount} conversación(es) activa(s).`
      : ' Puedo ayudarte a resumir fichas autorizadas, estructurar borradores SOAP para tu revisión y detectar campos clínicos faltantes.';
    return `${hello}${contextLine}${statsLine}`;
  }

  const isMultiPet = selectedPetsList.length > 1;
  const pet = context?.activePet;
  const petName = isMultiPet ? selectedNamesLabel : cleanGreetingName(pet?.name);
  const petSpecies = cleanGreetingName(pet?.species);
  const petBreed = cleanGreetingName(pet?.breed);
  const vaccineAlerts = isMultiPet
    ? selectedPetsList.flatMap((p) => (Array.isArray(p.vaccineAlerts) ? p.vaccineAlerts.filter(Boolean) : []))
    : Array.isArray(pet?.vaccineAlerts)
    ? pet.vaccineAlerts.filter(Boolean)
    : [];
  const activeMeds = Array.isArray(context?.activeMedications) ? context.activeMedications.filter(Boolean) : [];
  const upcomingAppts = Array.isArray(context?.upcomingAppointments) ? context.upcomingAppointments.filter(Boolean) : [];
  const nextAppt = upcomingAppts[0];
  const petDesc = isMultiPet ? `${selectedPetsList.length} mascotas seleccionadas` : [petSpecies, petBreed].filter(Boolean).join(' · ');

  if (language === 'en') {
    const hello = resolvedOwnerName ? `Hello, ${resolvedOwnerName}!` : 'Hello!';
    const intro = petName
      ? ` I'm PetBot AI, here to help you with ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : " I'm PetBot AI, your Zoovio Pet assistant.";
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Enable history access if you'd like me to explain treatments, check upcoming vaccines, and personalize checkup reminders.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} vaccine alert(s)`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} active treatment(s)`);
    if (nextAppt?.date) highlights.push(`next appointment on ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` I have ${petName}'s record ready: ${highlights.join(', ')}.`
      : ` I have ${petName}'s authorized record ready to answer questions and track checkups.`;
    return `${hello}${intro}${summary} I can also recommend products across Zoovio Market stores.`;
  }

  if (language === 'pt') {
    const hello = resolvedOwnerName ? `Olá, ${resolvedOwnerName}!` : 'Olá!';
    const intro = petName
      ? ` Sou o PetBot IA, pronto para ajudar você com ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : ' Sou o PetBot IA, seu assistente no Zoovio Pet.';
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Com sua autorização posso consultar o histórico para explicar tratamentos, revisar vacinas e lembrar controles.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} alerta(s) de vacina`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} tratamento(s) ativo(s)`);
    if (nextAppt?.date) highlights.push(`próxima consulta em ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` Já estou com o histórico autorizado de ${petName}: ${highlights.join(', ')}.`
      : ` Estou com o histórico autorizado de ${petName} pronto para tirar dúvidas e acompanhar controles.`;
    return `${hello}${intro}${summary}`;
  }

  if (language === 'fr') {
    const hello = resolvedOwnerName ? `Bonjour ${resolvedOwnerName} !` : 'Bonjour !';
    const intro = petName
      ? ` Je suis PetBot IA, prêt à vous accompagner pour ${petName}${petDesc ? ` (${petDesc})` : ''}.`
      : ' Je suis PetBot IA, votre assistant Zoovio Pet.';
    if (!canReadHistory || !petName) {
      return `${hello}${intro} Avec votre autorisation, je peux consulter son dossier pour expliquer ses traitements et suivre ses contrôles.`;
    }
    const highlights: string[] = [];
    if (vaccineAlerts.length > 0) highlights.push(`${vaccineAlerts.length} alerte(s) vaccinale(s)`);
    if (activeMeds.length > 0) highlights.push(`${activeMeds.length} traitement(s) actif(s)`);
    if (nextAppt?.date) highlights.push(`prochain rendez-vous le ${nextAppt.date}`);
    const summary = highlights.length > 0
      ? ` J’ai chargé le dossier autorisé de ${petName} : ${highlights.join(', ')}.`
      : ` Le dossier autorisé de ${petName} est prêt pour répondre à vos questions.`;
    return `${hello}${intro}${summary}`;
  }

  const hello = resolvedOwnerName ? `¡Hola, ${resolvedOwnerName}!` : '¡Hola!';
  const intro = petName
    ? ` Soy PetBot IA y estoy listo para ayudarte con ${petName}${petDesc ? ` (${petDesc})` : ''}.`
    : ' Soy PetBot IA, tu asistente contextual de Zoovio Pet.';
  if (!canReadHistory || !petName) {
    return `${hello}${intro} Activa la autorización de historial si quieres que explique tratamientos, revise vacunas pendientes y personalice los recordatorios de control.`;
  }
  const highlights: string[] = [];
  if (vaccineAlerts.length > 0) {
    highlights.push(`${vaccineAlerts.length} alerta(s) de vacunación`);
  }
  if (activeMeds.length > 0) {
    highlights.push(`${activeMeds.length} tratamiento(s) activo(s)`);
  }
  if (nextAppt?.date) {
    highlights.push(`próxima cita el ${nextAppt.date}${nextAppt.clinicName ? ` en ${nextAppt.clinicName}` : ''}`);
  }
  const summary = highlights.length > 0
    ? ` Con el historial autorizado de ${petName} tengo a la vista: ${highlights.join(', ')}.`
    : ` Tengo listo el historial autorizado de ${petName} para explicar tratamientos, revisar controles y orientarte con claridad.`;
  const marketHint = ' También conozco las tiendas y catálogos disponibles de Zoovio Market por si necesitas recomendaciones de compra.';
  return `${hello}${intro}${summary}${marketHint} ¿Qué deseas consultar?`;
}

export const PETBOT_LANGUAGE_OPTIONS: Array<{ value: PetBotLanguage; label: string }> = [
  { value: 'es', label: 'ES' },
  { value: 'en', label: 'EN' },
  { value: 'pt', label: 'PT' },
  { value: 'fr', label: 'FR' },
];

export interface PetBotQuickPrompt {
  id: string;
  label: string;
  prompt: string;
}

export function getPetBotQuickPrompts(
  roleMode: PetBotRoleMode,
  language: PetBotLanguage,
  activePetName?: string,
  assistantMode: PetBotAssistantMode = 'general',
  selectedPetNames?: string[]
): PetBotQuickPrompt[] {
  const multiLabel =
    Array.isArray(selectedPetNames) && selectedPetNames.length > 1
      ? formatPetListLabel(selectedPetNames, language)
      : '';
  const pet = multiLabel || activePetName || 'mi mascota';

  if (roleMode === 'store') {
    if (language === 'en') {
      return [
        {
          id: 'store-pending-orders',
          label: 'Pending orders',
          prompt: 'Show me all pending orders and which ones have not been dispatched yet.',
        },
        {
          id: 'store-stock',
          label: 'Out-of-stock & low stock',
          prompt: 'Which products in my store are out of stock or running low?',
        },
        {
          id: 'store-copy',
          label: 'Improve product copy',
          prompt: 'Help me improve the descriptions and presentation of my current catalog products.',
        },
        {
          id: 'store-sales',
          label: 'Sales summary report',
          prompt: 'Prepare a commercial summary of my store sales, average ticket, pending approvals, and priority admin tasks.',
        },
        {
          id: 'store-support',
          label: 'Buyer replies & returns',
          prompt: 'Prepare clear, friendly reply templates for buyer inquiries, shipping follow-ups, and return requests.',
        },
      ];
    }
    return [
      {
        id: 'store-pending-orders',
        label: 'Pedidos pendientes',
        prompt: 'Muéstrame los pedidos que tengo pendientes y cuáles todavía no se han despachado.',
      },
      {
        id: 'store-stock',
        label: 'Productos agotados o bajo stock',
        prompt: '¿Qué productos están agotados o con bajo inventario en mi tienda?',
      },
      {
        id: 'store-copy',
        label: 'Mejorar descripciones',
        prompt: 'Ayúdame a mejorar la descripción y presentación comercial de mis productos actuales del catálogo.',
      },
      {
        id: 'store-sales',
        label: 'Resumen de ventas',
        prompt: 'Prepara un resumen ejecutivo de las ventas, ticket promedio, aprobaciones pendientes y tareas administrativas de mi tienda.',
      },
      {
        id: 'store-support',
        label: 'Respuestas a compradores',
        prompt: 'Prepara respuestas personalizadas para clientes esperando información sobre pedidos, envíos o devoluciones.',
      },
    ];
  }

  if (assistantMode === 'shopping') {
    if (language === 'en') {
      return [
        {
          id: 'shop-reco',
          label: `Best picks for ${pet}`,
          prompt: `Recommend available products and stores in Zoovio Market suited for ${pet}'s age, species, and size.`,
        },
        {
          id: 'shop-compare',
          label: 'Compare options & prices',
          prompt: `Compare available products, prices, and sellers in Zoovio Market for ${pet}.`,
        },
        {
          id: 'shop-orders',
          label: 'Where is my latest order?',
          prompt: 'Where is my latest order, shipping status, and any pending return requests?',
        },
        {
          id: 'shop-pending',
          label: 'Pending appointments & purchases',
          prompt: 'Show me everything I have pending across my pet appointments, vaccines, and Zoovio Market orders.',
        },
      ];
    }
    return [
      {
        id: 'shop-reco',
        label: `Recomendados para ${pet}`,
        prompt: `Recomiéndame productos y tiendas disponibles en Zoovio Market según la especie, edad y tamaño de ${pet}.`,
      },
      {
        id: 'shop-compare',
        label: 'Comparar precios y tiendas',
        prompt: `Compara productos disponibles, precios en COP y vendedores en Zoovio Market para ${pet}.`,
      },
      {
        id: 'shop-orders',
        label: '¿Dónde está mi último pedido?',
        prompt: '¿Cuál es el estado de mi último pedido, envío, seguimiento o devoluciones en Zoovio Market?',
      },
      {
        id: 'shop-pending',
        label: 'Pendientes: citas y compras',
        prompt: 'Muéstrame qué tengo pendiente entre mis citas, vacunas, recordatorios y compras en Zoovio Market.',
      },
    ];
  }

  if (roleMode === 'vet') {
    if (language === 'en') {
      return [
        {
          id: 'vet-summary',
          label: 'Summarize shared packets',
          prompt: 'Summarize the shared clinical packets in my clinic and list any missing clinical fields.',
        },
        {
          id: 'vet-soap',
          label: 'Structure SOAP note',
          prompt: 'Draft an organized SOAP clinical consultation template and post-visit report for veterinary review.',
        },
        {
          id: 'vet-agenda',
          label: 'Review agenda & requests',
          prompt: 'Review my upcoming clinic appointments, owner requests, and highlight patients with critical alerts or allergies.',
        },
        {
          id: 'vet-admin',
          label: 'Activity report & pending tasks',
          prompt: 'Prepare a clinic activity summary, pending administrative tasks, and client follow-up message drafts for review.',
        },
        {
          id: 'vet-wsava',
          label: 'WSAVA guidelines check',
          prompt: 'Summarize current WSAVA core vaccination interval recommendations for dogs and cats.',
        },
      ];
    }
    return [
      {
        id: 'vet-summary',
        label: 'Resumir fichas recibidas',
        prompt: 'Resume las fichas clínicas compartidas de esta clínica y señala qué campos clínicos faltan por completar.',
      },
      {
        id: 'vet-soap',
        label: 'Organizar nota SOAP',
        prompt: 'Genera un borrador estructurado de nota clínica SOAP, documento veterinario y resumen post-consulta para validar en consulta.',
      },
      {
        id: 'vet-agenda',
        label: 'Agenda y solicitudes',
        prompt: 'Analiza las próximas citas y solicitudes de propietarios e identifica pacientes con alergias o seguimientos prioritarios.',
      },
      {
        id: 'vet-admin',
        label: 'Indicadores y tareas pendientes',
        prompt: 'Prepara un resumen de actividad de la clínica, tareas administrativas pendientes y borradores de comunicación para propietarios.',
      },
      {
        id: 'vet-wsava',
        label: 'Guías WSAVA / AAHA',
        prompt: 'Resume recomendaciones vigentes de WSAVA sobre vacunación esencial en perros y gatos.',
      },
    ];
  }

  if (language === 'en') {
    return [
      {
        id: 'owner-pending',
        label: 'Pending appointments & orders',
        prompt: 'Show me everything I have pending across my pet appointments, vaccines, treatments, and Zoovio Market orders.',
      },
      {
        id: 'owner-controls',
        label: 'Next vaccine & checkup',
        prompt: `When is ${pet}'s next vaccine, control, or treatment follow-up according to the authorized record?`,
      },
      {
        id: 'owner-market',
        label: `Buy & compare for ${pet}`,
        prompt: `I need to buy products for ${pet}. Recommend and compare available stores, prices, and stock in Zoovio Market.`,
      },
      {
        id: 'owner-orders',
        label: 'Track my latest order',
        prompt: 'Where is my latest Zoovio Market order and how can I contact the store?',
      },
      {
        id: 'owner-redflags',
        label: 'Emergency warning signs',
        prompt: 'What veterinary warning signs require going immediately to an emergency clinic?',
      },
    ];
  }

  return [
    {
      id: 'owner-pending',
      label: 'Pendientes: citas y compras',
      prompt: 'Muéstrame qué tengo pendiente entre mis citas, vacunas, recordatorios y compras en Zoovio Market.',
    },
    {
      id: 'owner-controls',
      label: `Próxima vacuna de ${pet}`,
      prompt: `¿Cuándo le toca la próxima vacuna, control o seguimiento de tratamientos a ${pet} según el historial autorizado?`,
    },
    {
      id: 'owner-market',
      label: `Comprar en Zoovio Market`,
      prompt: `Necesito comprar productos para ${pet}. Recomiéndame y compara tiendas, precios en COP y disponibilidad en Zoovio Market.`,
    },
    {
      id: 'owner-orders',
      label: '¿Dónde está mi último pedido?',
      prompt: '¿Dónde está mi último pedido, estado de envío o devolución en Zoovio Market?',
    },
    {
      id: 'owner-history',
      label: `Historial de ${pet}`,
      prompt: `Resume el historial clínico de ${pet}, alergias registradas y prepara preguntas clave para mi próxima consulta veterinaria.`,
    },
    {
      id: 'owner-redflags',
      label: '¿Cuándo es urgencia?',
      prompt: 'Diferencia entre síntomas que permiten orientación general, señales de alarma para consulta pronta y emergencias veterinarias inmediatas.',
    },
    {
      id: 'owner-lost-network',
      label: 'Red de mascotas extraviadas',
      prompt: 'Guíame paso a paso con la red de mascotas extraviadas de Zoovio: publicar una alerta, consultar alertas por zona, reportar un avistamiento o una mascota encontrada. Pídeme confirmación antes de publicar o compartir mi contacto.',
    },
  ];
}

export function isSafeHttpUrl(uri: string): boolean {
  try {
    const parsed = new URL(uri);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
