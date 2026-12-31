import React, { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { VetPetBotTools } from '../../src/components/zoovioVet/VetPetBotTools';
import type { VetClinicalAccessHelpers, VetClinicPatientSummary } from '../../src/components/zoovioVet/vetWorkspaceTypes';
import '../../src/index.css';
import '../../src/premium-ui.css';

const patients: VetClinicPatientSummary[] = [
  { petId: 'demo_pet_luna', petName: 'Luna Demo', species: 'Perro', breed: 'Mestiza', ownerId: 'owner_demo', ownerName: 'Tutor Demo', zoovioId: 'ZV-LUNA', sourceLabel: 'Autorización clínica sintética', isOwnedPet: false, hasActiveGrant: true },
  { petId: 'demo_pet_milo', petName: 'Milo Demo', species: 'Gato', breed: 'Europeo', ownerId: 'owner_demo', ownerName: 'Tutor Demo', zoovioId: 'ZV-MILO', sourceLabel: 'Autorización clínica sintética', isOwnedPet: false, hasActiveGrant: true },
  { petId: 'demo_pet_koko', petName: 'Koko Demo', species: 'Conejo', breed: 'Belier', ownerId: 'owner_demo', ownerName: 'Tutor Demo', zoovioId: 'ZV-KOKO', sourceLabel: 'Autorización clínica sintética', isOwnedPet: false, hasActiveGrant: true },
  { petId: 'demo_pet_denied', petName: 'Nina No autorizada', species: 'Perro', breed: 'Criolla', ownerId: 'other_owner', ownerName: 'Otro tutor', zoovioId: 'ZV-NINA', sourceLabel: 'Sin autorización', isOwnedPet: false, hasActiveGrant: false },
];

const access = {
  activeRole: 'medico_veterinario',
  activeBranchId: 'main',
  activeOperatorName: 'Veterinaria Demo',
  clinicActive: true,
  canPerform: (action: string, patient?: VetClinicPatientSummary | null) => {
    const allowed = action !== 'access_patient_emr' || patient?.petId !== 'demo_pet_denied';
    return { allowed, code: allowed ? 'allowed' : 'missing_patient_grant', title: allowed ? 'Permitido' : 'Sin autorización', message: allowed ? '' : 'El paciente no tiene autorización activa.' };
  },
} as unknown as VetClinicalAccessHelpers;

function Fixture() {
  const [destination, setDestination] = useState('');
  return <>
    <VetPetBotTools
      patients={patients}
      activePatientId="demo_pet_luna"
      clinicId="clinic_demo"
      clinicName="Clínica Demo"
      access={access}
      timeline={{}}
      onOpen={(section, petId) => setDestination(`${section}:${petId || ''}`)}
    />
    <p aria-label="Destino local">{destination}</p>
  </>;
}

createRoot(document.getElementById('root')!).render(<Fixture />);
