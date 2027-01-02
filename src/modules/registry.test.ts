import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { resolveAccessDecision } from '../lib/accessControl.ts';
import {
  canAccessModule,
  getAuthorizedModules,
  resolveActiveModuleId,
  resolveClinicForMedicationPlan,
  ZOOVIO_MODULES,
} from './registry.ts';
import type { Clinic } from '../types/zoovioPet.ts';
import { Timestamp } from 'firebase/firestore';

describe('Zoovio official five-module registry & access matrix', () => {
  it('defines exactly the five official platform modules', () => {
    assert.deepEqual(
      ZOOVIO_MODULES.map((m) => m.id),
      [
        'zoovio_pet',
        'zoovio_tiendas',
        'petbot_ia',
        'zoovio_vet',
        'zoovio_admin',
      ]
    );
  });

  it('grants owners Zoovio Pet, Market & PetBot IA — never Vet or Admin', () => {
    const decision = resolveAccessDecision({
      authReady: true,
      hasUser: true,
      isEmailVerified: true,
      profileResolved: true,
      portalMode: 'owner',
      userAccountType: 'owner',
      vetApprovalStatus: 'none',
      hasVetRegistration: false,
      hasClinicsOwned: false,
      isAdminUser: false,
    });

    const ids = getAuthorizedModules(decision, false).map((m) => m.id);
    assert.deepEqual(ids, ['zoovio_pet', 'zoovio_tiendas', 'petbot_ia']);
    assert.equal(canAccessModule('zoovio_health', decision, false), true);
    assert.equal(canAccessModule('zoovio_connect', decision, false), true);
    assert.equal(canAccessModule('zoovio_vet', decision, false), false);
    assert.equal(canAccessModule('zoovio_admin', decision, false), false);
  });

  it('grants store accounts only Zoovio Market and never clinical or owner modules', () => {
    const decision = resolveAccessDecision({
      authReady: true,
      hasUser: true,
      isEmailVerified: true,
      profileResolved: true,
      portalMode: 'owner',
      userAccountType: 'store',
      vetApprovalStatus: 'none',
      hasVetRegistration: false,
      hasClinicsOwned: false,
      isAdminUser: false,
    });
    const ids = getAuthorizedModules(decision, false).map((m) => m.id);
    assert.deepEqual(ids, ['zoovio_tiendas']);
    assert.equal(canAccessModule('zoovio_health', decision, false), false);
    assert.equal(canAccessModule('zoovio_pet', decision, false), false);
    assert.equal(canAccessModule('zoovio_vet', decision, false), false);
  });

  it('locks unapproved vet applicant behind vet_status_gate without granting vet clinical or admin modules', () => {
    const decision = resolveAccessDecision({
      authReady: true,
      hasUser: true,
      isEmailVerified: true,
      profileResolved: true,
      portalMode: 'vet',
      userAccountType: 'vet',
      vetApprovalStatus: 'pendiente_revision',
      hasVetRegistration: true,
      hasClinicsOwned: false,
      isAdminUser: false,
    });

    assert.equal(decision.screen, 'vet_status_gate');
    assert.equal(canAccessModule('zoovio_admin', decision, false), false);
    assert.equal(canAccessModule('zoovio_pet', decision, false), false);
  });

  it('grants approved veterinary clinic access to Zoovio Vet, Market & PetBot IA while retaining internal Health/Connect capabilities', () => {
    const decision = resolveAccessDecision({
      authReady: true,
      hasUser: true,
      isEmailVerified: true,
      profileResolved: true,
      portalMode: 'vet',
      userAccountType: 'vet',
      vetApprovalStatus: 'aprobado',
      hasVetRegistration: true,
      hasClinicsOwned: true,
      isAdminUser: false,
    });

    const ids = getAuthorizedModules(decision, false).map((m) => m.id);
    assert.ok(ids.includes('zoovio_vet'));
    assert.equal(ids.includes('zoovio_health'), false);
    assert.equal(ids.includes('zoovio_connect'), false);
    assert.equal(canAccessModule('zoovio_health', decision, false), true);
    assert.equal(canAccessModule('zoovio_connect', decision, false), true);
    assert.ok(ids.includes('zoovio_tiendas'));
    assert.ok(ids.includes('petbot_ia'));
    assert.equal(ids.includes('zoovio_admin'), false);
  });

  it('grants verified admin access only through official module definitions', () => {
    const decision = resolveAccessDecision({
      authReady: true,
      hasUser: true,
      isEmailVerified: true,
      profileResolved: true,
      portalMode: 'owner',
      userAccountType: 'owner',
      vetApprovalStatus: 'aprobado',
      hasVetRegistration: false,
      hasClinicsOwned: true,
      isAdminUser: true,
    });

    const ids = getAuthorizedModules(decision, true).map((m) => m.id);
    assert.ok(ids.includes('zoovio_admin'));
    assert.ok(ids.every((id) => ZOOVIO_MODULES.some((module) => module.id === id)));
    assert.equal(ids.includes('zoovio_health'), false);
    assert.equal(ids.includes('zoovio_connect'), false);
    assert.equal(canAccessModule('zoovio_admin', decision, true), true);
  });

  it('never resolves zoovio_admin for non-admin even if adminConsoleOpen flag is tampered', () => {
    assert.equal(
      resolveActiveModuleId({
        adminConsoleOpen: true,
        isAdminUser: false,
        portalMode: 'owner',
        ownerTab: 'inicio',
      }),
      'zoovio_pet'
    );
    assert.equal(
      resolveActiveModuleId({
        adminConsoleOpen: true,
        isAdminUser: true,
        portalMode: 'owner',
        ownerTab: 'inicio',
      }),
      'zoovio_admin'
    );
    assert.equal(
      resolveActiveModuleId({
        adminConsoleOpen: false,
        tiendasOpen: true,
        isAdminUser: false,
        portalMode: 'owner',
        ownerTab: 'inicio',
      }),
      'zoovio_tiendas'
    );
  });
});

