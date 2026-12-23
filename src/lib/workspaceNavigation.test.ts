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
