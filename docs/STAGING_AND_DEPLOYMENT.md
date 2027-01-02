# Zoovio PET — Guía de Ambientes, Despliegue, Rollback, Respaldo y Monitoreo

## 1. Separación de Ambientes (Local / Emulador, Staging y Producción)

| Ambiente | Propósito | Proyecto Firebase / BD | Origen de Reglas y Secretos |
|---|---|---|---|
| **Local / CI Emulators** | Pruebas unitarias, RBAC/ABAC, Firestore Rules, Storage Rules y API `/api/files/*` sin costo ni impacto | `zoovio-vet-rules-ci-test` (Auth `:9099`, Firestore `:8080`, Storage `:9199`) | Emuladores locales (`FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`) |
| **Staging / Piloto Controlado** | Validación E2E con clínicas piloto invitadas antes de producción | Proyecto Firebase dedicado de staging + BD nominal configurada vía `FIREBASE_PROJECT_ID` y `FIRESTORE_DATABASE_ID` | Variables de entorno del servidor (Cloud Run / Render Secret Manager); nunca en el repositorio |
| **Producción** | Operación pública oficial | `quantum-house-43rp2` · BD nominal `ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d` · Bucket `quantum-house-43rp2.firebasestorage.app` | Secret Manager / variables inyectadas en tiempo de ejecución; acceso restringido |

> **Regla crítica de integridad:** Ninguna prueba automatizada ni script de CI debe conectarse a la base nominal de producción ni ejecutar `firebase deploy` automáticamente sin revisión manual.

---

## 2. Variables de Entorno Requeridas

Consulta `.env.example` como plantilla sin secretos:

- **Backend / Express (`server.ts`):**
  - `PORT` (por defecto `3000`)
  - `APP_URL` (origen público permitido por CORS)
  - `FIREBASE_PROJECT_ID`, `FIRESTORE_DATABASE_ID`, `FIREBASE_STORAGE_BUCKET`
  - `GOOGLE_APPLICATION_CREDENTIALS` (o Application Default Credentials en Cloud Run)
  - `GEMINI_API_KEY` (exclusiva de backend para PetBot IA y OCR)
  - `GOOGLE_MAPS_SERVER_API_KEY` (geocodificación server-side)
- **Frontend (`VITE_*` públicas / restringidas por dominio):**
  - `VITE_GOOGLE_MAPS_API_KEY` (restringida por HTTP Referrer en GCP)
  - `VITE_AZURE_AD_CLIENT_ID`, `VITE_AZURE_AD_TENANT_ID` (si Microsoft OAuth está activo)
  - `VITE_FIREBASE_VAPID_KEY` (Web Push FCM)
