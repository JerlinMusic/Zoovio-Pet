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


// ---------------------------------------------------------------------------
// Simplificación estructural aprobada por Jerlin (2026-12-26).
// Los grupos siguientes son el MENÚ PRINCIPAL de cada rol: pocas opciones,
// un destino con un solo nombre y sin siglas internas. Las secciones que no
// están en el menú principal no se eliminan: viven como secciones secundarias
// a un clic desde su sección hermana (ver *_SECONDARY_SECTIONS) y siguen
// apareciendo en la búsqueda de secciones.
// ---------------------------------------------------------------------------

export type ZoovioPetNavGroupId =
  | 'mi_mascota'
  | 'salud'
  | 'citas_y_ayuda'
  | 'documentos';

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
  | 'adopciones'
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

// Propietario: 4 grupos, 9 opciones (antes 5 grupos, 12 opciones).
export const ZOOVIO_PET_NAV_GROUPS: ZoovioPetNavGroupMeta[] = [
  {
    id: 'mi_mascota',
    label: 'Mi mascota',
    items: [
      {
        id: 'resumen',
        groupId: 'mi_mascota',
        label: 'Inicio',
        shortLabel: 'Inicio',
        description: 'Prioridades del día, alertas activas, pendientes y acceso rápido.',
      },
      {
        id: 'mascotas',
        groupId: 'mi_mascota',
        label: 'Mis mascotas',
        shortLabel: 'Mis mascotas',
        description: 'Perfiles de tus mascotas, su identificación y quién puede cuidarlas.',
      },
      {
        id: 'expediente',
        groupId: 'mi_mascota',
        label: 'Historial de salud',
        shortLabel: 'Historial',
        description: 'Todo el historial de salud de tu mascota en un solo lugar.',
      },
    ],
  },
  {
    id: 'salud',
    label: 'Salud',
    items: [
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
      {
        id: 'nutricion',
        groupId: 'salud',
        label: 'Alimentación y peso',
        shortLabel: 'Alimentación y peso',
        description: 'Comida, raciones, peso y diario de bienestar en un solo lugar.',
      },
    ],
  },
  {
    id: 'citas_y_ayuda',
    label: 'Citas y ayuda',
    items: [
      {
        id: 'reservas_chat',
        groupId: 'citas_y_ayuda',
        label: 'Citas y chat veterinario',
        shortLabel: 'Citas y chat',
        description: 'Reservas en clínicas cercanas, mapa, catálogo de servicios y mensajería directa.',
      },
      {
        id: 'extraviada',
        groupId: 'citas_y_ayuda',
        label: 'Extraviada y emergencias',
        shortLabel: 'Emergencias',
        description: 'Reporte público seguro de extravío, avistamientos y clínicas cercanas.',
      },
      {
        id: 'adopciones',
        groupId: 'citas_y_ayuda',
        label: 'Adopta',
        shortLabel: 'Adopta',
        description: 'Mascotas en adopción publicadas por propietarios y clínicas verificadas.',
      },
    ],
  },
  {
    id: 'documentos',
    label: 'Documentos',
    items: [
      {
        id: 'documentos_seguros',
        groupId: 'documentos',
        label: 'Documentos y privacidad',
        shortLabel: 'Documentos y privacidad',
        description: 'Identificación QR, archivos, pólizas, consentimientos y portabilidad.',
      },
    ],
  },
];

/**
 * Secciones secundarias del propietario: no ocupan menú, se abren desde su
 * sección hermana con una pestaña visible dentro de la pantalla.
 */
export const ZOOVIO_PET_SECONDARY_SECTIONS: ZoovioPetNavSectionMeta[] = [
  {
    id: 'peso_bienestar',
    groupId: 'salud',
    label: 'Peso y diario de bienestar',
    shortLabel: 'Peso y diario',
    description: 'Comparativa peso veterinario vs. casa, hábitos, apetito y síntomas.',
  },
  {
    id: 'calendario',
    groupId: 'citas_y_ayuda',
    label: 'Calendario y alertas',
    shortLabel: 'Calendario',
    description: 'Agenda unificada día/semana/mes, recordatorios y centro de avisos.',
  },
  {
    id: 'pasaporte',
    groupId: 'documentos',
    label: 'Identificación QR',
    shortLabel: 'Identificación QR',
    description: 'Carnet digital, visibilidad pública del QR y exportación PDF.',
  },
];

