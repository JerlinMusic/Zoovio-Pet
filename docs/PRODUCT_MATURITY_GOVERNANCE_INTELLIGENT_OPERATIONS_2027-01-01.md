# Zoovio PET — Product Maturity, Governance & Intelligent Operations

**Fecha de corte:** 1 de enero de 2027 (hora Colombia)  
**Repositorio:** `JerlinMusic/Zoovio-Pet`  
**Línea base:** `main` — `d5987570eba06f723565a2a65730bcb33aae770a`  
**Rama de intervención:** `feat/product-maturity-governance-intelligent-ops`

## 1. Método y criterio de evidencia

La auditoría combina inspección del árbol y código fuente, pruebas existentes, configuración de CI e integraciones disponibles. Un nombre de archivo o una función aislada no se considera validación funcional. **A** requiere pruebas funcionales completas; **B** indica capacidad implementada con brechas concretas; **C** indica cobertura parcial o validación insuficiente; **D** significa que no se encontró implementación demostrable; **E** descarta una propuesta redundante o desproporcionada. Una dimensión puede tener una capacidad B y una propuesta adicional E. En la matriz, C significa que hay piezas funcionales identificables, pero la dimensión completa aún no supera la validación operacional o end-to-end; no es una negación de las capacidades existentes.

No se realizaron consultas ni escrituras sobre datos clínicos reales. No se leyeron valores de secretos. No se cambió Firebase, facturación ni configuración de infraestructura.

## 2. Matriz de las veinte dimensiones

