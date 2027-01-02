# Zoovio Pilot — Operational Readiness

## Alcance

Congelación funcional y visual de los **cinco módulos oficiales**: Zoovio Pet, Zoovio Market, PetBot IA, Zoovio Vet y Zoovio Admin. Las capacidades de salud, comunicación, interoperabilidad y operación son transversales y no constituyen módulos adicionales.

Registro público cerrado y admisión solo por invitación. No activar cuentas reales, ampliar permisos, cambiar políticas legales, contratar planes ni habilitar gastos de IA sin autorización. El release actual se conserva hasta validar el candidato.

## Controles obligatorios antes de incorporar participantes

| Puerta | Evidencia exigida |
|---|---|
| Admisión | Correo de Firebase recibido en una bandeja real; invitación válida vinculada al UID y al rol; rechazo de código ausente, inválido, usado o revocado; ningún expediente sin autorización. |
| Seguridad | Auditoría de dependencias sin avisos altos/críticos; reglas y pruebas negativas de aislamiento, permisos parciales, revocación y documentos; no exponer datos reales. |
| Calidad | TypeScript, lint de reglas, unitarias, build, emuladores Auth/Firestore/Storage, Playwright escritorio/móvil y recorridos móvil con emuladores en el mismo SHA. |
| Infraestructura | GitHub Actions operativo o ejecución reproducible equivalente realmente documentada; verificar SHA, Render live, `/api/health`, `/api/ready`, Vercel y origen AI Studio. No confundir fallo de infraestructura con resultado de prueba. |
| PetBot | Consulta sintética en perfil autorizado sin datos clínicos reales y dentro de cuota gratuita; verificar respuesta o degradación explícita y ausencia de reintentos automáticos tras HTTP 429. |
| Rendimiento | Presupuesto de transferencia JS <580 KB gzip y <1,93 MB bruto; PDF bajo demanda; sin regresiones de navegación/arranque. |
| Recuperación | Backup disponible, restauración aislada ensayada e integridad de datos/archivos comprobada. Si no existe evidencia, esta puerta permanece pendiente. |
| Activación | Autorización explícita del responsable después de cerrar los bloqueos anteriores. |

## CI y validación

La suite debe ejecutarse sobre el mismo SHA del candidato:

```bash
bun install --frozen-lockfile
bun audit --audit-level=high
npm run lint
npm run lint:rules
npm test
npm run build
firebase emulators:exec --project zoovio-vet-rules-ci-test --only auth,firestore,storage "node --import tsx --test --test-concurrency=1 tests/emulator/*.emulator.test.ts"
npx playwright install chromium
npm run test:e2e
firebase emulators:exec --config firebase.mobile-test.json --project demo-zoovio-mobile --only auth,firestore,storage "npm run test:mobile-owner"
```

Las suites que comparten el proyecto sintético de Storage deben ejecutarse secuencialmente. Nunca usar credenciales ni bases de producción en pruebas. Registrar SHA, comandos, resultado y omisiones justificadas. Una prueba fallida o no ejecutada no cuenta como aprobada.

## Seguimiento del piloto

Primera cohorte pequeña, voluntaria y por invitación. Definir participantes y duración con el responsable antes de invitarlos. Reutilizar el panel existente de medición y retroalimentación; no añadir telemetría ni almacenar datos clínicos en el registro de incidencias.

| Indicador | Criterio orientativo |
|---|---|
| Tareas completadas sin asistencia | ≥90% de intentos observados, informar denominador y tamaño de muestra |
| Incidencias críticas (acceso ajeno, pérdida, corrupción, publicación doble) | 0; detener incorporación inmediatamente |
| Errores bloqueantes de navegación, arranque o admisión | 0 antes de ampliar cohorte |
| Verificación de correo | recepción/activación comprobada en todos los perfiles de prueba |
| Continuidad tutor-clínica | cita y visita finalizada visibles al titular autorizado, sin duplicación |
| Tiempo por tarea y errores recuperables | registrar mediana, número de intentos y causa, comparar con línea base sintética |
| Cuota y disponibilidad IA | sin cargos; distinguir 429 de fallo funcional; flujo manual clínico siempre disponible |

Clasificar incidencias: P0 (seguridad/pérdida/duplicación) suspender incorporación; P1 (bloqueo de tarea) resolver antes de ampliar; P2 (fricción) priorizar por evidencia; P3 (preferencia visual) observar sin rediseñar. Registro anónimo: fecha, versión, rol, tarea, resultado, severidad, reproducibilidad y estado. No incluir nombres, correos, expedientes o identificadores.

## Estado de evidencia de la revisión 2027-01-01

- El repositorio contiene cinco módulos oficiales; referencias históricas a seis módulos no son vigentes.
- GitHub Actions aprobó auditoría de dependencias, lint, unitarias, build y compilación Android en el SHA inspeccionado, pero falló una prueba de reglas Firestore; E2E posteriores no se ejecutaron.
- Render informó servicio live, pero sus logs registraron ausencia de credenciales administrativas de Firestore y persistencia de Market indisponible.
- Vercel registró un despliegue READY para el SHA de producción inspeccionado. READY del proveedor no sustituye pruebas funcionales.
- La restauración de backups y la validación clínica profesional no están acreditadas.

**Estado:** piloto no aprobado hasta cerrar las puertas críticas y adjuntar evidencia verificable del mismo candidato.
