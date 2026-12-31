import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildOperationIdempotencyKey,
  buildProactiveInsights,
  canExecuteToolInRole,
  getToolAutonomyLevel,
  PETBOT_TOOL_CATALOG,
  PetBotIdempotencyGuard,
} from './petbotCore.ts';
import {
  createPetBotTrackedTask,
  getPetBotTasksStorageKey,
  isActiveTrackedTaskStatus,
  parseCreateTaskIntent,
  PETBOT_TRACKED_TASK_STATUS_LABELS,
  updatePetBotTrackedTaskStatus,
} from './petbotTasks.ts';
import {
  buildRealPetBotReport,
  detectReportIntent,
  formatReportForDownload,
} from './petbotReports.ts';
import {
  retrievePetBotKnowledge,
  ZOOVIO_OFFICIAL_MODULES,
} from './petbotKnowledge.ts';
import {
  parseStoreCatalogText,
  validatePetBotAttachment,
} from './petbotAttachments.ts';
import type { PetBotAgentContext } from './petbotAgent.ts';

test('catalog defines all 17 operational tools with strict role gating and autonomy tiers', () => {
  const keys = Object.keys(PETBOT_TOOL_CATALOG);
  assert.equal(keys.length, 17);
  assert.equal(getToolAutonomyLevel('owner_pending_audit'), 'nivel_1_directo');
  assert.equal(getToolAutonomyLevel('store_create_product'), 'nivel_2_aprobacion');
  assert.equal(getToolAutonomyLevel('vet_draft_consultation'), 'nivel_2_aprobacion');
  assert.equal(PETBOT_TOOL_CATALOG.vet_draft_consultation.requiresClinicalSignOff, true);
  assert.equal(canExecuteToolInRole('store_update_product', 'store'), true);
  assert.equal(canExecuteToolInRole('store_update_product', 'owner'), false);
  assert.equal(canExecuteToolInRole('vet_draft_consultation', 'store'), false);
});

test('idempotency guard prevents duplicate execution within TTL and expires afterwards', () => {
  const guard = new PetBotIdempotencyGuard(1000);
  const k1 = buildOperationIdempotencyKey('store', 'store_update_product', { productId: 'p1', stock: '5' }, 60_000, 1000);
  const k2 = buildOperationIdempotencyKey('store', 'store_update_product', { stock: '5', productId: 'p1' }, 60_000, 1000);
  assert.equal(k1, k2);
  assert.equal(guard.hasExecuted(k1, 1000), false);
  guard.markExecuted(k1, 1000);
  assert.equal(guard.hasExecuted(k1, 1500), true);
  assert.equal(guard.hasExecuted(k1, 2500), false);
});

test('proactive insights prioritize real signals per role and respect dismissed IDs', () => {
  const ownerCtx: PetBotAgentContext = {
    roleMode: 'owner',
    owner: {
      activePetId: 'pet_1',
      activePetName: 'Luna',
      pets: [{
        id: 'pet_1',
        name: 'Luna',
        species: 'Perro',
        missingFields: ['Color'],
        vaccineAlerts: ['Rabia vencida'],
      }],
      upcomingAppointmentsCount: 1,
    },
  };
  const ownerInsights = buildProactiveInsights(ownerCtx);
  assert.equal(ownerInsights[0].priority, 'alta');
  assert.match(ownerInsights[0].title, /Vacuna pendiente/);
  const filtered = buildProactiveInsights(ownerCtx, [ownerInsights[0].id]);
  assert.ok(filtered.every((i) => i.id !== ownerInsights[0].id));

  const storeInsights = buildProactiveInsights({
    roleMode: 'store',
    store: {
      unshippedOrdersCount: 2,
      products: [
        { id: 'p1', name: 'Arena', categoryId: 'higiene', priceCop: 30000, stock: 0, description: 'Arena aglomerante premium', publicationStatus: 'publicado' },
        { id: 'p2', name: 'Snack', categoryId: 'alimentacion', priceCop: 12000, stock: 3, description: 'Snack natural', publicationStatus: 'publicado' },
      ],
    },
  });
  assert.ok(storeInsights.some((i) => i.id === 'store_unshipped_orders'));
  assert.ok(storeInsights.some((i) => i.id === 'store_out_of_stock'));
  assert.ok(storeInsights.some((i) => i.id === 'store_low_stock'));

  const vetInsights = buildProactiveInsights({
    roleMode: 'vet',
    vet: {
      appointmentsCount: 2,
      patients: [
        { petId: 'p1', petName: 'Max', species: 'Perro', canReadEmr: true, missingClinicalFields: ['Peso registrado'] },
      ],
    },
  });
  assert.ok(vetInsights.some((i) => i.id === 'vet_incomplete_patients'));
  assert.ok(vetInsights.some((i) => i.id === 'vet_appointments_today'));
});

