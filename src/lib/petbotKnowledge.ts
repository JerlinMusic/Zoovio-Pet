import type { PetBotRoleMode } from './petbot';

/**
 * Evolución 9: Base de conocimiento especializada sobre los 5 módulos oficiales de Zoovio
 * y guía contextual segura por perfil. Diferencia información general de datos reales.
 */
export interface PetBotKnowledgeEntry {
  id: string;
  scope: 'general' | PetBotRoleMode;
  topic: string;
  keywords: string[];
  answer: string;
  sourceLabel: string;
}

export const ZOOVIO_OFFICIAL_MODULES = [
  { id: 'pet', name: 'Zoovio PET', summary: 'Perfil de mascotas, historial, vacunas, recordatorios, pasaporte QR y solicitudes de citas.' },
  { id: 'market', name: 'Zoovio Market', summary: 'Catálogo público de tiendas aprobadas, carrito de compras y gestión comercial de productos, servicios y envíos.' },
  { id: 'petbot', name: 'PetBot IA', summary: 'Asistente conversacional y operativo transversal con flujos guiados, voz, documentos, tareas e informes.' },
  { id: 'vet', name: 'Zoovio Vet', summary: 'Gestión clínica para veterinarias verificadas: pacientes autorizados, consultas, agenda, laboratorio y servicios.' },
  { id: 'admin', name: 'Zoovio Admin', summary: 'Gobierno de la plataforma, validación de clínicas/tiendas/propietarios, participantes, textos legales y equipo.' },
] as const;

export const PETBOT_KNOWLEDGE_BASE: readonly PetBotKnowledgeEntry[] = [
  {
    id: 'kb_modules',
    scope: 'general',
    topic: 'Los 5 módulos oficiales de Zoovio',
    keywords: ['modulos', 'módulos', 'como funciona zoovio', 'qué es zoovio', 'que hace zoovio'],
    answer: ZOOVIO_OFFICIAL_MODULES.map((m) => `- **${m.name}**: ${m.summary}`).join('\n'),
    sourceLabel: 'Documentación interna Zoovio',
  },
  {
    id: 'kb_privacy_isolation',
    scope: 'general',
    topic: 'Privacidad y aislamiento de datos',
    keywords: ['privacidad', 'seguridad', 'quien ve', 'aislamiento', 'permisos', 'compartir'],
    answer: 'Cada cuenta solo accede a su entorno autorizado. Los propietarios controlan qué clínicas ven el expediente de su mascota; las tiendas solo gestionan su propio catálogo y pedidos; en Zoovio Vet las herramientas locales de PetBot no envían expedientes a IA externa.',
    sourceLabel: 'Política de seguridad Zoovio',
  },
  {
    id: 'kb_owner_qr',
    scope: 'owner',
    topic: 'Pasaporte y código QR de mascota',
    keywords: ['qr', 'pasaporte', 'identificacion', 'identificación', 'extraviada'],
    answer: 'En **Zoovio PET > Identificación QR** puedes mostrar el código de identificación de tu mascota. Solo comparte los datos de contacto y alertas esenciales que hayas autorizado.',
    sourceLabel: 'Guía Zoovio PET',
  },
  {
    id: 'kb_owner_ocr',
    scope: 'owner',
    topic: 'Subir documentos y OCR clínico',
    keywords: ['ocr', 'subir documento', 'carne', 'carné', 'examen', 'pdf'],
    answer: 'Usa el ícono de **clip** para adjuntar una foto (JPG, PNG, WEBP) o PDF (máx. 2 MB). PetBot extrae los datos como borrador para que los revises antes de guardarlos.',
    sourceLabel: 'Guía Zoovio PET',
  },
  {
    id: 'kb_owner_clinical_limit',
    scope: 'owner',
    topic: 'Alcance de PetBot en salud',
    keywords: ['diagnostico', 'diagnóstico', 'receta', 'dosis', 'medicamento', 'urgencia'],
    answer: 'PetBot ofrece orientación general y organización de datos, pero **no diagnostica ni receta medicamentos ni reemplaza una consulta veterinaria**. Ante signos de alarma acude de inmediato a urgencias veterinarias.',
    sourceLabel: 'Criterio clínico Zoovio',
  },
  {
    id: 'kb_store_catalog',
    scope: 'store',
    topic: 'Gestión de catálogo e importación',
    keywords: ['importar', 'csv', 'catalogo', 'catálogo', 'borrador', 'publicar', 'pausar'],
    answer: 'Puedes crear o actualizar productos paso a paso por texto o voz, auditar fichas incompletas e importar archivos **CSV, TXT, TSV, JSON, PDF o foto**. Todo se importa inicialmente como **borrador** y los cambios públicos pasan por revisión.',
    sourceLabel: 'Guía Zoovio Market',
  },
  {
    id: 'kb_vet_review',
    scope: 'vet',
    topic: 'Borradores clínicos y revisión veterinaria',
    keywords: ['soap', 'borrador', 'firma', 'consulta', 'validacion', 'validación'],
    answer: 'En **Zoovio Vet**, PetBot prepara borradores de consulta y resúmenes locales sin enviar expedientes a IA externa. Ningún diagnóstico, prescripción o registro clínico definitivo se guarda sin revisión y confirmación del médico veterinario.',
    sourceLabel: 'Protocolo Zoovio Vet',
  },
];

export function retrievePetBotKnowledge(
  query: string,
  roleMode: PetBotRoleMode
): PetBotKnowledgeEntry | null {
  const norm = query
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
  if (!norm || norm.length < 4) return null;

  const isQuestion = /\?|^(como|cómo|que|qué|cual|cuál|donde|dónde|puedo|quien|quién|explica|ayuda)/.test(norm);
  if (!isQuestion && !norm.includes('zoovio')) return null;

  const candidates = PETBOT_KNOWLEDGE_BASE.filter(
    (e) => e.scope === 'general' || e.scope === roleMode
  );
  let best: { entry: PetBotKnowledgeEntry; score: number } | null = null;
  for (const entry of candidates) {
    let score = 0;
    for (const kw of entry.keywords) {
      const kwNorm = kw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
      if (norm.includes(kwNorm)) score += kwNorm.includes(' ') ? 3 : 1.5;
    }
    if (score >= 1.5 && (!best || score > best.score)) {
      best = { entry, score };
    }
  }
  return best ? best.entry : null;
}
