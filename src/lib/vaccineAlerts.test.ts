import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateTomorrowAppointments,
  evaluateUpcomingVaccines,
  extractNextVaccineDueDateFromNotes,
  getDaysUntilLocalDate,
  isAppointmentScheduledForTomorrow,
} from './vaccineAlerts';
import type { Appointment, MedicalRecord, Pet, PetDocument } from '../types/zoovioPet';

const fakeTs = {
  toDate: () => new Date(0),
  toMillis: () => 0,
  seconds: 0,
  nanoseconds: 0,
} as unknown as Pet['createdAt'];

function makePet(id: string, name: string): Pet {
  return {
    id,
    ownerId: 'uid_1',
    name,
    species: 'Perro',
    breed: 'Mestizo',
    birthDate: '2022-05-10',
    weightKg: 12,
    sex: 'Hembra',
    microchip: '',
    neutered: true,
    photoUrl: '',
    emergencyContact: '',
    notes: '',
    createdAt: fakeTs,
    updatedAt: fakeTs,
  };
}

test('extractNextVaccineDueDateFromNotes handles both underscore and camelCase prefixes with trailing text', () => {
  assert.equal(
    extractNextVaccineDueDateFromNotes('__next_vaccine__:2026-11-26 Lote 123'),
    '2026-11-26'
  );
  assert.equal(
    extractNextVaccineDueDateFromNotes('__nextVaccine__:2026-12-01'),
    '2026-12-01'
  );
  assert.equal(extractNextVaccineDueDateFromNotes('__sample__'), '');
  assert.equal(extractNextVaccineDueDateFromNotes('Sin fecha'), '');
});

test('evaluateUpcomingVaccines strictly enforces < 7 days (0..6 days) when leadDays is 7 across records and vaccine documents', () => {
  const now = new Date(2026, 10, 21, 9, 30, 0); // 2026-11-21 local
  const pets = [makePet('p1', 'Luna')];

  const recordsByPet: Record<string, MedicalRecord[]> = {
    p1: [
      {
        id: 'rec_in_6d',
        petId: 'p1',
        ownerId: 'uid_1',
        category: 'vacuna',
        title: 'Séxtuple',
        date: '2025-11-27',
        clinicOrVet: 'Vet Central',
        severityOrDose: 'Refuerzo',
        nextDueDate: '2026-11-27', // +6 days -> included
        status: 'vigente',
        notes: '',
        createdAt: fakeTs,
        updatedAt: fakeTs,
      },
      {
        id: 'rec_in_7d',
        petId: 'p1',
        ownerId: 'uid_1',
        category: 'vacuna',
        title: 'Bordetella',
        date: '2025-11-28',
        clinicOrVet: 'Vet Central',
        severityOrDose: 'Refuerzo',
        nextDueDate: '2026-11-28', // +7 days -> NOT < 7 days
        status: 'vigente',
        notes: '',
        createdAt: fakeTs,
        updatedAt: fakeTs,
      },
      {
        id: 'rec_completed',
        petId: 'p1',
        ownerId: 'uid_1',
        category: 'vacuna',
        title: 'Parvovirus',
        date: '2026-11-22',
        clinicOrVet: 'Vet Central',
        severityOrDose: 'Refuerzo',
        nextDueDate: '2026-11-22',
        status: 'completado', // completed -> excluded
        notes: '',
        createdAt: fakeTs,
        updatedAt: fakeTs,
      },
    ],
  };

  const docsByPet: Record<string, PetDocument[]> = {
    p1: [
      {
        id: 'doc_in_3d',
        petId: 'p1',
        ownerId: 'uid_1',
        title: 'Antirrábica anual',
        docType: 'carne_vacunas',
        availability: 'disponible',
        date: '2025-11-24',
        clinicSource: 'Clínica Norte',
        fileName: 'carne.pdf',
        mimeType: 'application/pdf',
        fileDataUrl: '',
        notes: '__next_vaccine__:2026-11-24 OCR verificado', // +3 days -> included
        createdAt: fakeTs,
        updatedAt: fakeTs,
      },
      {
        id: 'doc_sample',
        petId: 'p1',
        ownerId: 'uid_1',
        title: 'Ejemplo',
        docType: 'carne_vacunas',
        availability: 'disponible',
        date: '2025-11-23',
        clinicSource: '',
        fileName: '',
        mimeType: '',
        fileDataUrl: '',
        notes: '__sample__', // ignored
        createdAt: fakeTs,
        updatedAt: fakeTs,
      },
    ],
  };

  const results = evaluateUpcomingVaccines(pets, recordsByPet, 7, now, docsByPet);
  assert.equal(results.length, 2);
  assert.equal(results[0].recordId, 'doc_in_3d');
  assert.equal(results[0].sourceType, 'document');
  assert.equal(results[0].daysRemaining, 3);
  assert.equal(results[1].recordId, 'rec_in_6d');
  assert.equal(results[1].sourceType, 'record');
  assert.equal(results[1].daysRemaining, 6);
});