test('tracked tasks support all 7 official statuses, role isolation, and natural parsing', () => {
  const expectedStatuses = [
    'pendiente',
    'en_proceso',
    'requiere_informacion',
    'requiere_aprobacion',
    'completada',
    'fallida',
    'cancelada',
  ] as const;
  for (const st of expectedStatuses) {
    assert.ok(PETBOT_TRACKED_TASK_STATUS_LABELS[st].length > 0);
  }
  assert.equal(isActiveTrackedTaskStatus('pendiente'), true);
  assert.equal(isActiveTrackedTaskStatus('requiere_aprobacion'), true);
  assert.equal(isActiveTrackedTaskStatus('completada'), false);
  assert.equal(isActiveTrackedTaskStatus('cancelada'), false);

  assert.notEqual(
    getPetBotTasksStorageKey('u1', 'owner'),
    getPetBotTasksStorageKey('u1', 'store')
  );

  const t = createPetBotTrackedTask({
    userId: 'u1',
    roleMode: 'owner',
    title: 'Revisar carné de vacunas',
    dueDate: '2026-12-30',
  });
  const updated = updatePetBotTrackedTaskStatus([t], t.id, 'completada', 'Listo en revisión');
  assert.equal(updated[0].status, 'completada');
  assert.match(updated[0].detail, /Listo en revisión/);

  const parsed = parseCreateTaskIntent('crea una tarea para revisar vacunas 2026-12-31');
  assert.ok(parsed);
  assert.equal(parsed?.dueDate, '2026-12-31');
});

