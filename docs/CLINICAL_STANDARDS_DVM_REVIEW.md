# Zoovio PET / Zoovio Vet — Revisión de Estándares Clínicos Veterinarios (Sign-Off DVM)

> **Estado de gobernanza clínica:** **PENDIENTE DE VALIDACIÓN DVM**  
> **Aviso legal y clínico en software (`CLINICAL_STANDARDS_DVM_REVIEW_NOTICE`):**  
> *"Los rangos referenciales de signos vitales, familias de reactividad cruzada farmacológica, plantillas clínicas y esquemas odontológicos Triadan incorporados en software requieren validación formal por médico veterinario colegiado antes de piloto clínico en vivo."*

Este documento consolida los **11 dominios clínicos implementados en Zoovio PET / Zoovio Vet** que incorporan tablas referenciales, heurísticas de apoyo asistencial, formularios estructurados o plantillas médico-legales. Ninguno de estos parámetros reemplaza el criterio del Médico Veterinario colegiado ni cuenta aún con firma formal de aprobación clínica (`PENDIENTE`).

---

## Matriz de Validación por Dominio Clínico (11 Dominios)

| # | Dominio Clínico en Software | Módulo / Archivo Fuente | Referencia Técnica / Bibliográfica Orientativa | Estado de Aprobación DVM | Médico Veterinario Revisor (Nombre, Matrícula/MP, Fecha, Firma) |
|---|---|---|---|---|---|
| 1 | **Constantes fisiológicas y rangos referenciales por especie** (`DEFAULT_SPECIES_VITALS_RANGES`: FC, FR, T°, TRC en Perro, Gato, Conejo, Otro; soporte explícito *"No realizada"*) | `src/lib/zoovioVet.ts` (`evaluateVitalsAnomalies`) | Merck Veterinary Manual; WSAVA Global Guidelines; AAHA Vital Signs Reference | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 2 | **Priorización de Triaje Veterinario (Niveles I–IV)** (`TRIAGE_PRIORITY_META`: Crítico 0 min, Urgente 15 min, Estándar 45 min, Electivo 90 min) | `src/lib/zoovioVet.ts` (`sortTriageQueue`) | Veterinary Triage Scales (ATT / VECCS Triage Classification) | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 3 | **Reactividad cruzada farmacológica y alertas de alergias** (`ALLERGY_PHARMA_FAMILIES`: Betalactámicos, Cefalosporinas, AINEs, Sulfonamidas, Macrólidos) | `src/lib/zoovioVet.ts` (`checkMedicationAllergyConflicts`) | Plumb's Veterinary Drug Handbook; BSAVA Small Animal Formulary | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 4 | **Esquemas de prescripción veterinaria (Rx PDF)** y rectificación sin alteración retrospectiva (`medicationPlans` + `rectifiesPlanId`) | `src/lib/zoovioVet.ts` (`buildVeterinaryRxPdfBlob`), `VetPrescriptionsSection.tsx` | Normativa nacional de prescripción veterinaria (ICA / COMVEZCOL o equivalente local) | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 5 | **Registro SOAP e inmutabilidad / adendas médico-legales** (`registro_clinico_verificado` + `corregido_adenda`) | `src/components/ClinicalAddendumModal.tsx`, `VetConsultationsTriageHistorySection.tsx` | AAHA Medical Record Guidelines; Resolución de historia clínica veterinaria aplicable | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 6 | **Odontograma Veterinario — Sistema Triadan Modificado** (`getDentalChartForSpecies`: Perro 42 perm / 28 deciduas; Gato 30 perm / 26 deciduas) | `src/lib/zoovioVet.ts` (`buildOdontogramPdfBlob`), `VetOdontogramInteractive.tsx` | AVDC (American Veterinary Dental College) Nomenclature & WSAVA Global Dental Guidelines | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 7 | **Protocolo Quirúrgico, Clasificación ASA y Checklist de Seguridad** (`surgery`, ASA I–V, conteo de gasas, tiempo quirúrgico, notas anestésicas) | `src/components/zoovioVet/VetSurgeriesSection.tsx` | AVMA / AAHA Anesthesia & Monitoring Guidelines; WHO-adapted Veterinary Surgical Safety Checklist | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 8 | **Hospitalización y Kardex de Administración Intrahospitalaria** (`kardex_admin` bloqueado post-alta y anti-duplicado por toma) | `src/lib/zoovioVet.ts` (`validateKardexAdministration`), `VetHospitalizationKardexSection.tsx` | AAHA Hospital Standards; ISFM Cat Friendly Hospitalization Guidelines | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 9 | **Esquemas referenciales de vacunación por especie** (recordatorios preventivos y cálculo de vencimientos) | `src/lib/vaccineSchedule.ts`, `src/lib/vaccineAlerts.ts`, `VaccineSuggestionPanel.tsx` | WSAVA Vaccination Guidelines Group (VGG); AAHA Canine & AAFP/ISFM Feline Vaccination Guidelines | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 10 | **Plantillas de Consentimiento Informado y Certificados Clínicos Privados** (`CONSENT_TEMPLATES`, `CERTIFICATE_TEMPLATES`, avisos no oficiales) | `src/lib/zoovioVet.ts` (`buildConsentPdfBlob`, `buildCertificatePdfBlob`), `VetConsentsCertificatesSection.tsx` | Lineamientos éticos y legales veterinarios locales (no sustituyen certificados oficiales sanitarios) | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |
| 11 | **Criterios de clasificación IRIS / ACVIM / nutrición clínica y salvaguardas de PetBot IA** (marcador `[Borrador sugerido · Requiere criterio veterinario]` y detección de urgencias sin diagnóstico autónomo) | `src/lib/petbotGuardrails.ts`, `src/lib/petbot.ts`, `server.ts` | IRIS Staging of CKD; ACVIM Consensus Statements; WSAVA Nutritional Assessment Guidelines | **PENDIENTE DE VALIDACIÓN DVM** | *Pendiente de asignación · MP: _______ · Fecha: _______* |

---

## Protocolo Obligatorio Previo a Piloto Clínico Real

1. **Revisión por Director Médico Veterinario (DVM) colegiado:** Revisar cada rango numérico en `DEFAULT_SPECIES_VITALS_RANGES`, familias farmacológicas en `ALLERGY_PHARMA_FAMILIES`, textos legales de `CONSENT_TEMPLATES` y `CERTIFICATE_TEMPLATES`, y la nomenclatura dental Triadan.
2. **Adecuación jurisdiccional:** Ajustar avisos médico-legales de retención documental y validez de certificados según el país/jurisdicción donde opere cada clínica piloto.
3. **Acta de aprobación:** Completar la última columna de la matriz con nombre completo, número de matrícula/cédula profesional, fecha y firma del revisor veterinario responsable antes de habilitar atención real a pacientes.
4. **Inmutabilidad del aviso en código:** No retirar `CLINICAL_STANDARDS_DVM_REVIEW_NOTICE` de `src/lib/zoovioVet.ts` mientras existan dominios con estado `PENDIENTE DE VALIDACIÓN DVM`.