- **Solo pruebas aisladas:** `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, `FIREBASE_STORAGE_EMULATOR_HOST`. **Nunca definirlas en staging/producción.**

---

## 3. Flujo de Despliegue Seguro

### 3.1. Pre-despliegue obligatorio (CI Gate)
Antes de promover cualquier cambio a Staging o Producción, ejecutar:
1. `npm run lint` (`tsc --noEmit`)
2. `npm run lint:rules` (`eslint firestore.rules`)
3. `npm test` (pruebas unitarias, RBAC/ABAC, archivos clínicos, vinculación provisional y PetBot)
4. `firebase emulators:exec --project zoovio-vet-rules-ci-test --only auth,firestore,storage "npx tsx --test tests/emulator/*.emulator.test.ts"`
5. `npm run build` (compilación de Vite SPA)
6. `npm run test:e2e` (flujos Playwright desktop y mobile)

### 3.2. Despliegue manual controlado de reglas Firebase (solo tras aprobar Gate)
- Verificar proyecto y base nominal antes de aplicar:
  - `firebase use <project-id-staging-o-prod>`
  - Revisar `firebase.json` (`database`: `ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d`, `rules`: `firestore.rules`, `storage.rules`).
- Desplegar reglas de Firestore y Storage de forma explícita y auditada:
  - `firebase deploy --only firestore:rules,storage`

### 3.3. Despliegue de la aplicación Node/Express + SPA (Render / Cloud Run)
- **Blueprint `render.yaml`:** utiliza `bun install --frozen-lockfile && bun run build`, inicia con `node --import tsx server.ts` y valida `healthCheckPath: /api/health`.
- Configurar todas las variables marcadas `sync: false` directamente en el panel cifrado de Render o Secret Manager de Cloud Run.

---

## 4. Procedimiento de Rollback

1. **Rollback de código / servidor:** Promover la imagen de contenedor o deploy anterior en Cloud Run / Render Render está configurado con despliegue automático condicionado a checks; para rollback, seleccionar y promover el deploy anterior verificado desde el historial del servicio. No asumir que `autoDeploy` está desactivado.
2. **Rollback de reglas (`firestore.rules` / `storage.rules`):**
   - Restaurar la versión previa etiquetada de `firestore.rules` y `storage.rules`.
   - Ejecutar `npm run lint:rules` y la suite de emuladores antes de re-desplegar: `firebase deploy --only firestore:rules,storage`.
   - En Firebase Console → Firestore / Storage → *Rules* → *Version History*, también es posible revertir instantáneamente a la revisión anterior publicada.
3. **Rollback de migración de archivos heredados (`/api/files/clinical/migrate-legacy`):**
   - La migración es **estrictamente no destructiva**: conserva intactos los campos legados en `clinicVetOps` y `medicalRecords` y añade únicamente metadatos en `clinicalFiles` y referencias `centralizedFileId`. Ante cualquier anomalía, la lectura de respaldo desde campos legados sigue operativa sin pérdida de datos.

---

## 5. Respaldo y Recuperación (Backup & Recovery)

1. **Firestore:** verificar primero en la consola del proyecto qué exportaciones administradas están realmente programadas y qué retención/destino tienen. El comando siguiente es una referencia operativa, no evidencia de que exista un backup activo:
   - `gcloud firestore export gs://<backup-bucket>/firestore/$(date +%Y-%m-%d) --database="<database-id-confirmado>"`
   - No crear buckets, habilitar facturación ni programar exportaciones sin revisar permisos, coste, retención y aprobación. Restaurar únicamente en un proyecto/base aislado.
2. **Firebase Storage:** no asumir que Object Versioning está habilitado. Verificar la política real del bucket, retención y coste antes de activarlo. Los registros de auditoría y hashes de exportación JSON no demuestran por sí solos integridad binaria ni recuperación de todos los objetos.
3. **PostgreSQL auxiliar:** confirmar si el servicio está realmente configurado y qué backups incluye su plan. No activar PITR ni snapshots de pago sin autorización.
4. **Prueba de restauración:** documentar origen de la copia, destino aislado, fecha, conteos, relaciones, archivos, hashes, duración y resultado. Hasta completar una restauración real, la capacidad de recuperación se considera no demostrada.

**Límite de evidencia:** `src/lib/backupIntegrity.ts` sella y verifica contenido JSON con SHA-256; no crea, programa ni restaura copias de seguridad.

---

## 6. Monitoreo, Cuotas y Alertas

- **Disponibilidad:** `GET /api/health` informa disponibilidad básica del proceso. `GET /api/ready` expone señales de dependencias; verificar sus campos individualmente y no asumir que HTTP 200 equivale a que todas las dependencias críticas estén listas.
- **Errores HTTP y Seguridad:**
  - Alertar ante picos de `HTTP 5xx` en `/api/files/*`, `/api/vet/*` y `/api/petbot/chat`.
  - Revisar periódicamente `clinicalQuarantine` y `clinicalFileAudit` (`outcome: 'quarantined' | 'denied'`) para detectar intentos de carga de archivos maliciosos o abuso de permisos.
  - Monitorizar errores `429` (rate limiting / cuota de Gemini API) en PetBot IA.
- **Costos y cuotas:** revisar el consumo disponible en los paneles de los proveedores y los límites del plan actual. No crear presupuestos de facturación, alertas de billing, servicios ni recursos de pago sin autorización. Verificar que las reglas Firestore no provoquen lecturas adicionales evitables (`get()`/`exists()`).
- **Privacidad de logs:** mantener rutas y códigos allowlisted; nunca registrar cuerpos, tokens, parámetros privados, identificadores clínicos o mensajes libres.
