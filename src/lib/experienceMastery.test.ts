import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveMasterySelection, findCurrentHistoryEntry} from './experienceMastery';
test('appointment survives tool navigation in the same clinical scope', () => assert.equal(resolveMasterySelection({id:'a1',scope:'u:c:b:p:r'},'u:c:b:p:r'),'a1'));
test('appointment never follows a different patient, branch, clinic, operator or role', () => {
  for (const scope of ['u:c:b:q:r','u:c:d:p:r','u:d:b:p:r','v:c:b:p:r','u:c:b:p:s']) assert.equal(resolveMasterySelection({id:'a1',scope:'u:c:b:p:r'},scope),'');
});
test('no implicit appointment selection', () => assert.equal(resolveMasterySelection(null,'u:c:b:p:r'),''));
const current = [{key:'same',petId:'p1',fileDataUrl:'fresh'},{key:'same',petId:'p2',fileDataUrl:'other'}];
test('history resolves current record, never stale selected document', () => assert.equal(findCurrentHistoryEntry({key:'same',petId:'p1'},'p1',current)?.fileDataUrl,'fresh'));
test('history rejects result from another active pet even when keys match', () => assert.equal(findCurrentHistoryEntry({key:'same',petId:'p1'},'p2',current),undefined));
test('history rejects removed record or missing active pet', () => {
  assert.equal(findCurrentHistoryEntry({key:'gone',petId:'p1'},'p1',current),undefined);
  assert.equal(findCurrentHistoryEntry({key:'same',petId:'p1'},'',current),undefined);
});