describe('resolveClinicForMedicationPlan', () => {
  const sampleClinics: Clinic[] = [
    {
      id: 'clinic_1',
      ownerId: 'vet_uid_1',
      name: 'Clínica Bosque Verde',
      specialty: 'Medicina general',
      address: 'Calle 72 # 10-20',
      city: 'Bogotá',
      hours: '08:00 - 18:00',
      clinicContact: '+573001112233',
      vetName: 'Dra. Camila Restrepo',
      avatarUrl: '',
      isActive: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
    {
      id: 'clinic_2',
      ownerId: 'vet_uid_2',
      name: 'Hospital Veterinario Norte',
      specialty: 'Urgencias',
      address: 'Av. 19 # 120-15',
      city: 'Bogotá',
      hours: '24 horas',
      clinicContact: '+573004445566',
      vetName: 'Dr. Mateo Gómez',
      avatarUrl: '',
      isActive: true,
      createdAt: Timestamp.now(),
      updatedAt: Timestamp.now(),
    },
  ];

  it('prefers exact clinicOwnerId match over fallback', () => {
    const res = resolveClinicForMedicationPlan(
      { clinicOwnerId: 'vet_uid_2', prescribedBy: 'Otro' },
      sampleClinics
    );
    assert.equal(res.matchedBy, 'clinicOwnerId');
    assert.equal(res.clinic?.id, 'clinic_2');
  });

  it('matches prescriber name with accents normalized when clinicOwnerId is absent', () => {
    const res = resolveClinicForMedicationPlan(
      { prescribedBy: 'Dr. Mateo Gomez' },
      sampleClinics
    );
    assert.equal(res.matchedBy, 'prescribedBy');
    assert.equal(res.clinic?.id, 'clinic_2');
  });

  it('falls back to first active clinic when prescriber does not match directly', () => {
    const res = resolveClinicForMedicationPlan(
      { prescribedBy: 'Médico externo' },
      sampleClinics
    );
    assert.equal(res.matchedBy, 'fallback');
    assert.equal(res.clinic?.id, 'clinic_1');
  });

  it('returns none when clinic directory is empty', () => {
    const res = resolveClinicForMedicationPlan({ prescribedBy: 'Dra. Camila' }, []);
    assert.equal(res.matchedBy, 'none');
    assert.equal(res.clinic, null);
  });
});

describe('active navigation reflects the destination', () => {
  const base = { adminConsoleOpen: false, isAdminUser: true, ownerTab: 'inicio' as const };
  it('keeps Health and Connect as internal workspace routes, then Vet on dashboard', () => {
    assert.equal(resolveActiveModuleId({...base, portalMode:'vet', vetSection:'historia'}), 'zoovio_health');
    for (const vetSection of ['seguimientos', 'mensajes'] as const) {
      assert.equal(resolveActiveModuleId({...base, portalMode:'vet', vetSection}), 'zoovio_connect');
    }
    assert.equal(resolveActiveModuleId({...base, portalMode:'vet', vetSection:'dashboard'}), 'zoovio_vet');
  });
  it('does not let a stale timeline override a return to Pet', () => {
    assert.equal(resolveActiveModuleId({...base, portalMode:'owner', ownerIntentModule:'zoovio_pet', expedienteViewMode:'timeline'}), 'zoovio_pet');
  });
});
