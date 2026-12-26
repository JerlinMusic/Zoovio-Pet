# Configuración segura de Firebase Admin y Google Maps en Render

Esta guía es necesaria para habilitar las operaciones de servidor de Zoovio Market, archivos clínicos, geocodificación y servicios que usan Firebase Admin. No contiene ni debe contener credenciales reales.

## 1. Crear una identidad exclusiva para el backend

En Google Cloud Console, dentro del proyecto `quantum-house-43rp2`:

1. Crea una cuenta de servicio dedicada a Zoovio PET Runtime, distinta de la cuenta personal y distinta de la identidad federada de GitHub Actions.
2. Concede el rol `roles/datastore.user` en el proyecto para las operaciones de lectura/escritura Firestore. Google documenta este rol para aplicaciones y cuentas de servicio.
3. Concede `roles/storage.objectUser` en el bucket `quantum-house-43rp2.firebasestorage.app` para crear, leer, actualizar y eliminar objetos de almacenamiento. No concedas `Storage Admin` ni `Editor` al proyecto.
4. Genera una clave JSON únicamente si el entorno de ejecución de Render no puede usar una federación directa compatible. Guarda el archivo localmente en un lugar seguro; no lo pegues en el repositorio, en un issue, en logs o en el chat.

La identidad del backend no necesita permisos de administración de IAM, despliegue de reglas ni administración del proyecto.

## 2. Cargar la credencial como Secret File en Render

En Render Dashboard:

1. Abre el servicio `zoovio-pet` (plan Free).
2. Ve a **Environment → Secret Files** y agrega un archivo, por ejemplo:

   `/etc/secrets/zoovio-firebase-admin.json`

3. Carga allí el JSON de la cuenta de servicio de Runtime. No lo crees como variable de texto multilínea ni como archivo versionado en Git.
4. En **Environment → Environment Variables**, define:

   | Variable | Valor |
   |---|---|
   | `GOOGLE_APPLICATION_CREDENTIALS` | `/etc/secrets/zoovio-firebase-admin.json` |
   | `FIREBASE_PROJECT_ID` | `quantum-house-43rp2` |
   | `FIRESTORE_DATABASE_ID` | `ai-studio-d9fde5aa-286d-4c98-a54a-01c4bbbef94d` |
   | `FIREBASE_STORAGE_BUCKET` | `quantum-house-43rp2.firebasestorage.app` |

5. Guarda los cambios y espera el redeploy. Mantén el servicio en el plan Free; esta guía no requiere cambiar de plan ni habilitar facturación.

El código de `src/lib/firebaseAdmin.ts` comprueba que la ruta indicada exista y utiliza Application Default Credentials a través de Google Auth.

## 3. Configurar Google Maps por separado

La geocodificación de clínicas requiere una clave de servidor. Define `GOOGLE_MAPS_SERVER_API_KEY` en las variables cifradas de Render. Habilita únicamente las APIs de Google Maps necesarias para las operaciones que utiliza Zoovio PET y restringe la clave según las capacidades de restricción disponibles para el proyecto.

La clave del navegador es distinta. `VITE_GOOGLE_MAPS_API_KEY` se incorpora durante el build del frontend y debe restringirse por HTTP referrer a los dominios oficiales. No reutilices la clave de servidor en el navegador. Para builds de Vercel, define esa variable en el entorno de Vercel correspondiente si el frontend se compila allí.

## 4. Verificación posterior al despliegue

No consideres listo el backend hasta comprobar:

- En el inicio de Render, desaparece el mensaje `market/store: unavailable` por credenciales Admin ausentes.
- `GET /api/health` responde correctamente.
- Las rutas autorizadas de Zoovio Market pueden consultar categorías/productos y persistir cambios de prueba sin datos reales.
- Una carga clínica de prueba puede subirse, leerse y eliminarse en Storage usando una cuenta clínica sintética y reglas de prueba.
- `/api/maps/geocode-clinics` deja de responder 503 por ausencia de configuración, y la geocodificación devuelve una respuesta válida para una dirección de prueba no sensible.
- No aparecen claves, tokens ni contenido de archivos secretos en logs.

Realiza las comprobaciones de escritura con cuentas sintéticas y registros claramente marcados como prueba. Elimina esos registros al terminar.

## 5. Cierre de seguridad

- No concedas Owner, Editor, Firebase Admin o Storage Admin a la cuenta de servicio Runtime.
- No subas una clave JSON al repositorio ni la insertes en `.env`, `render.yaml`, `vercel.json` o el historial de Git.
- Rota inmediatamente la clave si se expone accidentalmente.
- Comprueba que los permisos Firestore y Storage en cliente sigan siendo los definidos por `firestore.rules` y `storage.rules`; una credencial Admin no sustituye esas reglas para los usuarios del frontend.
