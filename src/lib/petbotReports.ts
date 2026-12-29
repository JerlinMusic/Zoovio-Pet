import type { PetBotContextPayload, PetBotRoleMode } from './petbot';
import type { PetBotAgentContext } from './petbotAgent';

/**
 * Evolución 6: Generación de informes reales y descargables (CSV, JSON, Markdown).
 * Nunca inventa estadísticas ni presenta estimaciones como resultados reales.
 */
export type PetBotReportFormat = 'markdown' | 'csv' | 'json';

export interface PetBotReportRow {
  label: string;
  value: string;
  category: string;
}

export interface PetBotGeneratedReport {
  id: string;
  roleMode: PetBotRoleMode;
  title: string;
  periodLabel: string;
  sourceLabel: string;
  limitations: string;
  generatedAtIso: string;
  summaryText: string;
  rows: PetBotReportRow[];
}

export function detectReportIntent(input: string): boolean {
  const norm = input
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
  return /\b(informe|reporte|exporta(r)?|descarga(r)?\s+resumen|indicadores|estadisticas)\b/.test(norm);
}

export function buildRealPetBotReport(
  roleMode: PetBotRoleMode,
  petPassContext: PetBotContextPayload,
  agentContext: PetBotAgentContext
): PetBotGeneratedReport {
  const nowIso = new Date().toISOString();
  const today = nowIso.slice(0, 10);
  const rows: PetBotReportRow[] = [];

  if (roleMode === 'owner') {
    const pets = agentContext.owner?.pets || [];
    const active = pets.find((p) => p.id === agentContext.owner?.activePetId) || pets[0];
    rows.push(
      { category: 'Mascota', label: 'Mascota consultada', value: active ? `${active.name} (${active.species})` : 'Sin mascota activa' },
      { category: 'Perfil', label: 'Completitud de ficha', value: typeof active?.completenessPercent === 'number' ? `${active.completenessPercent}%` : 'No calculada' },
      { category: 'Salud', label: 'Alertas de vacunas', value: String(active?.vaccineAlerts?.length || 0) },
      { category: 'Perfil', label: 'Campos pendientes', value: String(active?.missingFields?.length || 0) },
      { category: 'Agenda', label: 'Citas próximas registradas', value: String(petPassContext.upcomingAppointments?.length || 0) },
      { category: 'Cuidado', label: 'Medicamentos activos', value: String(petPassContext.activeMedications?.length || 0) },
      { category: 'Tareas', label: 'Pendientes registrados', value: String(petPassContext.pendingTasks?.length || 0) }
    );
    if (active?.missingFields?.length) {
      rows.push({ category: 'Detalle', label: 'Campos por completar', value: active.missingFields.join(', ') });
    }
    if (active?.vaccineAlerts?.length) {
      rows.push({ category: 'Detalle', label: 'Detalle vacunas', value: active.vaccineAlerts.join(', ') });
    }
    return {
      id: `rep_owner_${Date.now()}`,
      roleMode: 'owner',
      title: `Informe de cuidado · ${active?.name || 'Zoovio PET'}`,
      periodLabel: `Corte al ${today}`,
      sourceLabel: 'Datos registrados en tu cuenta de Zoovio PET (sin estimaciones externas).',
      limitations: 'Refleja únicamente registros visibles y autorizados en esta sesión; no sustituye valoración veterinaria.',
      generatedAtIso: nowIso,
      summaryText: `Informe generado para **${active?.name || 'tu mascota'}**: ${active?.vaccineAlerts?.length || 0} alerta(s) de vacuna, ${active?.missingFields?.length || 0} campo(s) pendiente(s) y ${petPassContext.upcomingAppointments?.length || 0} cita(s) próxima(s).`,
      rows,
    };
  }

  if (roleMode === 'store') {
    const store = petPassContext.storeContext;
    const products = store?.products || [];
    const outOfStock = products.filter((p) => p.stock <= 0).length;
    const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    const drafts = products.filter((p) => p.publicationStatus === 'borrador').length;
    const incomplete = products.filter((p) => !p.description || p.description.trim().length < 15 || p.priceCop <= 0).length;

    rows.push(
      { category: 'Tienda', label: 'Nombre comercial', value: store?.commercialName || 'Tienda Zoovio Market' },
      { category: 'Catálogo', label: 'Productos registrados', value: String(store?.productsCount ?? products.length) },
      { category: 'Catálogo', label: 'Servicios registrados', value: String(store?.servicesCount ?? store?.services?.length ?? 0) },
      { category: 'Inventario', label: 'Productos agotados', value: String(store?.outOfStockCount ?? outOfStock) },
      { category: 'Inventario', label: 'Stock bajo (1-5 und)', value: String(store?.lowStockCount ?? lowStock) },
      { category: 'Catálogo', label: 'En borrador (muestra visible)', value: String(drafts) },
      { category: 'Calidad', label: 'Fichas incompletas (muestra visible)', value: String(incomplete) },
      { category: 'Operación', label: 'Pedidos pendientes', value: String(store?.pendingOrdersCount || 0) },
      { category: 'Operación', label: 'Pedidos sin despacho', value: String(store?.unshippedOrdersCount || 0) }
    );
    if (store?.salesStats) {
      rows.push(
        { category: 'Ventas', label: 'Subpedidos pagados', value: String(store.salesStats.paidCount) },
        { category: 'Ventas', label: 'Ventas brutas mercancía (COP)', value: `$${store.salesStats.merchandiseCop.toLocaleString('es-CO')}` },
        { category: 'Ventas', label: 'Liquidación estimada (COP)', value: `$${store.salesStats.payoutCop.toLocaleString('es-CO')}` },
        { category: 'Ventas', label: 'Ticket promedio (COP)', value: `$${store.salesStats.averageTicketCop.toLocaleString('es-CO')}` }
      );
    }
    return {
      id: `rep_store_${Date.now()}`,
      roleMode: 'store',
      title: `Informe operativo · ${store?.commercialName || 'Zoovio Market'}`,
      periodLabel: `Corte al ${today}`,
      sourceLabel: 'Datos reales aislados de tu tienda en Zoovio Market.',
      limitations: 'Los conteos de fichas incompletas y borradores se calculan sobre el subconjunto cargado en la sesión actual (hasta 24 productos).',
      generatedAtIso: nowIso,
      summaryText: `Informe de **${store?.commercialName || 'tu tienda'}**: ${store?.productsCount ?? products.length} producto(s), ${store?.outOfStockCount ?? outOfStock} agotado(s), ${store?.pendingOrdersCount || 0} pedido(s) pendiente(s) y ${store?.salesStats?.paidCount ?? 0} venta(s) pagada(s).`,
      rows,
    };
  }

  // roleMode === 'vet' (local zero-LLM summary)
  const patients = (agentContext.vet?.patients || []).filter((p) => p.canReadEmr !== false);
  const incomplete = patients.filter((p) => (p.missingClinicalFields?.length || 0) > 0);
  rows.push(
    { category: 'Clínica', label: 'Establecimiento', value: agentContext.vet?.clinicName || 'Zoovio Vet' },
    { category: 'Pacientes', label: 'Pacientes autorizados visibles', value: String(patients.length) },
    { category: 'Pacientes', label: 'Con datos clínicos pendientes', value: String(incomplete.length) },
    { category: 'Agenda', label: 'Citas en agenda', value: String(agentContext.vet?.appointmentsCount || 0) },
    { category: 'Expedientes', label: 'Paquetes recibidos', value: String(agentContext.vet?.packetsCount || 0) }
  );
  if (incomplete.length > 0) {
    rows.push({
      category: 'Detalle',
      label: 'Pacientes por revisar',
      value: incomplete.slice(0, 10).map((p) => `${p.petName} (${p.missingClinicalFields?.join(', ')})`).join('; '),
    });
  }
  return {
    id: `rep_vet_${Date.now()}`,
    roleMode: 'vet',
    title: `Informe operativo · ${agentContext.vet?.clinicName || 'Zoovio Vet'}`,
    periodLabel: `Corte al ${today}`,
    sourceLabel: 'Registros autorizados locales de Zoovio Vet (procesados sin IA externa).',
    limitations: 'Incluye únicamente pacientes y registros visibles para tu rol y sede actual.',
    generatedAtIso: nowIso,
    summaryText: `Informe local de **${agentContext.vet?.clinicName || 'tu clínica'}**: ${patients.length} paciente(s) autorizado(s) visible(s), ${incomplete.length} con campos por completar.`,
    rows,
  };
}

