import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveJourneyContext} from './unifiedJourney';
const scope={petId:'luna',ownerId:'u1',clinicId:'c1',clinicOwnerId:'v1'};
const appointment={...scope,id:'a1',branchId:'b1',packetId:'p1',reason:'Control',status:'confirmada'};
const packet={...scope,id:'p1',reason:'Control',summaryNotes:'Notas del tutor',status:'activo'};
const base={...scope,appointmentId:'a1',branchId:'b1',canRead:true,appointments:[appointment],packets:[packet]};
test('reuses exact appointment and explicitly linked preparation without creating records',()=>{
 assert.deepEqual(resolveJourneyContext(base),{appointment,packet});
 assert.equal(resolveJourneyContext({...base,appointmentId:'missing'}),undefined);
 assert.equal(resolveJourneyContext({...base,canRead:false}),undefined);
});
test('rejects patient, owner, clinic, branch and restricted staff mismatch',()=>{
 for(const patch of [{petId:'milo'},{ownerId:'u2'},{clinicId:'c2'},{clinicOwnerId:'v2'},{branchId:'b2'},{allowedBranchIds:['b2']}]) assert.equal(resolveJourneyContext({...base,...patch}),undefined);
 assert.equal(resolveJourneyContext({...base,appointments:[{...appointment,status:'completada'}]}),undefined);
});
test('never substitutes unrelated, archived or unlinked packets',()=>{
 for(const p of [{...packet,id:'p2'},{...packet,petId:'milo'},{...packet,clinicId:'c2'},{...packet,ownerId:'u2'},{...packet,status:'archivado'}]) assert.equal(resolveJourneyContext({...base,packets:[p]})?.packet,undefined);
 assert.equal(resolveJourneyContext({...base,appointments:[{...appointment,packetId:''}]})?.packet,undefined);
});
