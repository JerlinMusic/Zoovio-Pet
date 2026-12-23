import assert from 'node:assert/strict';
import test from 'node:test';
import {createLatestOperationGate} from './latestOperationGate';

test('closing or changing context discards previous completions even after returning to the same patient', async () => {
  const gate=createLatestOperationGate();
  const updates:string[]=[];
  let release!:()=>void;
  const slow=new Promise<void>(resolve=>{release=resolve});
  const isFirst=gate.begin();
  const old=slow.then(()=>{if(isFirst())updates.push('paciente original, respuesta obsoleta');});
  gate.invalidate(); // another patient, role or account
  gate.invalidate(); // back to original patient
  const isNew=gate.begin();
  if(isNew()) updates.push('solicitud actual');
  release();await old;
  assert.deepEqual(updates,['solicitud actual']);
  gate.invalidate(); // close modal
  assert.equal(isNew(),false);
});

test('a new request in the same modal supersedes earlier generation errors and successes', () => {
  const gate=createLatestOperationGate(),first=gate.begin(),second=gate.begin();
  assert.equal(first(),false);
  assert.equal(second(),true);
});
