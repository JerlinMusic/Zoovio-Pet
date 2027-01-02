# Zoovio PET — Operational Maturity Assurance

**Versión:** 1.0  
**Fecha de auditoría:** 2027-01-01  
**Repositorio:** `JerlinMusic/Zoovio-Pet`  
**Rama base:** `main`  
**Commit de referencia:** `d5987570eba06f723565a2b65730bcb33aae770a`

## 1. Propósito y límites

Consolidar la evidencia disponible para recuperación, observabilidad, integridad, releases, onboarding, configuración, incidentes, privacidad, documentación y eficiencia. La existencia de código o documentación no demuestra por sí sola que una capacidad esté habilitada o probada en producción.

No habilitar facturación, nuevos proyectos Firebase, bases de datos, buckets, proveedores de monitoreo ni servicios adicionales como parte de esta intervención.

## 2. Estado inicial y evidencia

| Dimensión | Estado | Evidencia inspeccionada | Brecha principal |
|---|---|---|---|
| Recovery & Backup Assurance | C | `src/lib/backupIntegrity.ts`, pruebas y guía de despliegue | SHA-256 verifica exportaciones JSON, no existencia ni restaurabilidad de backups administrados. |
| Observability & Monitoring | B | `src/lib/operationalDiagnostics.ts`, `/api/health`, `/api/ready`, logs y métricas Render | Diagnósticos allowlisted; no hay evidencia de alertas externas configuradas ni series históricas completas. |
| Data Integrity & Consistency | B | Reglas Firestore/Storage, interoperabilidad y pruebas | Validaciones presentes; falta reconciliación integral de referencias y duplicados en datos productivos. |
| Release Management | C | GitHub Actions, `scripts/check-release.mjs`, Render autoDeploy checksPass y Vercel | CI inspeccionado falló en una prueba de reglas; E2E posteriores no se ejecutaron. |
| Onboarding & User Guidance | B | `PilotGuidedTour.tsx`, `HelpCenterModal.tsx`, `PilotAdmissionGate.tsx` | Capacidades presentes; faltan recorridos observados y verificación real por rol. |
| Configuration & Environment Management | B | `.env.example`, `render.yaml`, `firebase.json` | Separación documentada; falta confirmar presencia y correspondencia de variables por entorno sin exponer valores. |
| Incident Management | C | Diagnósticos y clasificación P0–P3 en documentación de piloto | Falta un registro operativo consolidado con responsable, cronología, causa y cierre. |
| Data Lifecycle & Privacy | B | Reglas, controles de documentos, QR, exportación e interfaces de privacidad | No se demostró procedimiento integral de solicitudes, retención y eliminación con revisión legal. |
| Technical Documentation | C | README, guías de despliegue y documentos de piloto | README genérico y documentos con referencias obsoletas a seis módulos. |
| Resource & Cost Optimization | B | Render Free, bundle report, cuotas IA y configuración de servicios | Faltan métricas suficientes de consumo Firebase, Gemini, Vercel y Cloudflare. |

## 3. Observaciones verificadas

### 3.1 Recuperación y respaldo

- `backupIntegrity.ts` calcula SHA-256 sobre JSON canónico y detecta cambios en el contenido.
- Las pruebas cubren orden de claves, contenido alterado y exportaciones antiguas sin sello.
- No se demostró un backup administrado de Firestore activo, versionado de objetos Storage, retención aplicada ni restauración completa.
- No crear un bucket ni activar versionado sin revisar coste, permisos, retención y autorización.
- Antes de declarar RPO/RTO, ejecutar restauración aislada y comparar conteos, relaciones, archivos y hashes.

### 3.2 Observabilidad

- `/api/health` informa disponibilidad básica del proceso y el SHA de Render cuando está disponible.
- `/api/ready` expone señales de Firebase Admin, persistencia de Market, Gemini y SQL. Esas señales no demuestran una transacción real.
- `operationalDiagnostics.ts` limita rutas y códigos registrados y evita registrar cuerpos, tokens, identificadores o mensajes libres.
- Los logs consultados muestran que Render inició correctamente el servicio, pero informó que las credenciales administrativas de Firestore no estaban configuradas y que la persistencia de Market quedó indisponible.
- En la ventana consultada no hubo series de CPU, memoria, solicitudes o latencia disponibles; solo algunos datos de ancho de banda. No inferir rendimiento a partir de datos ausentes.

### 3.3 Integridad y consistencia

- Se conservan validaciones de reglas, RBAC/ABAC, archivos clínicos e interoperabilidad.
- No ejecutar scripts de reparación sobre datos reales sin inventario, backup restaurable, dry-run, conteos antes/después y reversión.
- La reconciliación debe detectar relaciones huérfanas, referencias no autorizadas y duplicados candidatos, sin borrar automáticamente.

### 3.4 Releases

- Render está asociado al repositorio oficial, rama `main`, plan Free y despliegue automático condicionado a checks.
- Vercel muestra despliegues de producción vinculados a SHA de GitHub.
- El workflow de `main` (ejecución 53181609475, SHA `d5987570`) aprobó auditoría de dependencias, TypeScript, lint de reglas, unitarias, build y Android; fallaron dos pruebas de Firebase Emulator Suite y se omitieron los E2E posteriores.
- Los fallos observados fueron `private contacts deny bulk listing, restrict non-publishers after adoptada/retirada, and validate phone format` (una solicitud que el test esperaba denegar fue permitida) y `adoption chat enforces participant integrity and blocks clinic-owner self-chat` (límite de 1.000 expresiones de evaluación de reglas Firestore). Una ejecución posterior de rama volvió a mostrar el límite de expresiones. Corregir las reglas y conservar las pruebas negativas; no relajar autorización.
- No promover hasta que el mismo SHA pase la suite exigida.

