import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { pushRecentId, toggleFavoriteId } from './workspaceMemory.ts';

describe('workspaceMemory helpers', () => {
  it('toggles favorite IDs without duplicates and respects order', () => {
    let state = { favorites: [] as string[], recents: [] as string[] };
    state = toggleFavoriteId(state, 'pet:luna');
    state = toggleFavoriteId(state, 'sec:expediente');
    assert.deepEqual(state.favorites, ['sec:expediente', 'pet:luna']);

    state = toggleFavoriteId(state, 'pet:luna');
    assert.deepEqual(state.favorites, ['sec:expediente']);
  });

  it('caps favorites at 12 and recents at 6', () => {
    let state = { favorites: [] as string[], recents: [] as string[] };
    for (let i = 0; i < 16; i += 1) {
      state = toggleFavoriteId(state, `fav:${i}`);
    }
    assert.equal(state.favorites.length, 12);
    assert.equal(state.favorites[0], 'fav:15');

    for (let i = 0; i < 10; i += 1) {
      state = pushRecentId(state, `rec:${i}`);
    }
    assert.equal(state.recents.length, 6);
    assert.equal(state.recents[0], 'rec:9');
  });

  it('moves repeated recent item to front without duplication', () => {
    let state = { favorites: [] as string[], recents: ['a', 'b', 'c'] };
    state = pushRecentId(state, 'c');
    assert.deepEqual(state.recents, ['c', 'a', 'b']);
  });
});
