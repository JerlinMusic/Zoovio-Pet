# Zoovio Pilot — Operational Readiness

## Alcance
Congelación funcional y visual de los seis módulos. Registro público cerrado, admisión solo por invitación; ninguna nueva cuenta real, invitación activa, permiso ampliado, cambio legal, plan de pago ni gasto en IA. La RC3 desplegada se conserva hasta validar el candidato.

## Controles obligatorios antes de incorporar participantes
| Puerta | Evidencia exigida |
|---|---|
| Admisión | Correo de Firebase recibido en una bandeja real; invitación válida vinculada al UID y al rol; rechazo de código ausente, inválido, usado o revocado; ningún expediente sin autorización. |
| Seguridad | Auditoría de dependencias sin avisos altos/críticos; reglas y pruebas negativas de aislamiento, permisos parciales, revocación y documentos; no exponer datos reales. |
| Calidad | TypeScript, lint de reglas, unitarias, build, emuladores Auth/Firestore/Storage, Playwright escritorio/móvil y recorridos móvil con emuladores en el mismo SHA. |
| Infraestructura | GitHub Actions operativo o ejecución reproducible equivalente realmente documentada; verificar SHA, Render live, /api/health, Vercel y origen AI Studio. No confundir un fallo de infraestructura con un resultado de prueba. |
| PetBot | Una consulta sintética en un perfil autorizado sin datos clínicos reales y bajo cuota gratuita; verificar respuesta o degradación explícita y ausencia de reintentos automáticos tras HTTP 429. |
| Rendimiento | Presupuesto de transferencia JS de RC2: <580 KB gzip y <1.93 MB bruto; PDF bajo demanda; sin regresiones de navegación/arranque. |
| Activación | Autorización explícita del responsable después de cerrar los bloqueos anteriores. |

## CI bajo el plan gratuito
- GitHub Actions informó que no inició el trabajo por límites de facturación; el 5 de diciembre de 2026 el cómputo incluido estaba agotado (12/12 USD de uso cubierto, sin cargo observado, renovación indicada en 27 días). No aumentar presupuesto, no hacer público el repositorio, no registrar un runner permanente sin decisión expresa.
- Evitar duplicación entre push de rama de trabajo y PR; ejecutar la suite completa al marcar el PR listo, al actualizarlo y al integrar en main/desarrollar. Mantener ejecución manual. No interpretar el estado de un PR borrador como aprobación.
- Validación local aislada, misma revisión: Bun y Node 22+, Java 21, Firebase CLI 15.38.0 y navegador Chromium instalado. Ejecutar:
  ```sh
  bun install --frozen-lockfile
  bun audit --audit-level=high
  npm run lint
  npm run lint:rules
  npm test
  npm run build
  firebase emulators:exec --project zoovio-vet-rules-ci-test --only auth,firestore,storage "node --import tsx --test --test-concurrency=1 tests/emulator/*.emulator.test.ts"
  npx playwright install chromium
  npm run test:e2e
  firebase emulators:exec --config firebase.mobile-test.json --project demo-zoovio-mobile --only auth,firestore,storage "npx playwright test --config playwright.mobile-emulator.config.ts"
  ```
- Las suites de emuladores comparten el proyecto sintético en Storage; ejecutarlas secuencialmente evita carreras al cargar y reemplazar sus rulesets.
- Las pruebas no deben usar credenciales de producción. Registrar SHA, comandos, resultado y omisiones justificadas. Una prueba fallida o no ejecutada no cuenta como aprobada.

## Seguimiento del piloto (propuesta de operación, no activación)
Primera cohorte pequeña, voluntaria y por invitación. Definir participantes y duración con el responsable antes de invitarlos. Usar el panel existente de medición y retroalimentación; no añadir telemetría ni almacenar datos clínicos en el registro de incidencias.

| Indicador | Criterio orientativo |
|---|---|
| Tareas completadas sin asistencia | >=90% de intentos observados, informar denominador y tamaño de muestra |
| Incidencias críticas (acceso ajeno, pérdida, corrupción, publicación doble) | 0; detener incorporación inmediatamente |
| Errores bloqueantes de navegación, arranque o admisión | 0 antes de ampliar cohorte |
| Verificación de correo | recepción/activación comprobada en todos los perfiles de prueba |
| Continuidad tutor-clínica | cita y visita finalizada visibles al titular autorizado, sin duplicación |
| Tiempo por tarea y errores recuperables | registrar mediana, número de intentos y causa, comparar con línea base sintética |
| Cuota y disponibilidad IA | sin cargos; distinguir 429 de fallo funcional; flujo manual clínico siempre disponible |

Clasificar incidencias: P0 (seguridad/pérdida/duplicación) suspender incorporación; P1 (bloqueo de tarea) resolver antes de ampliar; P2 (fricción) priorizar por evidencia; P3 (preferencia visual) observar sin rediseñar. Registro anónimo: fecha, versión, rol, tarea, resultado, severidad, reproducibilidad y estado. No incluir nombres, correos, expedientes o identificadores.
