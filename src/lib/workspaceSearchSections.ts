import {
  ZOOVIO_PET_NAV_GROUPS,
  ZOOVIO_VET_NAV_GROUPS,
  type ZoovioPetSectionId,
  type ZoovioVetSectionId,
} from './workspaceNavigation';

const OWNER_ALIASES: Record<ZoovioPetSectionId, string> = {
  resumen: 'panel portada personalizar inicio resumen de salud',
  mascotas: 'animales perros gatos perfiles activos nueva mascota registrar mascota identificacion microchip cuidador',
  expediente: 'historia clinica registro medico linea de vida evolucion antecedentes',
  prevencion: 'vacuna vacunas prevencion carnet de vacunas antiparasitario',
  tratamientos: 'medicamentos medicinas formula receta medicacion tomas',
  nutricion: 'comida alimento nutricion racion croquetas agua',
  peso_bienestar: 'seguimiento del peso balanza habitos diario sintomas',
  calendario: 'agenda recordatorios avisos notificaciones push',
  reservas_chat: 'agendar cita reservar turno pedir cita mensajes conversar consultar clinicas',
  extraviada: 'mascota perdida extravio desaparicion urgencia emergencia',
  pasaporte: 'pasaporte pasaporte digital pasaporte y qr carnet cartilla codigo qr qr de emergencia',
  documentos_seguros: 'documentos certificado archivo adjunto descargar poliza seguro permisos datos',
};

const VET_ALIASES: Record<ZoovioVetSectionId, string> = {
  dashboard: 'inicio panel clinico resumen',
  pacientes: 'directorio animales mascotas identificacion microchip tutores',
  agenda: 'calendario reservas citas turnos horarios',
  triaje: 'triage clasificacion urgencia prioridad sala de espera',
  consultas: 'atencion valoracion consulta medica nota clinica',
  historia: 'expediente historia medica antecedentes registros clinicos',
  diagnosticos: 'impresion clinica plan diagnostico',
  vacunacion: 'vacuna vacunas prevencion carnet refuerzo',
  prescripciones: 'medicamento recetado receta medicacion dosis',
  laboratorio: 'examen examenes analisis sangre resultados pruebas muestras',
  imagenologia: 'radiografia rayos x ecografia ultrasonido tomografia',
  hospitalizacion: 'internacion estancia camas kardex',
  cirugias: 'cirugia operacion procedimientos quirurgicos',
  odontograma: 'odontologia dental dientes dentadura',
  consentimientos: 'autorizacion consentimiento informado firma documentos legales',
  mensajes: 'chat bandeja mensajes recibidos no leídos tutor propietario comunicación',
  seguimientos: 'fichas control seguimiento tutor',
  red_extraviadas: 'mascota perdida extraviada encontrada avistamiento red comunidad zona',
  equipo_sedes: 'personal empleados colaboradores sucursales establecimientos',
  reportes_auditoria: 'informes indicadores metricas auditoria kpi',
};

function sectionResults<T extends string>(
  groups: readonly { items: readonly { id: T; label: string; shortLabel: string; description: string }[] }[],
  aliases: Record<T, string>,
  navigate: (id: T) => void,
) {
  return groups.flatMap(group => group.items.map(section => ({
    id: 'section:' + section.id,
    group: 'Secciones',
    title: section.label,
    detail: section.description,
    keywords: [section.shortLabel, aliases[section.id]],
    action: () => navigate(section.id),
  })));
}

export function buildOwnerSearchSections(navigate: (id: ZoovioPetSectionId) => void, openCatalog: () => void) {
  return [
    ...sectionResults(ZOOVIO_PET_NAV_GROUPS, OWNER_ALIASES, navigate),
    {
      id: 'section:catalogo',
      group: 'Secciones',
      title: 'Catálogo de servicios',
      detail: 'Consulta los servicios disponibles y elige uno para reservar.',
      keywords: ['servicio', 'catalogo veterinario', 'precios tarifas costo', 'servicios de la clinica'],
      action: openCatalog,
    },
  ];
}

export function buildVetSearchSections(navigate: (id: ZoovioVetSectionId) => void, openCatalog?: () => void) {
  const sections = sectionResults(ZOOVIO_VET_NAV_GROUPS, VET_ALIASES, navigate);
  // A shortcut to the existing view; never grants the ability to edit services.
  if (openCatalog) sections.push({
    id: 'section:catalogo',
    group: 'Secciones',
    title: 'Catálogo de servicios veterinarios',
    detail: 'Consulta el catálogo del establecimiento.',
    keywords: ['servicio', 'catalogo clinica', 'precios tarifas costo'],
    action: openCatalog,
  });
  return sections;
}
