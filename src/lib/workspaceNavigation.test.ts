import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createInitialWorkspaceNavState,
  workspaceNavigationReducer,
} from './workspaceNavigation';

test('createInitialWorkspaceNavState starts at inicio + records with minimal mounted set', () => {
  const initial = createInitialWorkspaceNavState();
  assert.equal(initial.activeTab, 'inicio');
  assert.deepEqual(initial.visitedTabs, ['inicio']);
  assert.equal(initial.expedienteView, 'records');
  assert.deepEqual(initial.visitedExpedienteViews, ['records']);
});

test('selecting an already active tab returns exact same state reference (no-op bailout)', () => {
  const initial = createInitialWorkspaceNavState();
  const next = workspaceNavigationReducer(initial, {
    type: 'SELECT_OWNER_TAB',
    target: 'inicio',
  });
  assert.equal(next, initial);
});

test('switching tabs tracks visitedTabs without duplicates and retains previously mounted tabs', () => {
  let state = createInitialWorkspaceNavState();
  state = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'pasaporte',
  });
  assert.equal(state.activeTab, 'pasaporte');
  assert.deepEqual(state.visitedTabs, ['inicio', 'pasaporte']);

  state = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'reservas',
  });
  assert.equal(state.activeTab, 'reservas');
  assert.deepEqual(state.visitedTabs, ['inicio', 'pasaporte', 'reservas']);

  state = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'pasaporte',
  });
  assert.equal(state.activeTab, 'pasaporte');
  assert.deepEqual(state.visitedTabs, ['inicio', 'pasaporte', 'reservas']);
});

test('navigating to timeline target switches activeTab to inicio and opens timeline subview', () => {
  let state = createInitialWorkspaceNavState();
  state = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'chat',
  });
  state = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'timeline',
  });
  assert.equal(state.activeTab, 'inicio');
  assert.equal(state.expedienteView, 'timeline');
  assert.deepEqual(state.visitedExpedienteViews, ['records', 'timeline']);

  const bailout = workspaceNavigationReducer(state, {
    type: 'SELECT_OWNER_TAB',
    target: 'timeline',
  });
  assert.equal(bailout, state);
});

test('SELECT_EXPEDIENTE_VIEW bails out on duplicate selection and preserves activeTab', () => {
  let state = createInitialWorkspaceNavState();
  const sameRecords = workspaceNavigationReducer(state, {
    type: 'SELECT_EXPEDIENTE_VIEW',
    view: 'records',
  });
  assert.equal(sameRecords, state);

  state = workspaceNavigationReducer(state, {
    type: 'SELECT_EXPEDIENTE_VIEW',
    view: 'timeline',
  });
  assert.equal(state.expedienteView, 'timeline');
  assert.deepEqual(state.visitedExpedienteViews, ['records', 'timeline']);

  const sameTimeline = workspaceNavigationReducer(state, {
    type: 'SELECT_EXPEDIENTE_VIEW',
    view: 'timeline',
  });
  assert.equal(sameTimeline, state);
});

// Simplificación estructural aprobada por Jerlin (2026-12-26): menús
// principales cortos sin eliminar destinos; lo secundario cuelga de su
// sección hermana y sigue en la búsqueda.
import {
  secondarySiblingTabs,
  ZOOVIO_PET_ALL_SECTIONS,
  ZOOVIO_PET_NAV_GROUPS,
  ZOOVIO_PET_SECONDARY_PARENT,
  ZOOVIO_STORE_MARKET_SECTION,
  ZOOVIO_STORE_NAV_GROUPS,
  ZOOVIO_VET_ALL_SECTIONS,
  ZOOVIO_VET_NAV_GROUPS,
  ZOOVIO_VET_SECONDARY_PARENT,
} from './workspaceNavigation';

test('menús principales: clínica 4/15, propietario 4/10, tienda 4/10', () => {
  const count = (groups: readonly { items: readonly unknown[] }[]) =>
    groups.reduce((sum, group) => sum + group.items.length, 0);
  assert.equal(ZOOVIO_VET_NAV_GROUPS.length, 4);
  assert.equal(count(ZOOVIO_VET_NAV_GROUPS), 15);
  assert.equal(ZOOVIO_PET_NAV_GROUPS.length, 4);
  assert.equal(count(ZOOVIO_PET_NAV_GROUPS), 10);
  assert.equal(ZOOVIO_STORE_NAV_GROUPS.length, 4);
  assert.equal(count(ZOOVIO_STORE_NAV_GROUPS), 10);
});

