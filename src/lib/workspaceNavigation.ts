export type OwnerWorkspaceTab =
  | 'inicio'
  | 'pasaporte'
  | 'reservas'
  | 'tratamientos'
  | 'chat';

export type ExpedienteViewMode = 'records' | 'timeline';

export type OwnerNavigationTarget = OwnerWorkspaceTab | 'timeline';

export interface WorkspaceNavigationState {
  activeTab: OwnerWorkspaceTab;
  visitedTabs: OwnerWorkspaceTab[];
  expedienteView: ExpedienteViewMode;
  visitedExpedienteViews: ExpedienteViewMode[];
}

export type WorkspaceNavigationAction =
  | { type: 'SELECT_OWNER_TAB'; target: OwnerNavigationTarget }
  | { type: 'SELECT_EXPEDIENTE_VIEW'; view: ExpedienteViewMode }
  | { type: 'RESET_NAVIGATION' };

export function createInitialWorkspaceNavState(): WorkspaceNavigationState {
  return {
    activeTab: 'inicio',
    visitedTabs: ['inicio'],
    expedienteView: 'records',
    visitedExpedienteViews: ['records'],
  };
}

export function workspaceNavigationReducer(
  state: WorkspaceNavigationState,
  action: WorkspaceNavigationAction
): WorkspaceNavigationState {
  switch (action.type) {
    case 'SELECT_OWNER_TAB': {
      const nextTab: OwnerWorkspaceTab =
        action.target === 'timeline' ? 'inicio' : action.target;
      const nextExpView: ExpedienteViewMode =
        action.target === 'timeline' ? 'timeline' : state.expedienteView;

      const tabAlreadyActive = state.activeTab === nextTab;
      const tabAlreadyVisited = state.visitedTabs.includes(nextTab);
      const expViewAlreadyActive = state.expedienteView === nextExpView;
      const expViewAlreadyVisited = state.visitedExpedienteViews.includes(nextExpView);

      if (
        tabAlreadyActive &&
        tabAlreadyVisited &&
        expViewAlreadyActive &&
        expViewAlreadyVisited
      ) {
        return state;
      }

      return {
        activeTab: nextTab,
        visitedTabs: tabAlreadyVisited ? state.visitedTabs : [...state.visitedTabs, nextTab],
        expedienteView: nextExpView,
        visitedExpedienteViews: expViewAlreadyVisited
          ? state.visitedExpedienteViews
          : [...state.visitedExpedienteViews, nextExpView],
      };
    }

    case 'SELECT_EXPEDIENTE_VIEW': {
      const viewAlreadyActive = state.expedienteView === action.view;
      const viewAlreadyVisited = state.visitedExpedienteViews.includes(action.view);
      if (viewAlreadyActive && viewAlreadyVisited) {
        return state;
      }

      return {
        ...state,
        expedienteView: action.view,
        visitedExpedienteViews: viewAlreadyVisited
          ? state.visitedExpedienteViews
          : [...state.visitedExpedienteViews, action.view],
      };
    }

    case 'RESET_NAVIGATION':
      return createInitialWorkspaceNavState();
  }
}

export type ZoovioPetNavGroupId =
  | 'general'
  | 'salud'
  | 'bienestar'
  | 'coordinacion'
  | 'documentacion';

export type ZoovioPetSectionId =
  | 'resumen'
  | 'mascotas'
  | 'expediente'
  | 'prevencion'
  | 'tratamientos'
  | 'nutricion'
  | 'peso_bienestar'
  | 'calendario'
  | 'reservas_chat'
  | 'extraviada'
  | 'pasaporte'
  | 'documentos_seguros';