export function formatReportForDownload(
  report: PetBotGeneratedReport,
  format: PetBotReportFormat
): { fileName: string; mimeType: string; content: string } {
  const safeBase = report.title
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 50) || 'informe-petbot';
  const dateSuffix = report.generatedAtIso.slice(0, 10);

  if (format === 'json') {
    return {
      fileName: `${safeBase}-${dateSuffix}.json`,
      mimeType: 'application/json;charset=utf-8',
      content: JSON.stringify(report, null, 2),
    };
  }

  if (format === 'csv') {
    const escapeCsv = (val: string) => `"${String(val || '').replace(/"/g, '""')}"`;
    const lines = [
      'Categoria,Indicador,Valor',
      ...report.rows.map((r) => [escapeCsv(r.category), escapeCsv(r.label), escapeCsv(r.value)].join(',')),
      '',
      `${escapeCsv('Meta')},${escapeCsv('Periodo')},${escapeCsv(report.periodLabel)}`,
      `${escapeCsv('Meta')},${escapeCsv('Fuente')},${escapeCsv(report.sourceLabel)}`,
      `${escapeCsv('Meta')},${escapeCsv('Limitaciones')},${escapeCsv(report.limitations)}`,
    ];
    return {
      fileName: `${safeBase}-${dateSuffix}.csv`,
      mimeType: 'text/csv;charset=utf-8',
      content: lines.join('\n'),
    };
  }

  const md = [
    `# ${report.title}`,
    '',
    `- **Periodo:** ${report.periodLabel}`,
    `- **Fuente:** ${report.sourceLabel}`,
    `- **Limitaciones:** ${report.limitations}`,
    '',
    '| Categoría | Indicador | Valor |',
    '| --- | --- | --- |',
    ...report.rows.map((r) => `| ${r.category} | ${r.label} | ${r.value} |`),
  ].join('\n');
  return {
    fileName: `${safeBase}-${dateSuffix}.md`,
    mimeType: 'text/markdown;charset=utf-8',
    content: md,
  };
}

export function triggerReportDownload(report: PetBotGeneratedReport, format: PetBotReportFormat): void {
  if (typeof document === 'undefined') return;
  const payload = formatReportForDownload(report, format);
  const blob = new Blob([payload.content], { type: payload.mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = payload.fileName;
  a.click();
  URL.revokeObjectURL(url);
}