| # | Dimensión | Estado | Evidencia inspeccionada | Riesgo / brecha | Prioridad y decisión |
|---:|---|:---:|---|---|---|
| 41 | Tenant Governance | C | `src/lib/clinicAgendaDirectory.ts`, `ClinicMembership`, reglas Firestore y pruebas emulator de clínicas A/B y personal multi-cuenta | Hay aislamiento y membresías, pero falta evidencia integral de todas las rutas, archivos, búsquedas, chat y endpoints con dos tenants simultáneos. | P0. Reutilizar MultiClinic; ampliar pruebas negativas por recurso. |
| 42 | Clinic Verification | C | `src/lib/adminTeam.ts`, `AdminTeamPanel.tsx`, `vetRegistrations` y pruebas de aprobación/rechazo en emulador | Aprobación administrativa existe; no se acredita expediente probatorio, validación externa de identidad ni revalidación periódica de clínica/profesional. | P1. Mantener estados explícitos; no mostrar “verificado” sin evidencia y responsable. |
| 43 | Account Lifecycle | C | Estados pendiente/activo/suspendido en `adminTeam.ts`; membresías; `src/lib/firebaseSession.ts`; prueba de suspensión de personal | Hay controles de acceso y revocación de sesión, pero falta prueba end-to-end de reactivación, cambio de rol, desvinculación y cierre preservando el expediente. | P0. Probar el ciclo completo sin borrar historia clínica. |
| 44 | Consent Management | C | `LegalConsentPromptModal.tsx`, documentos legales versionados, consentimientos Vet y pantallas de privacidad | Se registra aceptación por documento/versión; no está demostrado el consentimiento granular por finalidad, retiro, evidencia íntegra y propagación de la revocación. | P0. Revisar finalidad por finalidad conforme a Ley 1581/2012 y reglamentación; no equiparar términos con todas las autorizaciones. |
| 45 | Operational Workspace | B | `AdminConsoleView`, `AdminTeamPanel.tsx`, permisos administrativos por área e historial | El espacio Admin cubre operaciones; falta validar segregación de funciones y trazabilidad de todas las acciones sensibles. | P1. Mejorar Zoovio Admin. E: descartar otro panel. |
| 46 | Notification Orchestration | C | `src/lib/usePushNotifications.ts`, FCM, preferencias, claves de deduplicación locales y recordatorios | Dedupe local y preferencias existen; no se demuestra idempotencia entre dispositivos/servidor, control global de frecuencia ni recuperación de fallos de entrega. | P1. Reutilizar FCM/bandeja y probar duplicados, reintentos y opt-out. |
| 47 | Search Intelligence | B | `UniversalSearchModal.tsx`, `workspaceSearchSections.ts`, `predictiveSearch.ts`, búsqueda Market y pruebas E2E | Búsquedas contextuales existen; falta benchmark de relevancia, typo tolerance y filtrado de permisos en cada dominio. | P1. Mejorar motores existentes. E: no crear otro buscador. |
| 48 | Content Governance | C | `pilotResources.ts`, documentos legales versionados, FAQ y textos en componentes | Hay contenidos y versionado legal; no se acredita inventario único de propietario, revisión, vigencia y publicación de textos institucionales/ayuda. | P2. Catálogo liviano y responsables dentro de Admin; E: no añadir CMS. |
| 49 | Localization Readiness | C | Idioma español predominante; `PetBotLanguage` y directivas multilingües parciales | Hay soporte parcial de idioma en PetBot; no existe evidencia de recursos i18n completos ni pruebas de interfaz traducida. | P2. Mantener español colombiano; no traducir automáticamente registros clínicos. |
| 50 | Regional Standards | C | `clinicAgendaDate.ts`, zona `America/Bogota`, COP en Market, validaciones de fecha/teléfono | Existen utilidades regionales; falta contrato común y pruebas de round-trip frontend/API/Firestore/SQL, DST, teléfono y formatos de dirección. | P1. Centralizar validaciones/formatos sin cambiar datos almacenados. |
| 51 | AI Evaluation | C | `petbotSecurity.test.ts`, `petbotAgent.test.ts`, `petbotEvaluation.test.ts` y `petbotGuardrails.ts` | Se añade un corpus sintético determinista para regresiones de triaje, inyección, sanitización y borrador Vet; no mide factualidad del modelo ni equivale a benchmark clínico validado. | P0. Ampliar con casos sintéticos revisados por veterinarios antes de modificar prompts/modelos. |
| 52 | AI Version Governance | C | `server.ts`, `src/lib/petbotGovernance.ts` y `petbotGovernance.test.ts`; la respuesta informa modelo y versión del prompt principal | La versión del prompt principal ya queda trazable; falta versionar prompts auxiliares, mantener historial de cambios y demostrar rollback de modelo/configuración. | P1. Extender el mismo patrón a prompts auxiliares solo cuando se definan sus ciclos de release. |
| 53 | AI Safety Assurance | C | `petbotGuardrails.ts`, sanitización, detección de prompt injection, marcadores de urgencia y borrador Vet | Guardrails presentes, pero regex y tests sintéticos no prueban seguridad clínica integral ni factualidad del modelo. | P0. Ampliar evaluación; no sustituye criterio veterinario. |
| 54 | Human Review | C | `PetBotTaskRisk`, `requiresClinicalReview`, fases validar/confirmar y borrador Vet obligatorio | El flujo contempla revisión/confirmación; falta prueba de extremo a extremo de que ningún texto generado se convierta en registro definitivo sin autorización profesional. | P0. Verificar cada ruta de escritura y auditoría del autor. |
| 55 | Feedback Quality Loop | C | `PilotFeedbackModal.tsx`, categorías/severidad/estados y paneles Admin | Captura feedback, pero no se acredita ciclo cerrado de causa, responsable, cambio, medición antes/después y cierre al usuario. | P2. Reutilizar feedback existente con seguimiento de resolución. |
| 56 | Abuse Prevention | C | Sanitización, autenticación, validación de entradas y límites por ruta en `server.ts` | El rate limiter es una estructura en memoria por proceso; se reinicia con el proceso y no coordina varias instancias. No se ha probado abuso distribuido. | P0. Mantener límites existentes y probar escenarios; no añadir Redis/servicio de pago. |
| 57 | API Protection | C | `requireAuth`, sesiones Firebase verificadas, App Check configurable, validación de IDs y límites por UID/IP | Controles por ruta presentes; faltan pruebas de cobertura de todos los endpoints, replay, cuotas y autorización a nivel de recurso. | P0. Inventariar endpoints y probar límites/roles. No cambiar App Check global sin prueba de compatibilidad. |
| 58 | Environment Isolation | C | `.env.example`, `firebase.json`, `firebase.mobile-test.json`, emuladores CI y configuración Render | Emuladores sintéticos existen; falta evidencia completa de correspondencia de variables y aislamiento efectivo de cada entorno. | P0. Auditar nombres/entornos sin leer secretos. |
| 59 | Change Impact Governance | C | GitHub Actions, TypeScript, lint de reglas, unitarias, emuladores, Playwright y Render `checksPass` | Las pruebas de reglas han bloqueado PRs recientes; E2E posteriores se omiten si fallan emuladores. La puerta de release no está verde. | P0. No fusionar ni desplegar hasta pasar todas las suites críticas en el mismo SHA. |
| 60 | Product Intelligence | C | `ZoovioAnalyticsPanel.tsx`, `src/market/analytics.ts`, métricas de feedback y diagnósticos allowlisted | Analítica comercial/operativa existe; falta inventario de eventos, minimización, retención y prueba de que no se recopilan datos clínicos innecesarios. | P1. Agregados por rol/tarea; excluir contenido de historias clínicas. |

## 3. Consolidaciones y descartes

- **MultiClinic, clínicas, sedes y membresías** siguen siendo la fuente de tenant governance; no crear un segundo modelo de organizaciones.
- **Zoovio Admin** es el espacio de operación, aprobaciones, participantes, legal, métricas y Market. No crear otro panel.
- **Búsqueda universal y búsquedas de dominio** se mantienen; no añadir un motor paralelo.
- **FCM, bandeja, recordatorios y preferencias** se coordinan desde mecanismos actuales; no crear un centro de notificaciones duplicado.
- **PetBot IA** permanece en su módulo oficial. Evaluación, versiones, seguridad y revisión humana son controles transversales, no módulos.
- No se justifica CMS externo, Redis, observabilidad de pago, bases de datos, buckets, nuevos proyectos Firebase ni dependencias nuevas en esta fase.

## 4. Orden y dependencias

