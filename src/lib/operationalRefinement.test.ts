import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createExclusiveAttempt, isJournalEnvelope, isSafeCacheKey, arrayOrEmpty, objectOrEmpty, timestampParts, isPermissionDenied, removeBucket, safeDownloadName, previewFileKind } from './operationalRefinement';
import { findHighlightRanges, searchActivePetHistory, type PredictiveHistoryItem } from './predictiveSearch';
test('exclusive auth attempt blocks a second action until release',()=>{
 const gate=createExclusiveAttempt(); assert.ok(gate.begin()); assert.equal(gate.begin(),false); assert.ok(gate.isActive()); gate.end(); assert.ok(gate.begin());
});
test('journal rejects unknown actions and malformed timestamps or IDs',()=>{
 const valid={opId:'op1',kind:'delete_record',createdAtIso:'2026-12-05T08:00:00Z'};
 assert.ok(isJournalEnvelope(valid)); for(const patch of [{kind:'unexpected'},{opId:''},{createdAtIso:'invalid'}]) assert.equal(isJournalEnvelope({...valid,...patch}),false);
});
test('cache shape guards and dangerous keys',()=>{
 assert.deepEqual(arrayOrEmpty({} as unknown as string[]),[]); assert.deepEqual(objectOrEmpty([] as unknown as Record<string,string>),{});
 for(const key of ['__proto__','constructor','prototype']) assert.equal(isSafeCacheKey(key),false); assert.ok(isSafeCacheKey('record-id'));
});
test('timestamp nanoseconds represent negative milliseconds correctly',()=>{
 assert.deepEqual(timestampParts(-1),{ms:-1,seconds:-1,nanoseconds:999000000});
 assert.deepEqual(timestampParts(1234),{ms:1234,seconds:1,nanoseconds:234000000});
});
test('revocation removes only affected bucket and stable absent buckets',()=>{
 const data={a:[1],b:[2]}; assert.deepEqual(removeBucket(data,'a'),{b:[2]}); assert.equal(removeBucket(data,'c'),data);
 assert.ok(isPermissionDenied({code:'firestore/permission-denied'})); assert.equal(isPermissionDenied({code:'unavailable'}),false);
});
test('file previews check declared MIME and magic bytes, reject active content',()=>{
 const pdf='data:application/pdf;base64,'+btoa('%PDF-1.7');
 assert.equal(previewFileKind(pdf,'application/pdf'),'pdf'); assert.equal(previewFileKind(pdf,'image/png'),null);
 assert.equal(previewFileKind('data:application/pdf;base64,'+btoa('<html>bad</html>'),'application/pdf'),null);
 assert.equal(previewFileKind('data:image/svg+xml;base64,'+btoa('<svg/>'),'image/svg+xml'),null);
 assert.equal(previewFileKind('data:image/png;base64,'+btoa('\x89PNG\r\n\x1a\n'),'image/png'),'image');
 assert.equal(safeDownloadName('a/b\u202epdf'),'a_b_pdf'); assert.equal(safeDownloadName('...'),'documento-zoovio-pet');
});
test('highlight ranges preserve UTF16 positions after emoji',()=>{
 assert.deepEqual(findHighlightRanges('🐾Vacuna',['vacuna']),[{start:2,end:8}]);
 assert.deepEqual(findHighlightRanges('🐾 Vacuna',['🐾']),[{start:0,end:2}]);
});
test('predictive search retains total matches and ranked visible highlights',()=>{
 const base={key:'a',id:'a',source:'record',petId:'p',petName:'Luna',kind:'registro',kindLabel:'Registro',title:'Vacuna',typeLabel:'Vacuna',categoryLabel:'Vacuna',date:'2026-12-05',clinic:'Clínica',notes:'Control vacuna',followUp:'',statusLabel:'',hasFile:false} as PredictiveHistoryItem;
 const result=searchActivePetHistory([base,{...base,key:'b',id:'b',title:'Consulta de vacuna'}],'vacuna',1);
 assert.equal(result.totalMatches,2); assert.equal(result.matches.length,1); assert.equal(result.matches[0].item.id,'a'); assert.deepEqual(result.matches[0].titleHighlights,[{start:0,end:6}]);
});

test('plain attachment preview accepts only UTF-8 text and never a different MIME',async()=>{
 const { decodedPreviewText } = await import('./operationalRefinement');
 const payload = 'data:text/plain;base64,' + Buffer.from('Vacuna de prueba <b>texto</b> 🐾').toString('base64');
 assert.equal(decodedPreviewText(payload,'text/plain'),'Vacuna de prueba <b>texto</b> 🐾');
 assert.equal(decodedPreviewText(payload,'text/html'),null);
 assert.equal(decodedPreviewText('data:text/plain;base64,AA==','text/plain'),null);
 assert.equal(decodedPreviewText('data:text/plain;base64,/w==','text/plain'),null);
});
