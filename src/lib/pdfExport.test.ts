import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPetClinicalPdf } from './pdfExport.ts';

// 1x1 PNG pixel data URL for testing embedded cover photo
const SAMPLE_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('buildPetClinicalPdf generates valid PDF with cover page, photo, emergency contact, active medications table, weight chart, and vaccine table', async () => {
  const { blob, filename } = buildPetClinicalPdf({
    petName: 'Luna Sofía',
    speciesLabel: 'Perro',
    breed: 'Labrador Mestizo',
    sex: 'Hembra',
    birthDate: '2022-05',
    latestWeightKg: 19.4,
    microchip: '900118000492175',
    neutered: true,
    passportCode: 'PP-LUNA-01',
    ownerDisplayName: 'Jerlin Murillo',
    authorizedContactNote: 'María Pérez (cuidadora) · 300 444 9812',
    habitualClinicLine: 'Clínica Bosque Verde',
    emergencyContactLine: 'Carlos (Hermano) 310 555 0142',
    allergies: ['Pollo'],
    chronicConditions: [],
    permanentMedications: ['Omeprazol 10 mg'],
    activeMedications: [
      {
        name: 'Amoxicilina veterinaria',
        dosage: '1 tableta',
        schedule: '08:00, 20:00 (cada 12 h)',
        prescribedBy: 'Dra. Camila Ríos',
        instructions: 'Administrar después de comer',
        status: 'Plan activo',
      },
    ],
    photoUrl: SAMPLE_PNG_DATA_URL,
    growthPoints: [
      { date: '2026-03-10', weightKg: 18.2, label: 'Control anual' },
      { date: '2026-07-15', weightKg: 18.9, label: 'Revisión nutricional' },
      { date: '2026-11-10', weightKg: 19.4, label: 'Chequeo preventivo' },
    ],
    growthDeltaKg: 1.2,
    entries: [
      {
        title: 'Vacuna antirrábica',
        typeLabel: 'Vacuna',
        date: '2026-03-10',
        clinic: 'Clínica Bosque Verde',
        statusLabel: 'Archivo disponible',
        followUp: '2027-03-10',
      },
      {
        title: 'Chequeo preventivo',
        typeLabel: 'Consulta',
        date: '2026-11-10',
        clinic: 'Clínica Bosque Verde',
        statusLabel: 'Registrada por el tutor',
        weightKg: 19.4,
        notes: 'Mucosas rosadas, hidratación adecuada.',
        followUp: '2027-05-10',
      },
    ],
  });

  assert.equal(filename, 'Zoovio-Pet-Historial-luna-sofia.pdf');
  assert.ok(blob.size > 3000, 'Expected substantial PDF byte size');

  const rawText = await blob.text();
  assert.ok(rawText.startsWith('%PDF-'), 'Expected valid PDF header');
  assert.ok(
    rawText.includes('DATOS DE CONTACTO DE EMERGENCIA'),
    'Expected prominent emergency contact section on cover page'
  );
  assert.ok(
    rawText.includes('Carlos (Hermano) 310 555 0142') ||
      rawText.includes('Carlos \\(Hermano\\) 310 555 0142'),
    'Expected emergency contact phone/name on cover page'
  );
  assert.ok(
    rawText.includes('Jerlin Murillo'),
    'Expected owner display name on cover page'
  );
  assert.ok(
    rawText.includes('Medicamentos activos'),
    'Expected dedicated active medications table heading in PDF stream'
  );
  assert.ok(
    rawText.includes('Amoxicilina veterinaria') && rawText.includes('Omeprazol 10 mg'),
    'Expected both active medication plan and permanent medication in active medications table'
  );
  assert.ok(
    rawText.includes('Tabla resumen de vacunas'),
    'Expected vaccine summary table heading in PDF stream'
  );
  assert.ok(
    rawText.includes('de peso') && rawText.includes('18.2') && rawText.includes('19.4'),
    'Expected weight graph axis/labels and weight measurements in PDF stream'
  );
  assert.ok(rawText.includes('Vacuna antir'), 'Expected vaccine row in table');

  // Verify empty baseline produces smaller PDF than populated cover+meds+graph+table PDF
  const emptyPdf = buildPetClinicalPdf({
    petName: 'Luna Sofía',
    speciesLabel: 'Perro',
    birthDate: '2022-05',
    growthPoints: [],
    growthDeltaKg: null,
    entries: [],
  });
  assert.ok(blob.size > emptyPdf.blob.size, 'Expected populated PDF to be larger than empty baseline');
});
