import { jsPDF } from 'jspdf';
import { calculateAgeLabel } from './files';

export interface PdfGrowthPoint {
  date: string;
  weightKg: number;
  label: string;
}

export interface PdfHistoryEntry {
  title: string;
  typeLabel: string;
  date: string;
  clinic: string;
  statusLabel: string;
  weightKg?: number;
  notes?: string;
  followUp?: string;
  fileName?: string;
  sample?: boolean;
}

export interface PdfActiveMedication {
  name: string;
  dosage?: string;
  schedule?: string;
  prescribedBy?: string;
  instructions?: string;
  status?: string;
  source?: string;
}

export interface PetClinicalPdfInput {
  petName: string;
  speciesLabel: string;
  breed?: string;
  sex?: string;
  birthDate: string;
  latestWeightKg?: number;
  microchip?: string;
  neutered?: boolean;
  passportCode?: string;
  ownerDisplayName?: string;
  authorizedContactNote?: string;
  habitualClinicLine?: string;
  emergencyContactLine?: string;
  allergies?: string[];
  noKnownAllergies?: boolean;
  chronicConditions?: string[];
  permanentMedications?: string[];
  activeMedications?: PdfActiveMedication[];
  photoUrl?: string;
  growthPoints: PdfGrowthPoint[];
  growthDeltaKg: number | null;
  entries: PdfHistoryEntry[];
}

function formatKg(weight?: number | null): string {
  if (typeof weight !== 'number' || !Number.isFinite(weight) || weight <= 0) return '';
  return `${Number(weight.toFixed(2))} kg`;
}

function sanitizePdfText(input: string): string {
  return input
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF\n]/g, ' ')
    .trim();
}

function detectImageFormat(dataUrl: string): 'JPEG' | 'PNG' | null {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) return 'JPEG';
  if (dataUrl.startsWith('data:image/png')) return 'PNG';
  return null;
}

