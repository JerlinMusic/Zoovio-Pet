import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, writeBatch, serverTimestamp, Timestamp, updateDoc } from 'firebase/firestore';

test('RC3 invitation cannot be bypassed at the Firebase admission boundary', { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async () => {
  const env = await initializeTestEnvironment({ projectId: 'demo-zoovio-admission', firestore:{rules:readFileSync('firestore.rules','utf8')} });
  const email = 'owner@example.test', code = 'ZV-TUT-ABCDEFGHJKLMNPQR';
  const account = (uid:string, mail=email, verified=true) => env.authenticatedContext(uid,{email:mail,email_verified:verified}).firestore();
  const profile = (uid:string, role='owner') => ({ uid, displayName:'Tutor Demo', photoURL:'', accountType:role, preferredPortal:role, vetApprovalStatus:'none', privacyPolicyAccepted:true, createdAt:serverTimestamp(), updatedAt:serverTimestamp() });
  const claim = (db:ReturnType<typeof account>, uid:string, value=code, role='owner', participantId='part1') => {
    const batch = writeBatch(db);
    batch.set(doc(db,'pilotAdmissions',uid),{participantId, code:value, role, createdAt:serverTimestamp()});
    batch.update(doc(db,'pilotParticipants',participantId),{uid, updatedAt:serverTimestamp(),updatedAtIso:new Date().toISOString()});
    batch.set(doc(db,'users',uid), profile(uid,role));
    return batch.commit();
  };
  const seedStatus = async (status:string) => env.withSecurityRulesDisabled(ctx => updateDoc(doc(ctx.firestore(),'pilotParticipants','part1'),{status}));
  try {
    await env.withSecurityRulesDisabled(async ctx => {
      const db=ctx.firestore(), now=Timestamp.now();
      await setDoc(doc(db,'pilotParticipants','part1'), {email,displayName:'Tutor Demo',participantType:'owner',status:'invitado',inviteCode:code,cohortTag:'cohort',invitedByUid:'admin',createdAtIso:new Date().toISOString(),updatedAtIso:new Date().toISOString(),createdAt:now,updatedAt:now});
      await setDoc(doc(db,'pilotEnrollment',email),{participantId:'part1'});
      await setDoc(doc(db,'users','legacy'),{uid:'legacy',displayName:'Existing account'});
    });
    const invited=account('invited');
    await assertFails(setDoc(doc(invited,'users','invited'),profile('invited')));
    await assertFails(getDoc(doc(invited,'pilotParticipants','part1')));
    await assertSucceeds(getDoc(doc(invited,'pilotEnrollment',email)));
    await assertFails(claim(invited,'invited','ZV-TUT-AAAAAAAAAAAAAAAA'));
    await assertFails(claim(account('wrongEmail','wrong@example.test'),'wrongEmail'));
    await assertFails(claim(account('unverified',email,false),'unverified'));
    await assertFails(claim(invited,'invited',code,'vet'));
    await assertFails(setDoc(doc(env.authenticatedContext('sms',{phone_number:'+16505550123',firebase:{sign_in_provider:'phone'}}).firestore(),'users','sms'),profile('sms')));
    await seedStatus('pausado'); await assertFails(claim(invited,'invited'));
    await seedStatus('revocado'); await assertFails(claim(invited,'invited'));
    await seedStatus('invitado'); await assertSucceeds(claim(invited,'invited'));
    await assertSucceeds(getDoc(doc(invited,'users','invited')));
    await assertFails(getDoc(doc(invited,'pilotAdmissions','invited')));
    await assertFails(claim(account('replay'),'replay'));
    await assertFails(updateDoc(doc(invited,'pilotParticipants','part1'),{status:'activo',updatedAt:serverTimestamp()}));
    await assertSucceeds(getDoc(doc(account('legacy','existing@example.test'),'users','legacy')));
    // Veterinary and institutional admission are distinct, cannot create an owner profile.
    const vetEmail = 'vet@example.test', vetCode = 'ZV-VET-ABCDEFGHJKLMNPQR';
    const staffEmail = 'staff@example.test';
    await env.withSecurityRulesDisabled(async ctx => {
      const db = ctx.firestore();
      await setDoc(doc(db, 'pilotParticipants', 'vetpart'), {email:vetEmail,participantType:'vet_independent',status:'invitado',inviteCode:vetCode});
      await setDoc(doc(db, 'pilotEnrollment', vetEmail), {participantId:'vetpart'});
      await setDoc(doc(db, 'clinics', 'clinic1'), {ownerId:'clinicOwner',isActive:true});
      await setDoc(doc(db, 'vetRegistrations', 'clinicOwner'), {approvalStatus:'aprobado'});
      await setDoc(doc(db, 'clinicInvites','staffInvite'), {invitedEmail:staffEmail,status:'pendiente',clinicId:'clinic1',clinicOwnerId:'clinicOwner'});
      await setDoc(doc(db, 'pets','privatePet'), {ownerId:'invited',name:'Private fixture'});
    });
    const vet = account('vet',vetEmail);
    await assertFails(claim(vet,'vet',vetCode,'owner','vetpart'));
    await assertSucceeds(claim(vet,'vet',vetCode,'vet','vetpart'));
    const staff = account('staff',staffEmail);
    await assertFails(setDoc(doc(staff,'users','staff'), {...profile('staff','owner'),clinicInviteId:'staffInvite'}));
    await assertFails(setDoc(doc(account('wrongStaff','other@example.test'),'users','wrongStaff'), {...profile('wrongStaff','vet'),clinicInviteId:'staffInvite'}));
    await assertFails(getDoc(doc(staff,'pets','privatePet')));
    await assertSucceeds(setDoc(doc(staff,'users','staff'), {...profile('staff','vet'),clinicInviteId:'staffInvite'}));
    await assertFails(getDoc(doc(staff,'pets','privatePet')));

  } finally { await env.cleanup(); }
});
