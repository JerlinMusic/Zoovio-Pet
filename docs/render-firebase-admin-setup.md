# Zoovio PET — requisito de proyecto Firebase estándar y backend seguro sin Blaze

## Estado del proyecto actual

El proyecto `quantum-house-43rp2` aparece en Firebase Console como **Google AI Studio Starter Tier**. No es un proyecto estándar administrado por el propietario. Google documenta que los Starter Tier son administrados por Google, no permiten modificar roles IAM ni crear cuentas de servicio, y no admiten operaciones server-side de Firebase Admin SDK que requieran permisos IAM.

Por eso, cargar un archivo de cuenta de servicio en Render **no resuelve** el problema del proyecto actual. El backend registra `market/store: unavailable` porque no puede obtener acceso Admin a Firestore. No concedas roles ni generes claves dentro de este Starter Tier: no es un proyecto en el que el propietario pueda administrar IAM.

Referencias:
- https://firebase.google.com/docs/ai-assistance/ai-studio-integration
- https://docs.cloud.google.com/docs/starter-tier/

## Arquitectura objetivo compatible con Spark y sin facturación

Para conservar el objetivo de no activar facturación:

- **Firebase Authentication:** correo/contraseña y Google Sign-In. Microsoft se puede habilitar en un proyecto estándar si se configura el proveedor OAuth externo.
- **Cloud Firestore:** proyecto estándar propiedad del titular, plan Spark, con cuotas y reglas de seguridad. Crear y controlar las reglas con CI.
- **Archivos clínicos y adjuntos:** Cloudflare R2 en clase Standard, con límites de uso y monitoreo. Cloud Storage for Firebase ya requiere Blaze incluso para sus buckets predeterminados; no se debe intentar usarlo en Spark.
- **Autenticación SMS:** mantenerla deshabilitada mientras el proyecto siga en Spark, porque Phone Auth requiere facturación/Blaze. No mostrar un método de acceso que no pueda completarse.
- **Backend Render:** mantener plan Free. El servicio recibe acceso Firestore mediante una identidad de servicio del nuevo proyecto estándar, y acceso a R2 mediante credenciales S3 restringidas al bucket.
- **Reglas:** los usuarios del navegador siguen sujetos a Firestore Security Rules. La credencial Admin del servidor no sustituye validación de ID tokens, control RBAC/ABAC ni autorización por propietario/clínica/tienda.

Cloudflare publica un nivel gratuito de R2 con 10 GB-mes de almacenamiento Standard, 1 millón de operaciones clase A y 10 millones clase B por mes, con egreso gratuito. El uso que exceda esos límites puede generar cargos; el lanzamiento debe aplicar cuotas de archivos, límites por usuario y alertas.

## 1. Crear un proyecto estándar propiedad del titular

En Firebase Console:

1. Crea un proyecto nuevo de propiedad del usuario. No reutilices `quantum-house-43rp2` como destino de producción mientras siga siendo Starter Tier.
2. No vincules una cuenta de Cloud Billing. Mantén el plan Spark.
3. Registra la aplicación web de Zoovio PET y guarda la configuración Firebase pública actualizada.
4. Habilita Email/Password y Google Sign-In. Configura dominios autorizados, URL de soporte y OAuth. No habilites Phone/SMS en Spark.
5. Crea la base Firestore con el ID que se acuerde para Zoovio PET y en la región seleccionada para producción. Evita que la nueva base dependa del grupo de cuota compartida del proyecto Starter Tier.
6. Aplica las reglas Firestore probadas desde este repositorio.

No cambies el proyecto de producción ni migres datos hasta que exista un respaldo verificable y un plan de migración de Auth, Firestore y referencias de archivos.

## 2. Cuenta de servicio de Runtime del proyecto estándar

Solo después de crear el proyecto estándar:

1. Crea una cuenta de servicio dedicada a Zoovio PET Runtime, separada de la identidad de GitHub Actions.
2. Concede `roles/datastore.user` en el proyecto para lectura/escritura Firestore. No asignes Owner ni Editor.
3. Si el código de servidor utiliza `verifyIdToken(token, true)` (comprobación de revocación por Admin SDK), concede también el rol mínimo de Firebase Authentication Viewer que exige esa operación. El modo `rest` actual verifica revocación a través de la API autenticada de Firebase y evita requerir ese permiso Admin adicional.
4. Genera una clave de servicio solo cuando no exista una alternativa federada admitida por Render. Guárdala de forma segura fuera de Git.
5. En Render Dashboard → servicio `zoovio-pet` → **Environment → Secret Files**, carga el archivo, por ejemplo:

   `/etc/secrets/zoovio-firebase-admin.json`