test('real reports reflect provided data without fabricating metrics and escape CSV properly', () => {
  assert.equal(detectReportIntent('generar informe de inventario'), true);
  assert.equal(detectReportIntent('hola buenos días'), false);

  const report = buildRealPetBotReport(
    'store',
    {
      portalMode: 'store',
      storeContext: {
        providerId: 'prov_1',
        commercialName: 'Tienda "Sol"',
        productsCount: 4,
        servicesCount: 1,
        outOfStockCount: 1,
        lowStockCount: 2,
        pendingOrdersCount: 3,
        unshippedOrdersCount: 1,
        pendingApprovalCount: 0,
        ordersCount: 5,
        orders: [],
        products: [],
        services: [],
        salesStats: {
          paidCount: 5,
          merchandiseCop: 250000,
          commissionCop: 35000,
          payoutCop: 215000,
          averageTicketCop: 50000,
          repurchaseBuyers: 2,
        },
      },
    },
    { roleMode: 'store' }
  );
  assert.match(report.sourceLabel, /Datos reales/);
  assert.ok(report.limitations.length > 0);
  assert.ok(report.rows.some((r) => r.label === 'Subpedidos pagados' && r.value === '5'));

  const csv = formatReportForDownload(report, 'csv');
  assert.match(csv.fileName, /\.csv$/);
  assert.match(csv.content, /"Tienda ""Sol"""/);

  const md = formatReportForDownload(report, 'markdown');
  assert.match(md.content, /^# Informe operativo/m);

  const json = formatReportForDownload(report, 'json');
  const parsed = JSON.parse(json.content) as { roleMode: string };
  assert.equal(parsed.roleMode, 'store');
});

test('specialized knowledge base covers the 5 official modules and isolates role answers', () => {
  assert.equal(ZOOVIO_OFFICIAL_MODULES.length, 5);
  const mods = retrievePetBotKnowledge('¿Cuáles son los módulos de Zoovio?', 'owner');
  assert.ok(mods);
  assert.match(mods!.answer, /Zoovio PET/);
  assert.match(mods!.answer, /Zoovio Market/);
  assert.match(mods!.answer, /PetBot IA/);
  assert.match(mods!.answer, /Zoovio Vet/);
  assert.match(mods!.answer, /Zoovio Admin/);

  const clinicalLimit = retrievePetBotKnowledge('¿Puedes darme un diagnóstico o receta?', 'owner');
  assert.ok(clinicalLimit);
  assert.match(clinicalLimit!.answer, /no diagnostica/);

  // Store-only entry should not leak to owner
  const storeLeak = retrievePetBotKnowledge('¿Cómo importar csv al catálogo?', 'owner');
  assert.equal(storeLeak, null);
  const storeOk = retrievePetBotKnowledge('¿Cómo importar csv al catálogo?', 'store');
  assert.ok(storeOk);

  const vetReview = retrievePetBotKnowledge('¿Cómo funciona el borrador SOAP y la firma?', 'vet');
  assert.ok(vetReview);
  assert.match(vetReview!.answer, /sin enviar expedientes a IA externa/);
});

test('attachments support TSV/MD locally and honestly guide users on DOCX/XLSX', () => {
  const docx = validatePetBotAttachment({ name: 'lista.docx', size: 1024 }, 'store');
  assert.equal(docx.ok, false);
  if (!docx.ok) {
    assert.match(docx.error, /DOCX\/XLSX/);
    assert.match(docx.error, /CSV|TSV|JSON|PDF/);
  }

  const xlsxOwner = validatePetBotAttachment({ name: 'examenes.xlsx', size: 2048 }, 'owner');
  assert.equal(xlsxOwner.ok, false);
  if (!xlsxOwner.ok) {
    assert.match(xlsxOwner.error, /PDF|imagen/);
  }

  const tsv = validatePetBotAttachment({ name: 'catalogo.tsv', size: 512 }, 'store');
  assert.equal(tsv.ok, true);
  if (tsv.ok) {
    assert.equal(tsv.preview.isStructuredLocalCatalog, true);
    assert.equal(tsv.preview.canAnalyzeRemotely, false);
  }

  const md = validatePetBotAttachment({ name: 'productos.md', size: 512 }, 'store');
  assert.equal(md.ok, true);

  const parsedTsv = parseStoreCatalogText(
    'nombre\tprecio\tstock\nCollar Reflectivo\t28000\t12',
    'text/tab-separated-values',
    []
  );
  assert.equal(parsedTsv.items.length, 1);
  assert.equal(parsedTsv.items[0].name, 'Collar Reflectivo');
  assert.equal(parsedTsv.items[0].priceCop, 28000);
});

test('regression & privacy contracts stay intact in UI components', () => {
  const widgetSrc = fs.readFileSync(path.resolve('src/components/PetBotWidget.tsx'), 'utf8');
  assert.match(widgetSrc, /placeholderOwner:\s*'Preguntar a PetBot IA'/);
  assert.match(widgetSrc, /const generalUnavailable = Boolean\\(localToolsOnly\\);/);
  assert.match(widgetSrc, /vetToolsEnabled && !localToolsOnly/);
  assert.match(widgetSrc, /Preguntas generales/);
  assert.match(widgetSrc, /Trabajo clínico/);
  assert.match(widgetSrc, /allowRemoteTranscription:\s*portalMode !== 'vet'/);

  const vetToolsSrc = fs.readFileSync(path.resolve('src/components/zoovioVet/VetPetBotTools.tsx'), 'utf8');
  assert.match(vetToolsSrc, /allowRemoteTranscription:\s*false/);
});