/** Sección principal desde la que se llega a cada sección secundaria. */
export const ZOOVIO_PET_SECONDARY_PARENT: Partial<Record<ZoovioPetSectionId, ZoovioPetSectionId>> = {
  peso_bienestar: 'nutricion',
  calendario: 'reservas_chat',
  pasaporte: 'documentos_seguros',
};

export const ZOOVIO_PET_ALL_SECTIONS: ZoovioPetNavSectionMeta[] = [
  ...ZOOVIO_PET_NAV_GROUPS.flatMap((group) => group.items),
  ...ZOOVIO_PET_SECONDARY_SECTIONS,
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
  | 'hoy'
  | 'atencion'
  | 'servicios'
  | 'clinica';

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
  | 'red_extraviadas'
  | 'adopciones'
  | 'equipo_sedes'
  | 'facturas'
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

// Clínica: 4 grupos, 12 opciones (antes 5 grupos, 18 opciones en el menú).
// «Hoy» es el centro de trabajo: pacientes del día con su siguiente acción.
// El triaje es un estado del paciente en Hoy, no una sección del menú.
export const ZOOVIO_VET_NAV_GROUPS: ZoovioVetNavGroupMeta[] = [
  {
    id: 'hoy',
    label: 'Hoy',
    items: [
      {
        id: 'dashboard',
        groupId: 'hoy',
        label: 'Hoy en la clínica',
        shortLabel: 'Hoy',
        description: 'Pacientes de hoy, sala de espera y siguiente acción.',
      },
      {
        id: 'agenda',
        groupId: 'hoy',
        label: 'Agenda',
        shortLabel: 'Agenda',
        description: 'Vista día/semana/mes, bloqueos, lista de espera y control de solapamientos.',
      },
      {
        id: 'pacientes',
        groupId: 'hoy',
        label: 'Pacientes',
        shortLabel: 'Pacientes',
        description: 'Busca un paciente o registra uno nuevo.',
      },
    ],
  },
  {
    id: 'atencion',
    label: 'Atención',
    items: [
      {
        id: 'consultas',
        groupId: 'atencion',
        label: 'Consultas y evolución',
        shortLabel: 'Consultas',
        description: 'Flujo borrador, en revisión y finalizado con prevención de duplicados.',
      },
      {
        id: 'historia',
        groupId: 'atencion',
        label: 'Historia clínica',
        shortLabel: 'Historia',
        description: 'Historial longitudinal, vitales por especie y adendas.',
      },
      {
        id: 'prescripciones',
        groupId: 'atencion',
        label: 'Prescripciones y tratamientos',
        shortLabel: 'Fórmulas y dosis',
        description: 'Fórmulas veterinarias PDF, alerta de alergias y adherencia comparada.',
      },
    ],
  },
  {
    id: 'servicios',
    label: 'Servicios',
    items: [
      {
        id: 'laboratorio',
        groupId: 'servicios',
        label: 'Laboratorio clínico',
        shortLabel: 'Laboratorio',
        description: 'Órdenes, muestras, resultados por especie y archivos externos.',
      },
      {
        id: 'hospitalizacion',
        groupId: 'servicios',
        label: 'Hospitalización',
        shortLabel: 'Hospitalización',
        description: 'Camas/jaulas, fluidoterapia, turnos, control anti-doble dosis y alta.',
      },
      {
        id: 'cirugias',
        groupId: 'servicios',
        label: 'Cirugías y pre/post-op',
        shortLabel: 'Cirugías',
        description: 'Checklist prequirúrgico, anestesia, protocolo operatorio y curaciones.',
      },
    ],
  },
  {
    id: 'clinica',
    label: 'Clínica',
    items: [
      {
        id: 'seguimientos',
        groupId: 'clinica',
        label: 'Mensajes y seguimiento',
        shortLabel: 'Mensajes',
        description: 'Conversaciones con propietarios, seguimientos y fichas antes de la consulta.',
      },
      {
        id: 'red_extraviadas',
        groupId: 'clinica',
        label: 'Red de mascotas extraviadas',
        shortLabel: 'Extraviadas',
        description: 'Alertas comunitarias por zona, avistamientos y mascotas encontradas en clínica.',
      },
      {
        id: 'adopciones',
        groupId: 'clinica',
        label: 'Zoovio Adopta',
        shortLabel: 'Adopta',
        description: 'Publica mascotas que buscan hogar y consulta adopciones activas.',
      },
      {
        id: 'equipo_sedes',
        groupId: 'clinica',
        label: 'Equipo, sedes y servicios',
        shortLabel: 'Equipo y sedes',
        description: 'Quién trabaja en la clínica, en qué sede y qué servicios ofrecen.',
      },
      {
        id: 'facturas',
        groupId: 'clinica',
        label: 'Facturas digitales',
        shortLabel: 'Facturas',
        description: 'Emite comprobantes de servicios a propietarios y controla estados y totales.',
      },
      {
        id: 'reportes_auditoria',
        groupId: 'clinica',
        label: 'Reportes',
        shortLabel: 'Reportes',
        description: 'Cómo va la clínica, con descarga en CSV o PDF.',
      },
    ],
  },
];

/**
 * Secciones secundarias de la clínica: especializadas o de uso mensual.
 * Se abren desde su sección hermana y desde la búsqueda; el triaje se
 * gestiona desde el estado del paciente en Hoy.
 */
export const ZOOVIO_VET_SECONDARY_SECTIONS: ZoovioVetNavSectionMeta[] = [
  {
    id: 'triaje',
    groupId: 'hoy',
    label: 'Triaje veterinario',
    shortLabel: 'Triaje',
    description: 'Prioridad clínica, signos de ingreso, tiempos de espera y reevaluaciones.',
  },
  {
    id: 'diagnosticos',
    groupId: 'atencion',
    label: 'Diagnósticos y plan',
    shortLabel: 'Diagnósticos',
    description: 'Diagnósticos presuntivos/confirmados y plan de manejo al propietario.',
  },
  {
    id: 'vacunacion',
    groupId: 'atencion',
    label: 'Vacunación y desparasitación',
    shortLabel: 'Prevención',
    description: 'Esquemas clínicos, lotes, fabricantes y sincronización con Zoovio Pet.',
  },
  {
    id: 'imagenologia',
    groupId: 'servicios',
    label: 'Imagenología diagnóstica',
    shortLabel: 'Imagenología',
    description: 'Rx, ecografía, TAC/RM, informes radiológicos y adjuntos clínicos.',
  },
  {
    id: 'odontograma',
    groupId: 'servicios',
    label: 'Odontograma veterinario',
    shortLabel: 'Odontograma',
    description: 'Mapa dental interactivo perro/gato, hallazgos por pieza y PDF dental.',
  },
  {
    id: 'consentimientos',
    groupId: 'clinica',
    label: 'Consentimientos y certificados',
    shortLabel: 'Documentos legales',
    description: 'Consentimientos informados digitales y certificados veterinarios PDF.',
  },
];

/** Sección principal desde la que se llega a cada sección secundaria. */
export const ZOOVIO_VET_SECONDARY_PARENT: Partial<Record<ZoovioVetSectionId, ZoovioVetSectionId>> = {
  triaje: 'dashboard',
  diagnosticos: 'consultas',
  vacunacion: 'consultas',
  imagenologia: 'laboratorio',
  odontograma: 'cirugias',
  consentimientos: 'equipo_sedes',
};

export const ZOOVIO_VET_ALL_SECTIONS: ZoovioVetNavSectionMeta[] = [
  ...ZOOVIO_VET_NAV_GROUPS.flatMap((group) => group.items),
  ...ZOOVIO_VET_SECONDARY_SECTIONS,
];

export type ZoovioStoreNavGroupId =
  | 'mi_tienda'
  | 'catalogo'
  | 'pedidos'
  | 'ventas';

export type ZoovioStoreSectionId =
  | 'resumen'
  | 'tienda'
  | 'catalogo'
  | 'inventario'
  | 'servicios'
  | 'pedidos'
  | 'facturas'
  | 'logistica'
  | 'ventas'
  | 'market'
  | 'red_extraviadas';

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

// Tienda: 4 grupos, 8 opciones con módulo dedicado de inventario en tiempo real.
export const ZOOVIO_STORE_NAV_GROUPS: ZoovioStoreNavGroupMeta[] = [
  {
    id: 'mi_tienda',
    label: 'Mi tienda',
    items: [
      {
        id: 'resumen',
        groupId: 'mi_tienda',
        label: 'Resumen',
        shortLabel: 'Resumen',
        description: 'Estado de tu tienda, indicadores del día, alertas y accesos rápidos.',
      },
      {
        id: 'tienda',
        groupId: 'mi_tienda',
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
        label: 'Productos',
        shortLabel: 'Productos',
        description: 'Alta, edición, precios y estado de publicación de cada referencia.',
      },
      {
        id: 'inventario',
        groupId: 'catalogo',
        label: 'Inventario y stock',
        shortLabel: 'Inventario',
        description: 'Control de existencias en tiempo real, alertas de bajo stock y ajustes rápidos.',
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
    id: 'pedidos',
    label: 'Pedidos',
    items: [
      {
        id: 'pedidos',
        groupId: 'pedidos',
        label: 'Pedidos y despachos',
        shortLabel: 'Pedidos',
        description: 'Seguimiento de subpedidos aislados, transportadora y número de guía.',
      },
      {
        id: 'facturas',
        groupId: 'pedidos',
        label: 'Facturas digitales',
        shortLabel: 'Facturas',
        description: 'Emite comprobantes de pedidos pagados y controla estados y totales.',
      },
      {
        id: 'logistica',
        groupId: 'pedidos',
        label: 'Logística y tarifas',
        shortLabel: 'Logística',
        description: 'Transportadoras habilitadas, costo estándar, envío gratis y entrega local.',
      },
    ],
  },
  {
    id: 'ventas',
    label: 'Ventas',
    items: [
      {
        id: 'ventas',
        groupId: 'ventas',
        label: 'Ventas y analítica',
        shortLabel: 'Ventas',
        description: 'Ingresos netos, comisiones, liquidación, ticket promedio y recompra.',
      },
      {
        id: 'red_extraviadas',
        groupId: 'ventas',
        label: 'Red de mascotas extraviadas',
        shortLabel: 'Extraviadas',
        description: 'Alertas comunitarias por zona: ayuda a reunir mascotas con su familia.',
      },
    ],
  },
];

/** Vista pública de Market: se abre con el botón de Resumen, no desde el menú. */
export const ZOOVIO_STORE_MARKET_SECTION: ZoovioStoreNavSectionMeta = {
  id: 'market',
  groupId: 'ventas',
  label: 'Vista pública Market',
  shortLabel: 'Ver Market',
  description: 'Explora cómo ven los propietarios el catálogo público aprobado.',
};

/**
 * Pestañas secundarias visibles dentro de una pantalla: la sección principal
 * y sus secundarias, para que ningún destino quede huérfano al salir del menú.
 * Devuelve lista vacía cuando la sección no tiene hermanas secundarias.
 */
export function secondarySiblingTabs<T extends string>(
  section: T,
  secondaryParent: Partial<Record<T, T>>,
  allSections: readonly { id: T; label: string; shortLabel: string }[],
): { id: T; label: string; shortLabel: string }[] {
  const parent = secondaryParent[section] ?? section;
  const siblings = Object.entries(secondaryParent)
    .filter(([, p]) => p === parent)
    .map(([id]) => id as T);
  if (siblings.length === 0) return [];
  const byId = new Map(allSections.map((s) => [s.id, s]));
  return [parent, ...siblings]
    .map((id) => byId.get(id))
    .filter((s): s is { id: T; label: string; shortLabel: string } => Boolean(s));
}
