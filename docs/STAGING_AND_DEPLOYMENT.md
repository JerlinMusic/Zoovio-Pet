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
Antes de promover cualquier cambio a producción, deben terminar correctamente:
1. `npm run lint` (TypeScript).
2. `npm run lint:rules` (Firestore Rules).
3. `npm test` (unitarias y RBAC/ABAC).
4. Emuladores aislados Auth, Firestore y Storage.
5. `npm run build` (Vite SPA y bundle inicial).
6. `npm run test:e2e` (Playwright escritorio y móvil).
7. Flujo móvil de registro con emuladores Firebase para perfiles de propietario, clínica y tienda.

Ninguna prueba automatizada se conecta a la base nominal de producción.

### 3.2. Publicación controlada de reglas Firebase
- El repositorio incluye `.github/workflows/firebase-rules-deploy.yml`, que se ejecuta después de que el CI de `main` haya terminado correctamente y publica únicamente `firestore.rules` en `quantum-house-43rp2`.
- Se autentica con Workload Identity Federation de Google Cloud; no usa claves JSON de cuenta de servicio ni `FIREBASE_TOKEN`.
- Requiere los secretos `GCP_WIF_PROVIDER` y `GCP_SERVICE_ACCOUNT`, y que la cuenta de servicio tenga `roles/firebaserules.admin` en el proyecto y la relación `roles/iam.workloadIdentityUser` para el principal federado del repositorio.
- La configuración IAM y los valores que deben guardarse en GitHub están documentados en `docs/firebase-rules-deploy-setup.md`.
- Si la federación no está configurada o la publicación falla, no se considera habilitado el registro público en producción. No se debe relajar el requisito de identidad verificada ni aprobar automáticamente cuentas clínicas.
- El despliegue de Storage sigue siendo un paso separado y no debe incluirse en este flujo de reglas Firestore.

### 3.3. Despliegue de la aplicación Node/Express + SPA
- **Render:** servicio web en plan Free, compila con `bun install --frozen-lockfile && bun run build`, inicia con `node --import tsx server.ts` y valida `/api/health`. El despliegue automático de `main` está condicionado a que pasen los checks.
- **Vercel:** el proyecto de frontend conserva su configuración de proxy hacia Render; un preview `READY` no equivale por sí solo a que producción esté actualizada.
- **Cloudflare Workers:** los previews usan `npx wrangler preview`. Para producción, la configuración del Worker debe apuntar a `main` y usar `npx wrangler deploy`; verificar el build publicado y su versión antes de declarar el despliegue completo.
- Configurar todas las variables marcadas `sync: false` directamente en el panel cifrado de Render o Secret Manager; nunca guardarlas en el repositorio.

---

## 4. Procedimiento de Rollback

1. **Rollback de código / servidor:** Promover la imagen de contenedor o deploy anterior en Cloud Run / Render (`autoDeploy: false` permite reversión inmediata de un clic al release previo estable).
2. **Rollback de reglas (`firestore.rules` / `storage.rules`):**
   - Restaurar la versión previa etiquetada de `firestore.rules` y `storage.rules`.
   - Ejecutar `npm run lint:rules` y la suite de emuladores antes de re-desplegar: `firebase deploy --only firestore:rules,storage`.
   - En Firebase Console → Firestore / Storage → *Rules* → *Version History*, también es posible revertir instantáneamente a la revisión anterior publicada.
3. **Rollback de migración de archivos heredados (`/api/files/clinical/migrate-legacy`):**
   - La migración es **estrictamente no destructiva**: conserva intactos los campos legados en `clinicVetOps` y `medicalRecords` y añade únicamente metadatos en `clinicalFiles` y referencias `centralizedFileId`. Ante cualquier anomalía, la lectura de respaldo desde campos legados sigue operativa sin pérdida de datos.

---

## 5. Respaldo y Recuperación (Backup & Recovery)

1. **Firestore (base nominal):**
   - Programar exportaciones administradas diarias hacia un bucket GCS dedicado con retención mínima de 30 días y cifrado CMEK/Google-managed:
     - `gcloud firestore export gs://<backup-bucket>/firestore/$(date +%Y-%m-%d) --database="ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d"`
   - Verificar periódicamente restauración sobre un proyecto/base de staging (nunca sobre producción en vivo).
2. **Firebase Storage (`/clinicalFiles/**` y `/quarantine/**`):**
   - Habilitar **Object Versioning** en el bucket de Cloud Storage (`quantum-house-43rp2.firebasestorage.app` o equivalente de ambiente) y reglas de ciclo de vida para versiones no actuales (p. ej. 90 días).
   - Mantener los registros en `clinicalFileAudit` e inventarios `checksum` SHA-256 para verificar integridad binaria en restauraciones.
3. **PostgreSQL auxiliar (si se utiliza en el entorno):**
   - Activar snapshots automáticos diarios del proveedor (PITR / backups gestionados) antes del piloto.

---

## 6. Monitoreo, Cuotas y Alertas

- **Disponibilidad:** Monitorizar `GET /api/health` (espera `HTTP 200`, `{ ok: true }`) cada 60 s.
- **Errores HTTP y Seguridad:**
  - Alertar ante picos de `HTTP 5xx` en `/api/files/*`, `/api/vet/*` y `/api/petbot/chat`.
  - Revisar periódicamente `clinicalQuarantine` y `clinicalFileAudit` (`outcome: 'quarantined' | 'denied'`) para detectar intentos de carga de archivos maliciosos o abuso de permisos.
  - Monitorizar errores `429` (rate limiting / cuota de Gemini API) en PetBot IA.
- **Costos y Cuotas Firebase / GCP:**
  - Configurar presupuestos y alertas en Google Cloud Billing (50%, 80%, 100%) para lecturas/escrituras de Firestore, almacenamiento y egress de Storage, y consumo de Gemini API.
  - Verificar que las reglas optimizadas de Firestore no generen lecturas innecesarias (`get()`/`exists()`) por petición.