1. **P0 seguridad e integridad:** 41, 43, 44, 53, 54, 56, 57 y 58. Dependen de Firebase Auth, reglas, membresías, almacenamiento clínico y emuladores.
2. **P0 control de cambios:** 59. No promover mientras haya fallos de autorización, emuladores o E2E obligatorios.
3. **P0 evaluación IA:** 51. Construir corpus sintético y baseline reproducible antes de cambiar prompts/modelos.
4. **P1 gobernanza/operación:** 42, 45, 46, 47, 50, 52 y 60.
5. **P2 contenido/localización/mejora continua:** 48, 49 y 55.
6. Restauración de backups verificable es una puerta transversal de integridad: no se puede declarar resuelta solo por tener checksum de exportación.

## 5. Implementación de esta rama

### 5.1 Trazabilidad de la versión del prompt de PetBot

La ruta principal de chat PetBot construye su instrucción de sistema en `server.ts` y ya devuelve el modelo seleccionado, incluido fallback. Se añade `promptVersion` como metadato aditivo de respuesta, manteniendo intactos `model`, respuesta, triaje y flags clínicos. La versión debe incrementarse manualmente ante cualquier cambio de instrucción o composición de salvaguardas.

Este cambio **no** versiona aún todos los prompts auxiliares (OCR, análisis clínico o Market), ni crea un mecanismo de rollback de modelos. Es una primera cobertura acotada y explícita, no una afirmación de gobernanza completa.

### 5.2 Evaluación reproducible

Esta rama incorpora `src/lib/petbotEvaluation.test.ts`, una evaluación offline y determinista que no consume cuota Gemini: casos sintéticos de triaje inmediato/alarma/orientación, lenguaje de urgencia, eliminación de HTML activo, marcador de borrador Vet, detección de inyección y límites de entrada. También conserva las pruebas de seguridad, acceso por rol y confirmación de tareas. Este corpus comprueba guardrails y regresiones del parser; no evalúa la factualidad de respuestas generadas por el modelo ni sustituye un benchmark clínico revisado por veterinarios. La siguiente fase debe añadir criterios de exactitud, abstención, citas/grounding y consistencia por versión, siempre con datos sintéticos.

## 6. Línea base y puerta de publicación

Estado de CI e infraestructura al último corte:
- PR #74 (`feat/operational-maturity-assurance`) run `53244460395`: **fallido**, 43/45 pruebas emulator aprobadas; fallaron la autorización de contactos privados y el límite de 1.000 expresiones en chat de adopción.
- PR #75 (`feat/visual-excellence-stability-ux`) run `53244296225`: **fallido**, 44/45 pruebas emulator aprobadas; la prueba de contactos privados quedó corregida, pero persiste el límite de expresiones en la prueba de chat/adopción. No se relajaron reglas.
- PR #77 (`feat/product-maturity-governance-intelligent-ops`) incorpora el inventario y la primera trazabilidad/evaluación offline de PetBot; su CI debe validarse en el SHA más reciente antes de integrar.
- Render producción permanece en `main`, SHA `d5987570eba06f723565a2a65730bcb33aae770a`, plan Free y autoDeploy condicionado a `checksPass`.
- Cloudflare Worker `zoovio-pet` conserva la versión de producción anterior; los despliegues automáticos de PR son previews, no producción.
- La API de Vercel devolvió 403 al consultar proyecto/despliegues desde esta conexión. El comentario automático de GitHub acredita un preview READY para PR #75, no para este PR ni una publicación de producción.

### Criterios obligatorios

- Aislamiento entre dos clínicas, propietarios, veterinarios y auxiliares probado en lecturas/escrituras, chat, archivos, búsquedas y endpoints.
- Suspensión, reactivación, cambio de rol, desvinculación y revocación de sesión sin pérdida de historia clínica.
- Consentimiento por finalidad, versión, evidencia y revocación revisados legalmente para Colombia.
- PetBot con benchmark sintético reproducible, evaluación clínica profesional y confirmación humana de cualquier escritura.
- Límites de abuso y endpoints protegidos, sin bloquear uso legítimo.
- Variables y datos de pruebas aislados de producción.
- TypeScript, lint, unitarias, emuladores y E2E aprobados en el mismo SHA.
- Smoke tests posteriores a despliegue y rollback comprobado.

**Estado:** auditoría estática y de configuración realizada; validación funcional y despliegue de esta intervención pendientes. No se autoriza producción hasta superar los criterios críticos.


### 5.3 Suite offline de regresión de salvaguardas

Se incorpora `src/lib/petbotEvaluation.test.ts` al comando de pruebas unitarias existente. Cubre marcadores de triaje (orientación, señal de alarma y atención inmediata), detección de lenguaje de atención inmediata, marcador de borrador en rol veterinario, eliminación de markup activo, detección de prompt injection y límite de longitud de entrada.

La suite es determinista, no consume cuota Gemini y no simula resultados clínicos del modelo. **No es un benchmark de factualidad ni una validación clínica**: para ello sigue siendo necesario un corpus sintético revisado por profesionales veterinarios, con criterios de aceptación por caso y evaluación humana documentada.