### 3.5 Onboarding y privacidad

- Reutilizar recorridos, FAQ, ayuda, admisión y retroalimentación existentes.
- No registrar nombres, correos, contenido clínico, tokens ni capturas de expedientes en métricas o incidencias.
- Las solicitudes de acceso, rectificación, supresión y demás derechos deben validarse frente a la Ley 1581 de 2012, su reglamentación y las obligaciones de conservación clínica. No borrar historias clínicas automáticamente sin revisión legal y funcional.

### 3.6 Costos

- Render está configurado en plan Free con una instancia.
- No se habilitó facturación ni se creó infraestructura adicional.
- Los consumos no disponibles deben registrarse como “sin dato”, no como cero.
- Mantener cuotas y fallbacks explícitos para Gemini; evitar reintentos que dupliquen consumo.

## 4. Plan de intervención

| Orden | Acción | Criterio de salida |
|---|---|---|
| P0 | Corregir límite de evaluación de reglas Firestore en prueba de chat de adopción sin ampliar permisos | Suite de emuladores completa y pruebas negativas aprobadas |
| P0 | Determinar si existen backups administrados y completar restauración aislada | Restauración documentada con integridad y conteos verificados |
| P0 | Resolver disponibilidad Firebase Admin y persistencia Market en Render | Dependencias críticas configuradas o funciones bloqueadas explícitamente |
| P1 | Verificar readiness y observabilidad real | Checks separados por dependencia, sin declarar disponibilidad ficticia |
| P1 | Verificar integridad de relaciones y exportaciones | Informe de discrepancias sin escrituras correctivas automáticas |
| P1 | Asegurar gate de release y rollback | Mismo SHA validado, despliegue y smoke tests confirmados |
| P1 | Reconciliar variables y ambientes | Inventario de nombres, presencia y entorno, sin leer ni exponer secretos |
| P2 | Probar onboarding por rol | Recorridos observados y fricciones registradas anónimamente |
| P2 | Completar ciclo de incidentes y privacidad | Procedimientos con responsables, plazos y trazabilidad |
| P2 | Optimizar consumo | Evidencia de métricas y cambios sin pérdida de funciones |

## 5. Procedimiento mínimo de respaldo y restauración

1. Identificar qué mecanismos de backup están realmente habilitados y su retención.
2. Confirmar que destino y restauración no apuntan a producción.
3. Usar una copia autorizada y un entorno aislado.
4. Restaurar Firestore y objetos relacionados desde el mecanismo existente.
5. Verificar conteos, relaciones, metadatos, archivos y hashes.
6. Registrar fecha, versión, duración, fallos y responsables.
7. No ejecutar escrituras de reparación sobre producción como parte de la prueba.

Hasta completar esta secuencia, la capacidad de recuperación se considera **no demostrada**.

## 6. Procedimiento de observabilidad e incidentes

- Comprobar `/api/health` para disponibilidad básica y `/api/ready` para señales de dependencias.
- Correlacionar registros con el SHA desplegado y la ventana temporal.
- Clasificar: P0 seguridad/pérdida/corrupción; P1 dependencia crítica o bloqueo operativo; P2 degradación recuperable; P3 fricción menor.
- Registrar solo fecha, servicio, versión, severidad, síntoma técnico redactado sin datos personales, responsable, mitigación, causa y verificación de cierre.
- No incluir contenido de expedientes, nombres, correos, tokens ni URL con parámetros.
- Agrupar alertas por servicio, código y ventana temporal para reducir ruido.

## 7. Gestión de configuración

- `.env.example` es un inventario de nombres, no una fuente de secretos.
- `VITE_*` se incorpora al cliente y se considera público.
- Credenciales de Firebase Admin, Gemini y proveedores de correo permanecen exclusivamente en el servidor.
- No imprimir valores de variables ni contenido de credenciales en CI, logs o informes.
- No crear staging adicional hasta comprobar si ya existe un proyecto y una configuración aislados y autorizados.

## 8. Puerta de aprobación de release

Un candidato solo puede promocionarse si:

- Auditoría de dependencias sin vulnerabilidades altas/críticas sin tratar.
- TypeScript, lint de reglas, unitarias, emuladores Auth/Firestore/Storage y E2E desktop/móvil aprobados en el mismo SHA.
- Sin regresiones de autenticación, permisos, aislamiento ni integridad.
- Endpoint de salud responde y dependencias críticas tienen estado explícito.
- Se comprueba una ruta real de cada módulo con cuentas y datos sintéticos autorizados.
- Se confirma identidad del release en Render y Vercel.
- Se conserva un release anterior identificable para rollback.
- No se habilitan facturación ni servicios nuevos.

Una prueba omitida, fallida o sin evidencia se clasifica como pendiente; no cuenta como aprobada.

## 9. Historial de revisión

- Auditoría documental y de configuración: realizada.
- Revisión de logs y métricas Render: realizada; series principales ausentes en la ventana consultada.
- Verificación de despliegues Vercel/Render y SHA: realizada.
- Restauración real de backups: pendiente.
- Reparación de reglas y CI: pendiente.
- Prueba funcional autenticada en producción: no realizada.
- No se modificaron datos, reglas Firebase, secretos ni configuración de facturación.
