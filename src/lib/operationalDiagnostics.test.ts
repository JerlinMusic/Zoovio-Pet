import assert from 'node:assert/strict';
import test from 'node:test';
import { operationFailureDiagnostic, serverErrorDiagnostic, slowRouteDiagnostic, timedOperationalRoute } from './operationalDiagnostics';

test('redacts provider messages, private paths, tokens, payloads and arbitrary error codes', () => {
  const privateData = 'Ficha de Luna | https://private.example/link | token ficticio';
  const err = Object.assign(new Error(privateData), { code: privateData, stack: privateData, payload: { note: privateData } });
  assert.deepEqual(serverErrorDiagnostic('api/chat', 502, err), {event:'server_error',scope:'api/chat',status:502,code:'unspecified'});
  assert.deepEqual(serverErrorDiagnostic(privateData, 999, { code: 'EADDRINUSE' }), {event:'server_error',scope:'other',status:500,code:'EADDRINUSE'});
});

test('does not invoke untrusted error getters', () => {
  let touched = false;
  const error = Object.defineProperty({},'code',{get(){touched=true;return 'EACCES';}});
  assert.equal(serverErrorDiagnostic('startup',500,error).code,'unspecified');
  assert.equal(touched,false);
});

test('logs only slow allowlisted routes and a safe latency band without URLs', () => {
  assert.equal(timedOperationalRoute('POST','/api/chat'),'chat');
  assert.equal(timedOperationalRoute('POST','/api/chat?private=demo'),undefined);
  assert.equal(timedOperationalRoute('GET','/api/chat'),undefined);
  assert.equal(slowRouteDiagnostic('chat',200,1199),null);
  assert.equal(slowRouteDiagnostic('patient/demo',200,2500),null);
  assert.deepEqual(slowRouteDiagnostic('chat',502,2900),{event:'slow_request',route:'chat',status:502,latencyBand:'1.2-3s'});
  assert.equal(slowRouteDiagnostic('chat',200,18900)?.latencyBand,'10s+');
});

test('classifies clinical operations without logging paths, identifiers or query strings', () => {
  const clinicalId = 'Luna-Demo%20archivo-privado';
  assert.equal(timedOperationalRoute('GET', `/api/files/clinical/${clinicalId}/download`), 'clinical_download');
  assert.equal(timedOperationalRoute('DELETE', `/api/files/clinical/${clinicalId}`), 'clinical_delete');
  assert.equal(timedOperationalRoute('GET', `/api/files/clinical/${clinicalId}/download?token=demo`), undefined);
  assert.equal(timedOperationalRoute('POST', '/api/files/clinical/upload'), 'clinical_upload');
  assert.equal(timedOperationalRoute('POST', '/api/vet/patient-lookup-request'), 'vet_patient_lookup');
  assert.deepEqual(operationFailureDiagnostic('clinical_download', 403), {
    event: 'operation_failed', route: 'clinical_download', status: 403, code: 'access_denied',
  });
  assert.deepEqual(operationFailureDiagnostic('clinical_upload', 503), {
    event: 'operation_failed', route: 'clinical_upload', status: 503, code: 'service_error',
  });
  assert.equal(operationFailureDiagnostic('clinical_download', 200), null);
  assert.equal(operationFailureDiagnostic('clinical_download', 404), null);
  assert.equal(operationFailureDiagnostic('clinical_download', 999), null);
  assert.equal(operationFailureDiagnostic(`/patients/${clinicalId}`, 403), null);
});

test('retains fixed database diagnostics without SQL or bound values', () => {
  const err = Object.assign(new Error('SELECT private columns'), { detail: 'tutor@example.test', params: ['Name'] });
  assert.deepEqual(serverErrorDiagnostic('db/pet-summary', 500, err), {
    event: 'server_error', scope: 'db/pet-summary', status: 500, code: 'unspecified',
  });
});