export interface ZoovioPetNavSectionMeta {
  id: ZoovioPetSectionId;
  groupId: ZoovioPetNavGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ZoovioPetNavGroupMeta {
  id: ZoovioPetNavGroupId;
  label: string;
  items: ZoovioPetNavSectionMeta[];
}

export const ZOOVIO_PET_NAV_GROUPS: ZoovioPetNavGroupMeta[] = [
  {
    id: 'general',
    label: 'General',
    items: [
      {
        id: 'resumen',
        groupId: 'general',
        label: 'Inicio',
        shortLabel: 'Inicio',
        description: 'Prioridades del día, alertas activas, pendientes y acceso rápido.',
      },
      {
        id: 'mascotas',
        groupId: 'general',
        label: 'Mis mascotas',
        shortLabel: 'Mis mascotas',
        description: 'Perfiles de tus mascotas, su identificación y quién puede cuidarlas.',
      },
    ],
  },
  {
    id: 'salud',
    label: 'Salud',
    items: [
      {
        id: 'expediente',
        groupId: 'salud',
        label: 'Historial de salud',
        shortLabel: 'Historial',
        description: 'Todo el historial de salud de tu mascota en un solo lugar.',
      },
      {
        id: 'prevencion',
        groupId: 'salud',
        label: 'Vacunas y desparasitación',
        shortLabel: 'Vacunas',
        description: 'Esquema clínico de vacunación, desparasitaciones y refuerzos.',
      },
      {
        id: 'tratamientos',
        groupId: 'salud',
        label: 'Tratamientos y dosis',
        shortLabel: 'Tratamientos',
        description: 'Planes prescritos, adherencia diaria en casa y chat con clínica.',
      },
    ],
  },
  {
    id: 'bienestar',
    label: 'Bienestar',
    items: [
      {
        id: 'nutricion',
        groupId: 'bienestar',
        label: 'Alimentación y dieta',
        shortLabel: 'Nutrición',
        description: 'Plan nutricional, raciones diarias, hidratación y restricciones.',
      },
      {
        id: 'peso_bienestar',
        groupId: 'bienestar',
        label: 'Peso y diario de bienestar',
        shortLabel: 'Peso y diario',
        description: 'Comparativa peso veterinario vs. casa, hábitos, apetito y síntomas.',
      },
    ],
  },
  {
    id: 'coordinacion',
    label: 'Coordinación',
    items: [
      {
        id: 'calendario',
        groupId: 'coordinacion',
        label: 'Calendario y alertas',
        shortLabel: 'Calendario',
        description: 'Agenda unificada día/semana/mes, recordatorios y centro de avisos.',
      },
      {
        id: 'reservas_chat',
        groupId: 'coordinacion',
        label: 'Citas y chat veterinario',
        shortLabel: 'Citas y chat',
        description: 'Reservas en clínicas cercanas, mapa y mensajería directa.',
      },
      {
        id: 'extraviada',
        groupId: 'coordinacion',
        label: 'Extraviada y emergencias',
        shortLabel: 'Emergencias',
        description: 'Reporte público seguro de extravío, avistamientos y clínicas cercanas.',
      },
    ],
  },
  {
    id: 'documentacion',
    label: 'Documentación',
    items: [
      {
        id: 'pasaporte',
        groupId: 'documentacion',
        label: 'Identificación QR',
        shortLabel: 'Identificación QR',
        description: 'Carnet digital PP-CO, visibilidad pública del QR y exportación PDF.',
      },
      {
        id: 'documentos_seguros',
        groupId: 'documentacion',
        label: 'Documentos y privacidad',
        shortLabel: 'Documentos y privacidad',
        description: 'Archivos hasta 5 MB, pólizas, consentimientos y portabilidad JSON.',
      },
    ],
  },
];

export function mapOwnerTabToDefaultSection(
  tab: OwnerWorkspaceTab,
  expedienteView?: ExpedienteViewMode
): ZoovioPetSectionId {
  switch (tab) {
    case 'inicio':
      return expedienteView === 'timeline' ? 'expediente' : 'resumen';
    case 'pasaporte':
      return 'pasaporte';
    case 'reservas':
    case 'chat':
      return 'reservas_chat';
    case 'tratamientos':
      return 'tratamientos';
  }
}

export function mapSectionToOwnerTab(section: ZoovioPetSectionId): OwnerWorkspaceTab {
  switch (section) {
    case 'pasaporte':
      return 'pasaporte';
    case 'tratamientos':
      return 'tratamientos';
    case 'reservas_chat':
      return 'reservas';
    default:
      return 'inicio';
  }
}

export type ZoovioVetNavGroupId =
  | 'general'
  | 'atencion_clinica'
  | 'servicios_especializados'
  | 'coordinacion'
  | 'gestion_profesional';

export type ZoovioVetSectionId =
  | 'dashboard'
  | 'pacientes'
  | 'agenda'
  | 'triaje'
  | 'consultas'
  | 'historia'
  | 'diagnosticos'
  | 'vacunacion'
  | 'prescripciones'
  | 'laboratorio'
  | 'imagenologia'
  | 'hospitalizacion'
  | 'cirugias'
  | 'odontograma'
  | 'consentimientos'
  | 'mensajes'
  | 'seguimientos'
  | 'equipo_sedes'
  | 'reportes_auditoria';

export interface ZoovioVetNavSectionMeta {
  id: ZoovioVetSectionId;
  groupId: ZoovioVetNavGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ZoovioVetNavGroupMeta {
  id: ZoovioVetNavGroupId;
  label: string;
  items: ZoovioVetNavSectionMeta[];
}

export const ZOOVIO_VET_NAV_GROUPS: ZoovioVetNavGroupMeta[] = [
  {
    id: 'general',
    label: 'General',
    items: [
      {
        id: 'dashboard',
        groupId: 'general',
        label: 'Hoy en la clínica',
        shortLabel: 'Hoy',
        description: 'Pacientes de hoy, sala de espera y siguiente acción.',
      },
      {
        id: 'pacientes',
        groupId: 'general',
        label: 'Pacientes',
        shortLabel: 'Pacientes',
        description: 'Busca un paciente o registra uno nuevo.',
      },
    ],
  },
  {
    id: 'atencion_clinica',
    label: 'Atención clínica',
    items: [
      {
        id: 'agenda',
        groupId: 'atencion_clinica',
        label: 'Agenda',
        shortLabel: 'Agenda',
        description: 'Vista día/semana/mes, bloqueos, lista de espera y control de solapamientos.',
      },
      {
        id: 'triaje',
        groupId: 'atencion_clinica',
        label: 'Triaje veterinario',
        shortLabel: 'Triaje',
        description: 'Prioridad clínica, signos de ingreso, tiempos de espera y reevaluaciones.',
      },
      {
        id: 'consultas',
        groupId: 'atencion_clinica',
        label: 'Consultas y evolución',
        shortLabel: 'Consultas',
        description: 'Flujo borrador, en revisión y finalizado con prevención de duplicados.',
      },
      {
        id: 'historia',
        groupId: 'atencion_clinica',
        label: 'Historia clínica',
        shortLabel: 'Historia',
        description: 'Historial longitudinal Zoovio Health, vitales por especie y adendas.',
      },
      {
        id: 'diagnosticos',
        groupId: 'atencion_clinica',
        label: 'Diagnósticos y plan',
        shortLabel: 'Diagnósticos',
        description: 'Diagnósticos presuntivos/confirmados y plan de manejo al propietario.',
      },
      {
        id: 'vacunacion',
        groupId: 'atencion_clinica',
        label: 'Vacunación y desparasitación',
        shortLabel: 'Prevención',
        description: 'Esquemas clínicos, lotes, fabricantes y sincronización con Zoovio Pet.',
      },
      {
        id: 'prescripciones',
        groupId: 'atencion_clinica',
        label: 'Prescripciones y tratamientos',
        shortLabel: 'Fórmulas y dosis',
        description: 'Fórmulas veterinarias PDF, alerta de alergias y adherencia comparada.',
      },
    ],
  },
  {
    id: 'servicios_especializados',
    label: 'Servicios especializados',
    items: [
      {
        id: 'laboratorio',
        groupId: 'servicios_especializados',
        label: 'Laboratorio clínico',
        shortLabel: 'Laboratorio',
        description: 'Órdenes, muestras, resultados por especie y archivos externos.',
      },
      {
        id: 'imagenologia',
        groupId: 'servicios_especializados',
        label: 'Imagenología diagnóstica',
        shortLabel: 'Imagenología',
        description: 'Rx, ecografía, TAC/RM, informes radiológicos y adjuntos clínicos.',
      },
      {
        id: 'hospitalizacion',
        groupId: 'servicios_especializados',
        label: 'Hospitalización',
        shortLabel: 'Hospitalización',
        description: 'Camas/jaulas, fluidoterapia, turnos, Kardex con control anti-doble dosis y alta.',
      },
      {
        id: 'cirugias',
        groupId: 'servicios_especializados',
        label: 'Cirugías y pre/post-op',
        shortLabel: 'Cirugías',
        description: 'Checklist prequirúrgico, anestesia, protocolo operatorio y curaciones.',
      },
      {
        id: 'odontograma',
        groupId: 'servicios_especializados',
        label: 'Odontograma veterinario',
        shortLabel: 'Odontograma',
        description: 'Mapa dental interactivo perro/gato, hallazgos por pieza y PDF dental.',
      },
    ],
  },
  {
    id: 'coordinacion',
    label: 'Coordinación',
    items: [
      {
        id: 'consentimientos',
        groupId: 'coordinacion',
        label: 'Consentimientos y certificados',
        shortLabel: 'Documentos legales',
        description: 'Consentimientos informados digitales y certificados veterinarios PDF.',
      },
      {
        id: 'seguimientos',
        groupId: 'coordinacion',
        label: 'Mensajes y seguimiento',
        shortLabel: 'Mensajes',
        description: 'Conversaciones con propietarios, seguimientos y fichas antes de la consulta.',
      },
    ],
  },
  {
    id: 'gestion_profesional',
    label: 'Gestión profesional',
    items: [
      {
        id: 'equipo_sedes',
        groupId: 'gestion_profesional',
        label: 'Equipo, sedes y servicios',
        shortLabel: 'Equipo y sedes',
        description: 'Quién trabaja en la clínica, en qué sede y qué servicios ofrecen.',
      },
      {
        id: 'reportes_auditoria',
        groupId: 'gestion_profesional',
        label: 'Reportes',
        shortLabel: 'Reportes',
        description: 'Cómo va la clínica, con descarga en CSV o PDF.',
      },
    ],
  },
];

export type ZoovioStoreNavGroupId =
  | 'general'
  | 'catalogo'
  | 'operacion'
  | 'crecimiento';

export type ZoovioStoreSectionId =
  | 'resumen'
  | 'tienda'
  | 'catalogo'
  | 'servicios'
  | 'pedidos'
  | 'logistica'
  | 'ventas'
  | 'market';

export interface ZoovioStoreNavSectionMeta {
  id: ZoovioStoreSectionId;
  groupId: ZoovioStoreNavGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ZoovioStoreNavGroupMeta {
  id: ZoovioStoreNavGroupId;
  label: string;
  items: ZoovioStoreNavSectionMeta[];
}

export const ZOOVIO_STORE_NAV_GROUPS: ZoovioStoreNavGroupMeta[] = [
  {
    id: 'general',
    label: 'General',
    items: [
      {
        id: 'resumen',
        groupId: 'general',
        label: 'Resumen',
        shortLabel: 'Resumen',
        description: 'Estado de tu tienda, KPIs del día, alertas y accesos rápidos.',
      },
      {
        id: 'tienda',
        groupId: 'general',
        label: 'Mi tienda',
        shortLabel: 'Mi tienda',
        description: 'Identidad comercial, contacto, ubicación, NIT y especies atendidas.',
      },
    ],
  },
  {
    id: 'catalogo',
    label: 'Catálogo',
    items: [
      {
        id: 'catalogo',
        groupId: 'catalogo',
        label: 'Productos e inventario',
        shortLabel: 'Productos',
        description: 'Alta, edición, precios, existencias y estado de publicación.',
      },
      {
        id: 'servicios',
        groupId: 'catalogo',
        label: 'Servicios de la tienda',
        shortLabel: 'Servicios',
        description: 'Baño, peluquería, guardería u otros servicios no veterinarios.',
      },
    ],
  },
  {
    id: 'operacion',
    label: 'Operación',
    items: [
      {
        id: 'pedidos',
        groupId: 'operacion',
        label: 'Pedidos y despachos',
        shortLabel: 'Pedidos',
        description: 'Seguimiento de subpedidos aislados, transportadora y número de guía.',
      },
      {
        id: 'logistica',
        groupId: 'operacion',
        label: 'Logística y tarifas',
        shortLabel: 'Logística',
        description: 'Transportadoras habilitadas, costo estándar, envío gratis y entrega local.',
      },
    ],
  },
  {
    id: 'crecimiento',
    label: 'Crecimiento',
    items: [
      {
        id: 'ventas',
        groupId: 'crecimiento',
        label: 'Ventas y analítica',
        shortLabel: 'Ventas',
        description: 'Ingresos netos, comisiones, liquidación, ticket promedio y recompra.',
      },
      {
        id: 'market',
        groupId: 'crecimiento',
        label: 'Vista pública Market',
        shortLabel: 'Ver Market',
        description: 'Explora cómo ven los propietarios el catálogo público aprobado.',
      },
    ],
  },
];