6. En las variables de Render establece:

   | Variable | Valor |
   |---|---|
   | `GOOGLE_APPLICATION_CREDENTIALS` | `/etc/secrets/zoovio-firebase-admin.json` |
   | `FIREBASE_PROJECT_ID` | ID del nuevo proyecto estándar |
   | `FIRESTORE_DATABASE_ID` | ID de la base Firestore nueva |
   | `FIREBASE_STORAGE_BUCKET` | No usar Firebase Storage en Spark; retirar la dependencia al completar R2 |

No pegues la clave en el chat, no la incluyas en archivos versionados y no la imprimas en logs.

## 3. Cloudflare R2 para archivos privados

1. Crea un bucket privado de R2 en clase Standard.
2. Crea credenciales S3 con permiso únicamente sobre ese bucket y con operaciones necesarias para crear, leer, listar cuando sea imprescindible, sobrescribir y borrar objetos.
3. Configura CORS para los dominios oficiales, pero no habilites acceso público al bucket.
4. En Render guarda las credenciales como variables cifradas: `R2_ACCOUNT_ID`, `R2_BUCKET`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` y el endpoint S3 del account.
5. Las descargas clínicas deben pasar por endpoints autorizados del backend o URL firmadas de corta duración. Nunca persistir URLs públicas ni dar acceso anónimo a expedientes.
6. Mantén nombres de objeto no adivinables, metadatos mínimos, verificación MIME/tamaño, aislamiento por mascota/propietario/clínica, auditoría y eliminación controlada.
7. Impón cuotas y límites para permanecer dentro de la asignación gratuita; activa alertas y revisa mensualmente el uso de R2.

La migración de documentos existentes debe conservar IDs y checksums, verificar que cada archivo se puede recuperar, actualizar referencias y conservar una ruta de rollback antes de retirar el proveedor anterior.

## 4. Identidad federada de GitHub para publicar reglas

El workflow `.github/workflows/firebase-rules-deploy.yml` ya no contiene el Starter Tier ID: exige el secreto `FIREBASE_PROJECT_ID` y falla de forma cerrada si falta. Después de crear el nuevo proyecto estándar, define ese secreto con su ID exacto. En Google Cloud crea Workload Identity Pool/Provider para GitHub Actions, restringido al repositorio `JerlinMusic/Zoovio-Pet` y a `refs/heads/main`. Concede a la cuenta de servicio de CI:

- `roles/firebaserules.admin` para publicar reglas Firebase.
- `roles/iam.workloadIdentityUser` en la cuenta de servicio para permitir la suplantación del principal federado.

Guarda en GitHub Actions los secretos `GCP_WIF_PROVIDER`, `GCP_SERVICE_ACCOUNT` y `FIREBASE_PROJECT_ID`. No uses claves JSON de larga duración en GitHub. La publicación de reglas no se ejecutará hasta que estos valores existan y la cuenta federada pueda acceder al proyecto estándar.

## 5. Validación antes del corte

Antes de mover usuarios reales:

- Respaldo exportable de Firestore y plan de restauración verificado.
- Inventario y plan de migración de usuarios Firebase Auth; conservar UIDs cuando sea posible.
- Inventario de todas las referencias a objetos de Storage y migración a R2 con checksum.
- Pruebas de Rules, RBAC/ABAC y aislamiento con cuentas sintéticas.
- Pruebas de carga/descarga R2 para owner, vet aprobado, vet pendiente y tienda.
- Pruebas de autenticación reales de email/password y Google; no mostrar SMS mientras Spark esté activo.
- Despliegue de reglas correcto, backend Render sano, Market persistente y sin errores de credenciales.
- Prueba de recuperación/rollback antes de abrir la inscripción pública.

**No se debe habilitar el registro real en producción, cambiar el proyecto activo ni retirar el Starter Tier hasta que los pasos de migración, datos, archivos y autenticación hayan pasado.**