test('evaluateTomorrowAppointments identifies active appointments scheduled strictly for the next day', () => {
  const now = new Date(2026, 10, 21, 16, 45, 0); // 2026-11-21 -> tomorrow is 2026-11-22
  assert.equal(getDaysUntilLocalDate('2026-11-22', now), 1);

  const appts: Appointment[] = [
    {
      id: 'a_today',
      ownerId: 'u1',
      ownerName: 'Ana',
      petId: 'p1',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'c1',
      clinicName: 'Clínica Norte',
      clinicOwnerId: 'v1',
      packetId: '',
      reason: 'Control general',
      requestedDate: '2026-11-21',
      requestedTime: '18:00',
      status: 'confirmada',
      clinicNotes: '',
      ownerNotes: '',
    },
    {
      id: 'a_tomorrow_pm',
      ownerId: 'u1',
      ownerName: 'Ana',
      petId: 'p1',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'c1',
      clinicName: 'Clínica Norte',
      clinicOwnerId: 'v1',
      packetId: '',
      reason: 'Refuerzo vacuna',
      requestedDate: '2026-11-22',
      requestedTime: '14:30',
      status: 'confirmada',
      clinicNotes: '',
      ownerNotes: '',
    },
    {
      id: 'a_tomorrow_am',
      ownerId: 'u1',
      ownerName: 'Ana',
      petId: 'p2',
      petName: 'Milo',
      petSpecies: 'Gato',
      clinicId: 'c2',
      clinicName: 'Centro Vet',
      clinicOwnerId: 'v2',
      packetId: '',
      reason: 'Limpieza dental',
      requestedDate: '2026-11-22',
      requestedTime: '09:00',
      status: 'solicitada',
      clinicNotes: '',
      ownerNotes: '',
    },
    {
      id: 'a_tomorrow_cancelled',
      ownerId: 'u1',
      ownerName: 'Ana',
      petId: 'p1',
      petName: 'Luna',
      petSpecies: 'Perro',
      clinicId: 'c1',
      clinicName: 'Clínica Norte',
      clinicOwnerId: 'v1',
      packetId: '',
      reason: 'Cancelada',
      requestedDate: '2026-11-22',
      requestedTime: '11:00',
      status: 'cancelada',
      clinicNotes: '',
      ownerNotes: '',
    },
  ];

  assert.equal(isAppointmentScheduledForTomorrow(appts[1], now), true);
  assert.equal(isAppointmentScheduledForTomorrow(appts[3], now), false);

  const tomorrowList = evaluateTomorrowAppointments(appts, now);
  assert.equal(tomorrowList.length, 2);
  assert.equal(tomorrowList[0].appointmentId, 'a_tomorrow_am');
  assert.equal(tomorrowList[1].appointmentId, 'a_tomorrow_pm');
});

import { evaluateVaccineRecordWarning } from './vaccineAlerts';

test('evaluateVaccineRecordWarning flags vaccine entries without attachment or with approaching/overdue due date', () => {
  const now = new Date(2026, 10, 22, 10, 0, 0); // 2026-11-22 local

  const missingFileOnly = evaluateVaccineRecordWarning(
    {
      typeLabel: 'Vacuna',
      hasFile: false,
      followUp: '2027-06-01',
    },
    now
  );
  assert.equal(missingFileOnly.hasWarning, true);
  assert.equal(missingFileOnly.missingAttachment, true);
  assert.equal(missingFileOnly.isDueSoonOrOverdue, false);
  assert.equal(missingFileOnly.summaryText, 'Sin archivo adjunto');

  const dueSoonWithFile = evaluateVaccineRecordWarning(
    {
      typeLabel: 'Vacuna',
      hasFile: true,
      fileDataUrl: 'data:application/pdf;base64,abc',
      followUp: '2026-11-27',
    },
    now
  );
  assert.equal(dueSoonWithFile.hasWarning, true);
  assert.equal(dueSoonWithFile.missingAttachment, false);
  assert.equal(dueSoonWithFile.isDueSoonOrOverdue, true);
  assert.equal(dueSoonWithFile.severity, 'danger');
  assert.equal(dueSoonWithFile.summaryText, 'Vence en 5 días');

  const bothIssues = evaluateVaccineRecordWarning(
    {
      typeLabel: 'Vacuna',
      hasFile: false,
      followUp: '2026-12-10',
    },
    now
  );
  assert.equal(bothIssues.hasWarning, true);
  assert.equal(bothIssues.summaryText, 'Sin archivo adjunto · Vence en 18 días');

  const okVaccine = evaluateVaccineRecordWarning(
    {
      typeLabel: 'Vacuna',
      hasFile: true,
      fileDataUrl: 'data:image/png;base64,xyz',
      followUp: '2027-10-01',
    },
    now
  );
  assert.equal(okVaccine.hasWarning, false);

  const nonVaccine = evaluateVaccineRecordWarning(
    {
      typeLabel: 'Consulta',
      hasFile: false,
      followUp: '2026-11-23',
    },
    now
  );
  assert.equal(nonVaccine.hasWarning, false);
});