export function buildPetClinicalPdf(input: PetClinicalPdfInput): {
  blob: Blob;
  filename: string;
} {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 18;

  let y = 0;

  const drawHeaderBar = (isFirstPage: boolean) => {
    if (isFirstPage) {
      doc.setFillColor(24, 63, 51); // #183f33
      doc.rect(0, 0, pageWidth, 27, 'F');

      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(17);
      doc.text('Zoovio Pet', marginX, 12);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.text('Historial médico veterinario completo', marginX, 19.5);

      const issuedDate = new Date().toISOString().slice(0, 10);
      doc.setFontSize(9);
      const rightHeader = input.passportCode
        ? `ID ${input.passportCode} · Emitido: ${issuedDate}`
        : `Emitido: ${issuedDate}`;
      doc.text(sanitizePdfText(rightHeader), pageWidth - marginX, 19.5, { align: 'right' });
      y = 34;
    } else {
      doc.setFillColor(24, 63, 51);
      doc.rect(0, 0, pageWidth, 12, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(sanitizePdfText(`Zoovio Pet · Historial médico de ${input.petName}`), marginX, 8);
      y = 20;
    }
  };

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      drawHeaderBar(false);
    }
  };

  const drawSectionHeading = (title: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(24, 63, 51);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 2.5;
    doc.setDrawColor(220, 228, 218); // #dce4da
    doc.setLineWidth(0.4);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 6;
  };

  // Merge structured active medications and passport permanent medications cleanly
  const mergedActiveMedications: PdfActiveMedication[] = [];
  const seenMedNames = new Set<string>();
  for (const med of input.activeMedications || []) {
    const cleanName = med.name?.trim();
    if (!cleanName) continue;
    const key = cleanName.toLocaleLowerCase('es');
    if (seenMedNames.has(key)) continue;
    seenMedNames.add(key);
    mergedActiveMedications.push(med);
  }
  for (const perm of input.permanentMedications || []) {
    const cleanPerm = perm.trim();
    if (!cleanPerm) continue;
    const key = cleanPerm.toLocaleLowerCase('es');
    if (seenMedNames.has(key)) continue;
    seenMedNames.add(key);
    mergedActiveMedications.push({
      name: cleanPerm,
      dosage: 'Uso continuo / permanente',
      schedule: 'Según indicación',
      prescribedBy: input.habitualClinicLine || 'Pasaporte clínico',
      instructions: 'Medicación permanente declarada en ficha',
      status: 'Activo',
      source: 'Pasaporte',
    });
  }

  // ===== PAGE 1: CUSTOM COVER PAGE (PHOTOGRAPH & EMERGENCY CONTACT) =====
  const issuedDate = new Date().toISOString().slice(0, 10);
  const photoFormat = input.photoUrl ? detectImageFormat(input.photoUrl) : null;
  const hasPhoto = Boolean(photoFormat && input.photoUrl);

  const ageLabel = calculateAgeLabel(input.birthDate);
  const birthSummary =
    input.birthDate && input.birthDate !== 'Sin fecha' && ageLabel !== input.birthDate
      ? `${ageLabel} (nac. ${input.birthDate})`
      : ageLabel;
  const weightText = formatKg(input.latestWeightKg) || 'No registrado';
  const breedLabel = input.breed && input.breed !== 'Por completar' ? input.breed : 'No especificada';
  const sexLabel = input.sex || 'No especificado';
  const sterilizedLabel =
    typeof input.neutered === 'boolean'
      ? input.neutered
        ? 'Esterilizado'
        : 'No esterilizado'
      : 'No especificado';

  const consultationsCount = input.entries.filter((e) => e.typeLabel === 'Consulta').length;
  const vaccinesCount = input.entries.filter((e) => e.typeLabel === 'Vacuna').length;
  const examsCount = input.entries.filter((e) => e.typeLabel === 'Examen').length;
  const otherDocsCount = Math.max(
    0,
    input.entries.length - consultationsCount - vaccinesCount - examsCount
  );

  // Top editorial cover band
  doc.setFillColor(24, 63, 51); // #183f33
  doc.rect(0, 0, pageWidth, 56, 'F');

  // Subtle accent strip below banner
  doc.setFillColor(234, 88, 12); // #ea580c
  doc.rect(0, 56, pageWidth, 2.2, 'F');

  doc.setTextColor(214, 232, 223);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text('ZOOVIO PET · EXPEDIENTE MÉDICO VETERINARIO', marginX, 15);

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(24);
  const coverTitleLines = doc.splitTextToSize(sanitizePdfText(input.petName), contentWidth - 46) as string[];
  doc.text(coverTitleLines.slice(0, 2), marginX, 29);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  doc.setTextColor(224, 238, 230);
  doc.text(
    sanitizePdfText(`${input.speciesLabel} · ${breedLabel} · ${sexLabel}`),
    marginX,
    coverTitleLines.length > 1 ? 45 : 39
  );

  // Passport / Issue badge on top-right of cover header
  doc.setFontSize(9);
  doc.setTextColor(255, 255, 255);
  if (input.passportCode) {
    doc.setFont('helvetica', 'bold');
    doc.text(sanitizePdfText(`ID ${input.passportCode}`), pageWidth - marginX, 15, { align: 'right' });
  }
  doc.setFont('helvetica', 'normal');
  doc.text(`Emitido: ${issuedDate}`, pageWidth - marginX, 21.5, { align: 'right' });

  y = 68;

  // Featured Pet Photo + Clinical Identity Panel on Cover Page
  const coverProfileHeight = 68;
  doc.setFillColor(246, 247, 241); // #f6f7f1
  doc.setDrawColor(214, 224, 214);
  doc.setLineWidth(0.4);
  doc.roundedRect(marginX, y, contentWidth, coverProfileHeight, 3.5, 3.5, 'FD');

  const photoBoxSize = 56;
  const photoBoxX = marginX + 6;
  const photoBoxY = y + 6;

  // Photo frame
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(195, 210, 198);
  doc.roundedRect(photoBoxX, photoBoxY, photoBoxSize, photoBoxSize, 3, 3, 'FD');

  if (hasPhoto && input.photoUrl && photoFormat) {
    try {
      doc.addImage(
        input.photoUrl,
        photoFormat,
        photoBoxX + 1.5,
        photoBoxY + 1.5,
        photoBoxSize - 3,
        photoBoxSize - 3,
        undefined,
        'FAST'
      );
    } catch {
      // Fallback monogram if image fails to decode
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(26);
      doc.setTextColor(24, 63, 51);
      doc.text(
        sanitizePdfText(input.petName.slice(0, 1).toUpperCase() || 'M'),
        photoBoxX + photoBoxSize / 2,
        photoBoxY + 32,
        { align: 'center' }
      );
    }
  } else {
    doc.setFillColor(232, 240, 234);
    doc.roundedRect(photoBoxX + 2, photoBoxY + 2, photoBoxSize - 4, photoBoxSize - 4, 2.5, 2.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(26);
    doc.setTextColor(24, 63, 51);
    doc.text(
      sanitizePdfText(input.petName.slice(0, 1).toUpperCase() || 'M'),
      photoBoxX + photoBoxSize / 2,
      photoBoxY + 31,
      { align: 'center' }
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(72, 99, 87);
    doc.text('Sin fotografía cargada', photoBoxX + photoBoxSize / 2, photoBoxY + 42, {
      align: 'center',
    });
  }

  const metaColX = photoBoxX + photoBoxSize + 8;
  const metaColW = pageWidth - marginX - metaColX - 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(24, 63, 51);
  doc.text('FICHA DE IDENTIFICACIÓN', metaColX, y + 11);

  doc.setDrawColor(214, 224, 214);
  doc.line(metaColX, y + 13.5, metaColX + metaColW, y + 13.5);

  const coverMetaPairs: Array<[string, string]> = [
    ['Edad / Nacimiento', birthSummary],
    ['Peso actual', weightText],
    ['Esterilización', sterilizedLabel],
    ['Microchip', input.microchip || 'No registrado'],
    [
      'Registros clínicos',
      `${consultationsCount} consultas · ${vaccinesCount} vacunas · ${examsCount} exámenes · ${otherDocsCount} otros`,
    ],
    ['Medicamentos activos', `${mergedActiveMedications.length}`],
  ];

  let metaY = y + 20;
  for (const [label, val] of coverMetaPairs) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(72, 99, 87);
    doc.text(sanitizePdfText(`${label}:`), metaColX, metaY);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(32, 57, 47);
    const valLines = doc.splitTextToSize(sanitizePdfText(val), metaColW - 35) as string[];
    doc.text(valLines[0] || '', metaColX + 35, metaY);
    metaY += 7.2;
  }

  y += coverProfileHeight + 10;

  // Highlighted Emergency Contact Callout Card on Cover Page
  const emergencyText =
    input.emergencyContactLine?.trim() || 'No se ha registrado un teléfono de emergencia en el pasaporte.';
  const ownerText = input.ownerDisplayName?.trim() || 'Tutor responsable Zoovio Pet';
  const clinicText = input.habitualClinicLine?.trim() || 'No registrada';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  const emergencyValLines = doc.splitTextToSize(
    sanitizePdfText(emergencyText),
    contentWidth - 14
  ) as string[];
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  const authorizedLines = input.authorizedContactNote?.trim()
    ? (doc.splitTextToSize(
        sanitizePdfText(`Contacto autorizado: ${input.authorizedContactNote.trim()}`),
        contentWidth - 14
      ) as string[])
    : [];
  const emergencyCardH =
    36 + emergencyValLines.length * 5.4 + authorizedLines.length * 4.6;

  doc.setFillColor(255, 247, 237); // #fff7ed warm urgent surface
  doc.setDrawColor(234, 88, 12); // #ea580c orange border
  doc.setLineWidth(0.75);
  doc.roundedRect(marginX, y, contentWidth, emergencyCardH, 3.5, 3.5, 'FD');

  // Top orange header inside emergency card
  doc.setFillColor(234, 88, 12);
  doc.roundedRect(marginX, y, contentWidth, 9.5, 3, 3, 'F');
  doc.rect(marginX, y + 5, contentWidth, 4.5, 'F'); // square bottom corners of banner

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.setTextColor(255, 255, 255);
  doc.text('DATOS DE CONTACTO DE EMERGENCIA', marginX + 5, y + 6.5);

  let emY = y + 16;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.8);
  doc.setTextColor(154, 52, 18); // #9a3412 dark orange
  doc.text('TELÉFONO / CONTACTO PRINCIPAL DE EMERGENCIA:', marginX + 6, emY);
  emY += 5.5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(124, 45, 18);
  for (const line of emergencyValLines) {
    doc.text(line, marginX + 6, emY);
    emY += 5.4;
  }

  emY += 2;
  doc.setDrawColor(253, 186, 116);
  doc.setLineWidth(0.35);
  doc.line(marginX + 6, emY - 2, pageWidth - marginX - 6, emY - 2);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(32, 57, 47);
  doc.text(sanitizePdfText(`Tutor responsable: ${ownerText}`), marginX + 6, emY + 3.2);
  emY += 5.5;

  for (const line of authorizedLines) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(72, 99, 87);
    doc.text(line, marginX + 6, emY + 2.5);
    emY += 4.6;
  }

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(72, 99, 87);
  doc.text(sanitizePdfText(`Veterinaria habitual: ${clinicText}`), marginX + 6, emY + 3);

  y += emergencyCardH + 9;

  // Clinical alerts banner (Allergies, Chronic, Active Medications count) on Cover Page
  const clinicalNotes: string[] = [];
  if (input.allergies && input.allergies.length > 0) {
    clinicalNotes.push(`Alergias: ${input.allergies.join(', ')}`);
  } else if (input.noKnownAllergies) {
    clinicalNotes.push('Alergias: Sin alergias conocidas declaradas');
  }
  if (input.chronicConditions && input.chronicConditions.length > 0) {
    clinicalNotes.push(`Condiciones crónicas: ${input.chronicConditions.join(', ')}`);
  }
  if (mergedActiveMedications.length > 0) {
    clinicalNotes.push(
      `Medicamentos activos (${mergedActiveMedications.length}): ${mergedActiveMedications
        .map((m) => m.name)
        .join(', ')}`
    );
  }

  if (clinicalNotes.length > 0) {
    const alertJoined = clinicalNotes.join('\n');
    const alertLines = doc.splitTextToSize(sanitizePdfText(alertJoined), contentWidth - 10) as string[];
    const boxH = 12 + alertLines.length * 4.6;
    if (y + boxH <= bottomLimit) {
      doc.setFillColor(242, 247, 243);
      doc.setDrawColor(205, 220, 210);
      doc.setLineWidth(0.35);
      doc.roundedRect(marginX, y, contentWidth, boxH, 3, 3, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(24, 63, 51);
      doc.text('ALERTAS CLÍNICAS Y TRATAMIENTOS VIGENTES', marginX + 5, y + 6.5);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.8);
      doc.setTextColor(32, 57, 47);
      doc.text(alertLines, marginX + 5, y + 12);
    }
  }

  // ===== PAGE 2+: DETAILED CLINICAL REPORT =====
  doc.addPage();
  drawHeaderBar(false);

  // 2. Vector Weight Evolution Graph + Weight Summary
  drawSectionHeading('Gráfico de evolución de peso');

  if (input.growthPoints.length === 0) {
    ensureSpace(14);
    doc.setFillColor(248, 250, 248);
    doc.setDrawColor(228, 235, 228);
    doc.roundedRect(marginX, y, contentWidth, 12, 2, 2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(72, 99, 87);
    doc.text(
      'No hay mediciones de peso registradas todavía para graficar la evolución.',
      marginX + 4,
      y + 7.5
    );
    y += 18;
  } else {
    const chartBoxHeight = 58;
    ensureSpace(chartBoxHeight + 18);

    // Chart outer container
    doc.setFillColor(251, 252, 249);
    doc.setDrawColor(220, 228, 218);
    doc.roundedRect(marginX, y, contentWidth, chartBoxHeight, 2.5, 2.5, 'FD');

    const padLeft = 18;
    const padRight = 10;
    const padTop = 9;
    const padBottom = 13;
    const plotX = marginX + padLeft;
    const plotY = y + padTop;
    const plotW = contentWidth - padLeft - padRight;
    const plotH = chartBoxHeight - padTop - padBottom;

    const weights = input.growthPoints.map((p) => p.weightKg);
    const rawMin = Math.min(...weights);
    const rawMax = Math.max(...weights);
    const span = Math.max(0.8, rawMax - rawMin);
    const yMin = Math.max(0, Math.floor((rawMin - span * 0.25) * 10) / 10);
    const yMax = Math.ceil((rawMax + span * 0.25) * 10) / 10;
    const yRange = Math.max(0.5, yMax - yMin);

    // Horizontal grid lines (4 intervals = 5 ticks)
    const gridSteps = 4;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    for (let step = 0; step <= gridSteps; step += 1) {
      const ratio = step / gridSteps;
      const gy = plotY + plotH - ratio * plotH;
      const val = yMin + ratio * yRange;
      doc.setDrawColor(step === 0 ? 195 : 228, step === 0 ? 208 : 235, step === 0 ? 198 : 228);
      doc.setLineWidth(step === 0 ? 0.35 : 0.22);
      doc.line(plotX, gy, plotX + plotW, gy);
      doc.setTextColor(72, 99, 87);
      doc.text(`${val.toFixed(1)} kg`, plotX - 2, gy + 1, { align: 'right' });
    }

    // Compute coordinates for each measurement point
    const totalPts = input.growthPoints.length;
    const coords = input.growthPoints.map((pt, idx) => {
      const px =
        totalPts === 1
          ? plotX + plotW / 2
          : plotX + (idx / (totalPts - 1)) * plotW;
      const py = plotY + plotH - ((pt.weightKg - yMin) / yRange) * plotH;
      return { px, py, pt };
    });

    // Subtle baseline tint polygons beneath line when >= 2 points
    if (coords.length >= 2) {
      doc.setDrawColor(34, 86, 67);
      doc.setLineWidth(0.75);
      for (let i = 0; i < coords.length - 1; i += 1) {
        const a = coords[i];
        const b = coords[i + 1];
        doc.line(a.px, a.py, b.px, b.py);
      }
    }

    // Plot point circles, weight labels, and X-axis date ticks
    const labelStride = totalPts > 7 ? Math.ceil(totalPts / 6) : 1;
    coords.forEach(({ px, py, pt }, idx) => {
      // Point marker
      doc.setFillColor(34, 86, 67);
      doc.setDrawColor(255, 255, 255);
      doc.setLineWidth(0.45);
      doc.circle(px, py, 1.45, 'FD');

      // Weight value callout above/below dot
      if (idx === 0 || idx === totalPts - 1 || idx % labelStride === 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7.5);
        doc.setTextColor(24, 63, 51);
        const valueY = py - 2.6 < plotY + 2 ? py + 4.5 : py - 2.5;
        doc.text(`${Number(pt.weightKg.toFixed(2))} kg`, px, valueY, { align: 'center' });
      }

      // X-axis date label
      if (idx === 0 || idx === totalPts - 1 || idx % labelStride === 0) {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(72, 99, 87);
        const align =
          totalPts > 1 && idx === 0
            ? 'left'
            : totalPts > 1 && idx === totalPts - 1
            ? 'right'
            : 'center';
        doc.text(sanitizePdfText(pt.date), px, plotY + plotH + 5.2, { align });
      }
    });

    y += chartBoxHeight + 4;

    // Summary stats bar under the weight graph
    const firstPt = input.growthPoints[0];
    const lastPt = input.growthPoints[input.growthPoints.length - 1];
    const deltaPrefix = input.growthDeltaKg !== null && input.growthDeltaKg > 0 ? '+' : '';
    const deltaLabel =
      input.growthDeltaKg !== null ? `${deltaPrefix}${input.growthDeltaKg} kg` : 'Medición única';

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(24, 63, 51);
    doc.text(
      sanitizePdfText(
        `Peso inicial (${firstPt.date}): ${formatKg(firstPt.weightKg)}   ·   Último (${lastPt.date}): ${formatKg(lastPt.weightKg)}   ·   Variación: ${deltaLabel}`
      ),
      marginX,
      y + 1
    );
    y += 6.5;

    // Concise measurement log rows
    doc.setFontSize(8.8);
    for (const point of input.growthPoints) {
      ensureSpace(5.5);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(72, 99, 87);
      doc.text(sanitizePdfText(`${point.date} · ${point.label}`), marginX, y);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(32, 57, 47);
      doc.text(sanitizePdfText(formatKg(point.weightKg)), pageWidth - marginX, y, {
        align: 'right',
      });
      y += 4.8;
    }

    y += 4;
  }

  // 2B. Separate Active Medications Table
  drawSectionHeading('Medicamentos activos');

  if (mergedActiveMedications.length === 0) {
    ensureSpace(12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(72, 99, 87);
    doc.text('No hay medicamentos activos registrados actualmente para esta mascota.', marginX, y);
    y += 8;
  } else {
    // 5-column layout totaling contentWidth (178mm)
    const medColWidths = [46, 36, 34, 34, 28];
    const medColX = [
      marginX,
      marginX + medColWidths[0],
      marginX + medColWidths[0] + medColWidths[1],
      marginX + medColWidths[0] + medColWidths[1] + medColWidths[2],
      marginX + medColWidths[0] + medColWidths[1] + medColWidths[2] + medColWidths[3],
    ];
    const medHeaders = ['Medicamento', 'Dosis', 'Horario / Frecuencia', 'Prescrito / Origen', 'Estado'];

    const drawMedTableHeader = () => {
      ensureSpace(12);
      doc.setFillColor(24, 63, 51);
      doc.rect(marginX, y, contentWidth, 7.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(255, 255, 255);
      medHeaders.forEach((hdr, i) => {
        doc.text(sanitizePdfText(hdr), medColX[i] + 2, y + 5.1);
      });
      y += 7.5;
    };

    drawMedTableHeader();

    mergedActiveMedications.forEach((med, rowIndex) => {
      const nameText = sanitizePdfText(med.name);
      const dosageText = sanitizePdfText(med.dosage || 'Según fórmula');
      const scheduleText = sanitizePdfText(med.schedule || 'No especificado');
      const originParts = [med.prescribedBy, med.instructions].filter(Boolean).join(' · ');
      const originText = sanitizePdfText(originParts || med.source || 'Tratamiento activo');
      const statusText = sanitizePdfText(med.status || 'Activo');

      const nameLines = doc.splitTextToSize(nameText, medColWidths[0] - 4) as string[];
      const dosageLines = doc.splitTextToSize(dosageText, medColWidths[1] - 4) as string[];
      const scheduleLines = doc.splitTextToSize(scheduleText, medColWidths[2] - 4) as string[];
      const originLines = doc.splitTextToSize(originText, medColWidths[3] - 4) as string[];
      const statusLines = doc.splitTextToSize(statusText, medColWidths[4] - 3) as string[];

      const maxLines = Math.max(
        1,
        nameLines.length,
        dosageLines.length,
        scheduleLines.length,
        originLines.length,
        statusLines.length
      );
      const rowHeight = maxLines * 4.2 + 3.4;

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        drawHeaderBar(false);
        drawMedTableHeader();
      }

      if (rowIndex % 2 === 0) {
        doc.setFillColor(246, 248, 245);
      } else {
        doc.setFillColor(255, 255, 255);
      }
      doc.setDrawColor(220, 228, 218);
      doc.setLineWidth(0.25);
      doc.rect(marginX, y, contentWidth, rowHeight, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(32, 57, 47);
      doc.text(nameLines, medColX[0] + 2, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(72, 99, 87);
      doc.text(dosageLines, medColX[1] + 2, y + 4.5);
      doc.text(scheduleLines, medColX[2] + 2, y + 4.5);
      doc.text(originLines, medColX[3] + 2, y + 4.5);

      doc.setFont('helvetica', 'bold');
      doc.setTextColor(24, 63, 51);
      doc.text(statusLines, medColX[4] + 1.5, y + 4.5);

      y += rowHeight;
    });

    y += 7;
  }

  // 3. Vaccine Summary Table
  drawSectionHeading('Tabla resumen de vacunas');

  const vaccineEntries = input.entries
    .filter((entry) => entry.typeLabel === 'Vacuna')
    .sort((a, b) => (b.date || '').localeCompare(a.date || ''));

  if (vaccineEntries.length === 0) {
    ensureSpace(12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(72, 99, 87);
    doc.text('No hay vacunas registradas en el historial de esta mascota.', marginX, y);
    y += 8;
  } else {
    // 5-column layout totaling contentWidth (~178mm)
    const colWidths = [56, 26, 44, 28, 24];
    const colX = [
      marginX,
      marginX + colWidths[0],
      marginX + colWidths[0] + colWidths[1],
      marginX + colWidths[0] + colWidths[1] + colWidths[2],
      marginX + colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3],
    ];
    const tableHeaders = ['Vacuna', 'Aplicación', 'Clínica / Vet', 'Próxima dosis', 'Estado'];

    const drawVaccineTableHeader = () => {
      ensureSpace(12);
      doc.setFillColor(24, 63, 51);
      doc.rect(marginX, y, contentWidth, 7.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.setTextColor(255, 255, 255);
      tableHeaders.forEach((hdr, i) => {
        doc.text(sanitizePdfText(hdr), colX[i] + 2, y + 5.1);
      });
      y += 7.5;
    };

    drawVaccineTableHeader();

    vaccineEntries.forEach((vac, rowIndex) => {
      const titleText = sanitizePdfText(vac.sample ? `${vac.title} (Ejemplo)` : vac.title);
      const dateText = sanitizePdfText(vac.date || 'Sin fecha');
      const clinicText = sanitizePdfText(vac.clinic || 'No registrada');
      const nextText = sanitizePdfText(vac.followUp || 'Por definir');
      const statusText = sanitizePdfText(vac.statusLabel || 'Registrada');

      const titleLines = doc.splitTextToSize(titleText, colWidths[0] - 4) as string[];
      const clinicLines = doc.splitTextToSize(clinicText, colWidths[2] - 4) as string[];
      const statusLines = doc.splitTextToSize(statusText, colWidths[4] - 3) as string[];
      const maxLines = Math.max(1, titleLines.length, clinicLines.length, statusLines.length);
      const rowHeight = maxLines * 4.2 + 3.4;

      if (y + rowHeight > bottomLimit) {
        doc.addPage();
        drawHeaderBar(false);
        drawVaccineTableHeader();
      }

      if (rowIndex % 2 === 0) {
        doc.setFillColor(246, 248, 245);
      } else {
        doc.setFillColor(255, 255, 255);
      }
      doc.setDrawColor(220, 228, 218);
      doc.setLineWidth(0.25);
      doc.rect(marginX, y, contentWidth, rowHeight, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.4);
      doc.setTextColor(32, 57, 47);
      doc.text(titleLines, colX[0] + 2, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(72, 99, 87);
      doc.text(dateText, colX[1] + 2, y + 4.5);
      doc.text(clinicLines, colX[2] + 2, y + 4.5);

      doc.setFont('helvetica', vac.followUp ? 'bold' : 'normal');
      doc.setTextColor(vac.followUp ? 24 : 107, vac.followUp ? 63 : 128, vac.followUp ? 51 : 118);
      doc.text(nextText, colX[3] + 2, y + 4.5);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(72, 99, 87);
      doc.text(statusLines, colX[4] + 1.5, y + 4.5);

      y += rowHeight;
    });

    y += 7;
  }

  // 4. Chronological Clinical & Medical Records
  drawSectionHeading('Historial clínico y documentos médicos');

  if (input.entries.length === 0) {
    ensureSpace(10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(72, 99, 87);
    doc.text('No hay consultas ni documentos registrados para esta mascota.', marginX, y);
    y += 8;
  } else {
    for (const entry of input.entries) {
      const metaParts = [
        entry.typeLabel,
        entry.date || 'Sin fecha',
        entry.clinic,
        entry.weightKg ? `Peso: ${formatKg(entry.weightKg)}` : '',
        entry.statusLabel,
      ].filter(Boolean);

      const metaText = sanitizePdfText(metaParts.join(' · '));
      const metaLines = doc.splitTextToSize(metaText, contentWidth - 4) as string[];

      const notesText = entry.notes ? sanitizePdfText(entry.notes) : '';
      const notesLines = notesText
        ? (doc.splitTextToSize(notesText, contentWidth - 4) as string[])
        : [];

      const fileLine = entry.fileName
        ? sanitizePdfText(`Archivo adjunto: ${entry.fileName}`)
        : '';
      const followUpLabel = entry.typeLabel === 'Vacuna' ? 'Próxima vacuna' : 'Próximo control';
      const followUpLine = entry.followUp
        ? sanitizePdfText(`${followUpLabel}: ${entry.followUp}`)
        : '';

      const blockHeight =
        7 +
        metaLines.length * 4.5 +
        (notesLines.length > 0 ? notesLines.length * 4.5 + 2 : 0) +
        (fileLine ? 5 : 0) +
        (followUpLine ? 5 : 0) +
        6;

      ensureSpace(Math.min(blockHeight, 60));

      // Title row
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(32, 57, 47);
      const titleBadge = entry.sample ? `${entry.title} (Ejemplo)` : entry.title;
      const titleLines = doc.splitTextToSize(sanitizePdfText(titleBadge), contentWidth - 36) as string[];
      doc.text(titleLines, marginX, y);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(34, 86, 67); // #225643
      doc.text(sanitizePdfText(entry.date || ''), pageWidth - marginX, y, { align: 'right' });

      y += Math.max(1, titleLines.length) * 5;

      // Metadata line
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(72, 99, 87);
      for (const line of metaLines) {
        ensureSpace(5);
        doc.text(line, marginX, y);
        y += 4.3;
      }

      // Notes
      if (notesLines.length > 0) {
        y += 1;
        doc.setTextColor(32, 57, 47);
        doc.setFontSize(9.5);
        for (const line of notesLines) {
          ensureSpace(5);
          doc.text(line, marginX, y);
          y += 4.5;
        }
      }

      if (fileLine) {
        ensureSpace(5);
        doc.setFontSize(9);
        doc.setTextColor(72, 99, 87);
        doc.text(fileLine, marginX, y);
        y += 4.5;
      }

      if (followUpLine) {
        ensureSpace(5);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(34, 86, 67);
        doc.text(followUpLine, marginX, y);
        y += 4.5;
      }

      y += 2;
      doc.setDrawColor(228, 235, 228); // #e4ebe4
      doc.setLineWidth(0.3);
      doc.line(marginX, y, pageWidth - marginX, y);
      y += 5.5;
    }
  }

  // Page numbers & footer on every page
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(107, 128, 118);
    doc.text(
      sanitizePdfText(`Zoovio Pet · Historial veterinario de ${input.petName}`),
      marginX,
      pageHeight - 9
    );
    doc.text(`Página ${page} de ${totalPages}`, pageWidth - marginX, pageHeight - 9, {
      align: 'right',
    });
  }

  const safeSlug = input.petName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'mascota';

  const filename = `Zoovio-Pet-Historial-${safeSlug}.pdf`;
  const blob = doc.output('blob');
  return { blob, filename };
}

export interface PetPassportPdfInput {
  petName: string;
  speciesLabel: string;
  breed: string;
  sex: string;
  birthDate: string;
  weightKg?: number;
  microchip: string;
  photoUrl?: string;
  passportCode: string;
  physicalTraits: string;
  ownerDisplayName: string;
  authorizedContactNote: string;
  emergencyContactLine: string;
  habitualClinicLine: string;
  allergies: string[];
  noKnownAllergies: boolean;
  chronicConditions: string[];
  permanentMedications: string[];
  vaccines: string[];
  qrDataUrl?: string;
  verificationUrl?: string;
}

export function buildPetPassportPdf(input: PetPassportPdfInput, options: { print?: boolean } = {}): {
  blob: Blob;
  filename: string;
} {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  let y = 0;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('Zoovio Pet · Identificación QR de mascota', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(sanitizePdfText(`Identificador único: ${input.passportCode}`), marginX, 20);
  doc.text(`Emitido: ${new Date().toISOString().slice(0, 10)}`, pageWidth - marginX, 20, {
    align: 'right',
  });

  y = 36;

  // Main identity box + QR on right
  const photoFormat = input.photoUrl ? detectImageFormat(input.photoUrl) : null;
  const qrFormat = input.qrDataUrl ? detectImageFormat(input.qrDataUrl) : null;
  doc.setFillColor(246, 247, 241);
  doc.setDrawColor(220, 228, 218);
  doc.roundedRect(marginX, y, contentWidth, 44, 3, 3, 'FD');

  let textX = marginX + 5;
  if (photoFormat && input.photoUrl) {
    try {
      doc.addImage(input.photoUrl, photoFormat, marginX + 4, y + 5, 32, 32, undefined, 'FAST');
      textX = marginX + 40;
    } catch {
      // Ignore photo rendering issues
    }
  }

  if (qrFormat && input.qrDataUrl) {
    try {
      doc.addImage(input.qrDataUrl, qrFormat, pageWidth - marginX - 36, y + 4, 32, 32, undefined, 'FAST');
    } catch {
      // Ignore QR rendering issues
    }
  }

  const ageLabel = calculateAgeLabel(input.birthDate);
  const weightText = formatKg(input.weightKg) || 'No registrado';
  doc.setTextColor(32, 57, 47);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(sanitizePdfText(input.petName), textX, y + 10);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(72, 99, 87);
  doc.text(
    sanitizePdfText(
      `Especie: ${input.speciesLabel} · Raza: ${input.breed || 'No especificada'} · Sexo: ${input.sex || 'No especificado'}`
    ),
    textX,
    y + 17
  );
  doc.text(sanitizePdfText(`Edad: ${ageLabel} · Peso: ${weightText}`), textX, y + 23);
  doc.text(
    sanitizePdfText(`Microchip: ${input.microchip || 'No registrado'}`),
    textX,
    y + 29
  );
  if (input.physicalTraits) {
    const traitLines = doc.splitTextToSize(
      sanitizePdfText(`Señas físicas: ${input.physicalTraits}`),
      contentWidth - (qrFormat ? 82 : 46)
    ) as string[];
    doc.text(traitLines.slice(0, 2), textX, y + 35);
  }

  y += 52;

  const writeListBlock = (title: string, items: string[], emptyText: string) => {
    if (y > pageHeight - 28) {
      doc.addPage();
      y = 18;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(24, 63, 51);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 2;
    doc.setDrawColor(220, 228, 218);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(32, 57, 47);
    if (items.length === 0) {
      doc.setTextColor(72, 99, 87);
      doc.text(sanitizePdfText(emptyText), marginX, y);
      y += 7;
      return;
    }
    for (const item of items) {
      const lines = doc.splitTextToSize(sanitizePdfText(`• ${item}`), contentWidth) as string[];
      for (const line of lines) {
        if (y > pageHeight - 18) {
          doc.addPage();
          y = 18;
        }
        doc.text(line, marginX, y);
        y += 4.6;
      }
    }
    y += 3.5;
  };

  writeListBlock(
    'Responsable, emergencia y veterinaria habitual',
    [
      `Tutor responsable: ${input.ownerDisplayName || 'No especificado'}`,
      input.authorizedContactNote ? `Contacto autorizado: ${input.authorizedContactNote}` : '',
      `Contacto de emergencia: ${input.emergencyContactLine || 'No registrado'}`,
      `Veterinaria habitual: ${input.habitualClinicLine || 'No registrada'}`,
    ].filter(Boolean),
    'Sin datos de contacto registrados.'
  );

  writeListBlock(
    'Alergias relevantes',
    input.allergies,
    input.noKnownAllergies
      ? 'El tutor indicó sin alergias conocidas hasta la fecha.'
      : 'No se han registrado alergias.'
  );

  writeListBlock(
    'Enfermedades crónicas y medicamentos permanentes',
    [
      ...input.chronicConditions.map((c) => `Condición crónica: ${c}`),
      ...input.permanentMedications.map((m) => `Medicación permanente: ${m}`),
    ],
    'Sin condiciones crónicas ni medicamentos permanentes registrados.'
  );

  writeListBlock(
    'Vacunas y fechas de aplicación',
    input.vaccines,
    'No hay vacunas registradas todavía.'
  );

  if (input.verificationUrl) {
    if (y > pageHeight - 24) {
      doc.addPage();
      y = 18;
    }
    doc.setFontSize(8.5);
    doc.setTextColor(72, 99, 87);
    doc.text(
      sanitizePdfText(`Verificación digital segura: ${input.verificationUrl}`),
      marginX,
      y + 2
    );
  }

  const safeSlug =
    input.petName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mascota';

  // Native viewers may honor the print action; the same pages still open in viewers that do not.
  if (options.print) doc.autoPrint();
  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Pet-Identificacion-QR-${safeSlug}.pdf`,
  };
}

export interface ConfigurableHealthSummarySections {
  identificacion: boolean;
  propietario: boolean;
  alergias: boolean;
  enfermedades: boolean;
  medicamentos: boolean;
  vacunas: boolean;
  consultas: boolean;
  veterinariaHabitual: boolean;
}

export interface ConfigurableHealthSummaryInput {
  petName: string;
  speciesLabel: string;
  breed: string;
  sex: string;
  birthDate: string;
  weightKg?: number;
  microchip: string;
  photoUrl?: string;
  passportCode: string;
  ownerDisplayName: string;
  emergencyContactLine: string;
  authorizedContactNote: string;
  habitualClinicLine: string;
  allergies: string[];
  noKnownAllergies: boolean;
  chronicConditions: string[];
  permanentMedications: string[];
  vaccines: Array<{ title: string; date: string; clinic: string; followUp?: string; verified: boolean }>;
  consultations: Array<{
    title: string;
    typeLabel: string;
    date: string;
    clinic: string;
    notes?: string;
    verified: boolean;
  }>;
  lastUpdatedLabel: string;
  sections: ConfigurableHealthSummarySections;
}

export function buildConfigurableHealthSummaryPdf(input: ConfigurableHealthSummaryInput): {
  blob: Blob;
  filename: string;
} {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 16;
  const contentWidth = pageWidth - marginX * 2;
  let y = 0;

  doc.setFillColor(24, 63, 51);
  doc.rect(0, 0, pageWidth, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Zoovio Pet · Resumen de Salud Veterinario', marginX, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(
    sanitizePdfText(
      `Generado: ${new Date().toISOString().slice(0, 10)} · Última actualización: ${input.lastUpdatedLabel}`
    ),
    marginX,
    19
  );

  y = 34;

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const drawHeading = (title: string) => {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11.5);
    doc.setTextColor(24, 63, 51);
    doc.text(sanitizePdfText(title), marginX, y);
    y += 2;
    doc.setDrawColor(220, 228, 218);
    doc.line(marginX, y, pageWidth - marginX, y);
    y += 5.5;
  };

  const writeBullet = (text: string) => {
    const lines = doc.splitTextToSize(sanitizePdfText(text), contentWidth) as string[];
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(32, 57, 47);
    for (const line of lines) {
      ensureSpace(5);
      doc.text(line, marginX, y);
      y += 4.6;
    }
  };

  if (input.sections.identificacion) {
    const photoFormat = input.photoUrl ? detectImageFormat(input.photoUrl) : null;
    doc.setFillColor(246, 247, 241);
    doc.setDrawColor(220, 228, 218);
    doc.roundedRect(marginX, y, contentWidth, 34, 3, 3, 'FD');
    let textX = marginX + 5;
    if (photoFormat && input.photoUrl) {
      try {
        doc.addImage(input.photoUrl, photoFormat, marginX + 4, y + 4, 26, 26, undefined, 'FAST');
        textX = marginX + 34;
      } catch {
        // Ignore photo error
      }
    }
    const ageLabel = calculateAgeLabel(input.birthDate);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.setTextColor(32, 57, 47);
    doc.text(sanitizePdfText(`${input.petName} (${input.passportCode})`), textX, y + 10);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(72, 99, 87);
    doc.text(
      sanitizePdfText(
        `Especie: ${input.speciesLabel} · Raza: ${input.breed || 'No especificada'} · Sexo: ${input.sex || 'No especificado'}`
      ),
      textX,
      y + 17
    );
    doc.text(
      sanitizePdfText(
        `Edad: ${ageLabel} · Peso: ${formatKg(input.weightKg) || 'No registrado'} · Microchip: ${input.microchip || 'No registrado'}`
      ),
      textX,
      y + 23.5
    );
    y += 42;
  }

  if (input.sections.propietario) {
    drawHeading('Propietario y contactos autorizados');
    writeBullet(`• Tutor responsable: ${input.ownerDisplayName || 'No especificado'}`);
    if (input.authorizedContactNote) {
      writeBullet(`• Contacto autorizado: ${input.authorizedContactNote}`);
    }
    writeBullet(`• Contacto de emergencia: ${input.emergencyContactLine || 'No registrado'}`);
    y += 3;
  }

  if (input.sections.veterinariaHabitual) {
    drawHeading('Veterinaria habitual');
    writeBullet(`• ${input.habitualClinicLine || 'No registrada'}`);
    y += 3;
  }

  if (input.sections.alergias) {
    drawHeading('Alergias relevantes');
    if (input.allergies.length > 0) {
      input.allergies.forEach((a) => writeBullet(`• ${a} [Aportado por tutor / expediente]`));
    } else {
      writeBullet(
        input.noKnownAllergies
          ? '• Sin alergias conocidas registradas.'
          : '• No hay alergias registradas.'
      );
    }
    y += 3;
  }

  if (input.sections.enfermedades) {
    drawHeading('Enfermedades relevantes y antecedentes');
    if (input.chronicConditions.length > 0) {
      input.chronicConditions.forEach((c) => writeBullet(`• ${c}`));
    } else {
      writeBullet('• Sin enfermedades crónicas registradas.');
    }
    y += 3;
  }

  if (input.sections.medicamentos) {
    drawHeading('Medicamentos actuales / permanentes');
    if (input.permanentMedications.length > 0) {
      input.permanentMedications.forEach((m) => writeBullet(`• ${m}`));
    } else {
      writeBullet('• Sin medicamentos permanentes registrados.');
    }
    y += 3;
  }

  if (input.sections.vacunas) {
    drawHeading('Vacunas registradas');
    if (input.vaccines.length > 0) {
      input.vaccines.forEach((v) => {
        const tag = v.verified ? '[Verificado por clínica]' : '[No verificado · Aportado por tutor]';
        const line = [
          `• ${v.title}`,
          v.date ? `Fecha: ${v.date}` : '',
          v.clinic || '',
          v.followUp ? `Próxima: ${v.followUp}` : '',
          tag,
        ]
          .filter(Boolean)
          .join(' · ');
        writeBullet(line);
      });
    } else {
      writeBullet('• Sin vacunas registradas.');
    }
    y += 3;
  }

  if (input.sections.consultas) {
    drawHeading('Consultas, exámenes y procedimientos recientes');
    if (input.consultations.length > 0) {
      input.consultations.forEach((c) => {
        const tag = c.verified ? '[Verificado por clínica]' : '[No verificado · Aportado por tutor]';
        const line = [
          `• [${c.typeLabel}] ${c.title}`,
          c.date || '',
          c.clinic || '',
          tag,
        ]
          .filter(Boolean)
          .join(' · ');
        writeBullet(line);
        if (c.notes) {
          writeBullet(`  Detalle: ${c.notes}`);
        }
      });
    } else {
      writeBullet('• Sin consultas ni procedimientos registrados.');
    }
  }

  const safeSlug =
    input.petName
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'mascota';

  return {
    blob: doc.output('blob'),
    filename: `Zoovio-Pet-Resumen-Salud-${safeSlug}.pdf`,
  };
}