test('ningún destino se elimina: todas las secciones siguen registradas', () => {
  assert.equal(ZOOVIO_PET_ALL_SECTIONS.length, 13);
  assert.equal(ZOOVIO_VET_ALL_SECTIONS.length, 21);
  const petIds = new Set(ZOOVIO_PET_ALL_SECTIONS.map((s) => s.id));
  for (const id of ['peso_bienestar', 'calendario', 'pasaporte', 'adopciones'] as const) {
    assert.ok(petIds.has(id), id);
  }
  const vetIds = new Set(ZOOVIO_VET_ALL_SECTIONS.map((s) => s.id));
  for (const id of ['triaje', 'diagnosticos', 'vacunacion', 'imagenologia', 'odontograma', 'consentimientos'] as const) {
    assert.ok(vetIds.has(id), id);
  }
  assert.ok(!ZOOVIO_STORE_NAV_GROUPS.some((g) => g.items.some((i) => i.id === 'market')));
  assert.equal(ZOOVIO_STORE_MARKET_SECTION.id, 'market');
});

test('cada sección secundaria cuelga de una principal visible', () => {
  const petPrimary = new Set(ZOOVIO_PET_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id)));
  for (const parent of Object.values(ZOOVIO_PET_SECONDARY_PARENT)) {
    assert.ok(parent && petPrimary.has(parent), String(parent));
  }
  const vetPrimary = new Set(ZOOVIO_VET_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id)));
  for (const parent of Object.values(ZOOVIO_VET_SECONDARY_PARENT)) {
    assert.ok(parent && vetPrimary.has(parent), String(parent));
  }
  assert.ok(!vetPrimary.has('triaje'));
  assert.equal(ZOOVIO_VET_SECONDARY_PARENT.triaje, 'dashboard');
});

test('secondarySiblingTabs pone principal y secundarias en una fila', () => {
  const tabs = secondarySiblingTabs('peso_bienestar', ZOOVIO_PET_SECONDARY_PARENT, ZOOVIO_PET_ALL_SECTIONS);
  assert.deepEqual(tabs.map((t) => t.id), ['nutricion', 'peso_bienestar']);
  const fromParent = secondarySiblingTabs('consultas', ZOOVIO_VET_SECONDARY_PARENT, ZOOVIO_VET_ALL_SECTIONS);
  assert.deepEqual(fromParent.map((t) => t.id), ['consultas', 'diagnosticos', 'vacunacion']);
  assert.deepEqual(
    secondarySiblingTabs('mascotas', ZOOVIO_PET_SECONDARY_PARENT, ZOOVIO_PET_ALL_SECTIONS),
    [],
  );
});

test('etiquetas del menú sin jerga ni siglas internas', () => {
  const labels = [
    ...ZOOVIO_PET_NAV_GROUPS.flatMap((g) => [g.label, ...g.items.map((i) => i.label)]),
    ...ZOOVIO_VET_NAV_GROUPS.flatMap((g) => [g.label, ...g.items.map((i) => i.label)]),
    ...ZOOVIO_STORE_NAV_GROUPS.flatMap((g) => [g.label, ...g.items.map((i) => i.label)]),
  ].join(' ');
  for (const jargon of ['Dashboard', 'HCE', 'Kardex', 'KPI', 'RBAC', 'Bóveda', 'Coordinación', 'General']) {
    assert.ok(!labels.includes(jargon), jargon);
  }
});

test('paridad tienda: Zoovio Market · Tienda con catálogo, productos, servicios, pedidos y facturas', () => {
  assert.deepEqual(
    ZOOVIO_STORE_NAV_GROUPS.map((g) => g.label),
    ['Mi tienda', 'Catálogo', 'Pedidos', 'Ventas'],
  );
  const ids = ZOOVIO_STORE_NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));
  for (const id of ['resumen', 'tienda', 'catalogo', 'inventario', 'servicios', 'pedidos', 'facturas', 'logistica', 'ventas'] as const) {
    assert.ok(ids.includes(id), id);
  }
  // Paridad estructural con Vet y Pet: 4 grupos desplegables por rol.
  assert.equal(ZOOVIO_STORE_NAV_GROUPS.length, ZOOVIO_VET_NAV_GROUPS.length);
  assert.equal(ZOOVIO_STORE_NAV_GROUPS.length, ZOOVIO_PET_NAV_GROUPS.length);
});
