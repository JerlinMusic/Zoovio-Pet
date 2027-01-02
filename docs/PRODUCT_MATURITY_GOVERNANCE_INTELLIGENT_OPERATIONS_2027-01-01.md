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
| 51 | AI Evaluation | C | `petbotSecurity.test.ts`, `petbotAgent.test.ts`, `petbotGuardrails.ts`, pruebas de disponibilidad del proveedor | Tests unitarios verifican guardrails, no precisión clínica ni conducta de modelos. Falta corpus sintético versionado y evaluación reproducible por versión. | P0. Añadir corpus offline antes de modificar prompts/modelos. |
| 52 | AI Version Governance | C/D | `server.ts` construye el prompt principal y devuelve el modelo usado; no había versión explícita del prompt | No se identificaba qué revisión de prompt produjo una respuesta ni un historial de promoción/rollback. | P1. Añadir versión explícita al contrato de respuesta; cambio inicial de esta rama. |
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

Los tests existentes de PetBot son offline y no consumen cuota Gemini. Verifican sanitización, inyección, marcadores de urgencia, borrador Vet, acceso por rol y confirmación de tareas. No prueban la exactitud de respuestas generadas por el modelo. La siguiente fase debe incorporar un corpus sintético con salidas esperadas revisadas por veterinarios, puntajes de factualidad, triaje y abstención; no ejecutar prompts clínicos contra datos reales.

## 6. Línea base y puerta de publicación

En el corte de esta auditoría:
- PR #74 (`feat/operational-maturity-assurance`) y PR #75 (`feat/visual-excellence-stability-ux`) están abiertos, con CI en curso.
- Los pasos de TypeScript, lint de reglas, unitarias, build y compilación Android ya habían pasado en ambos; emuladores Firebase seguían ejecutándose. Playwright no había comenzado.
- El CI de PR #75 es la rama que corrige las fallas conocidas de reglas y fixtures; no se declara aprobado hasta que finalice.
- Render producción permanece en `main`, SHA `d5987570eba06f723565a2a65730bcb33aae770a`, plan Free y autoDeploy condicionado a `checksPass`.
- Cloudflare Worker `zoovio-pet` conserva la versión de producción previa; los despliegues automáticos de PR son previews, no producción.
- La API de Vercel devolvió 403 al consultar proyecto/despliegues desde esta conexión; el comentario automático de GitHub sí acredita un preview READY para PR #75. No se cambia ni se afirma acceso administrativo a Vercel.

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
