# Zoovio Pet — configuración externa de autenticación social nativa

La app móvil usa Capacitor 9 y `@capacitor-firebase/authentication` 9.x. Los tres proveedores obtienen credenciales con SDK nativos y crean la sesión que consume el Firebase JavaScript SDK para Firestore y Storage. No se crea un segundo sistema de usuarios.

## Proyecto Firebase

Proyecto: `quantum-house-43rp2`.

- Android application ID: `co.zoovio.pet`.
- iOS bundle ID: debe coincidir con `PRODUCT_BUNDLE_IDENTIFIER` del proyecto Xcode.

Descargar desde Firebase Console los archivos generados para esas aplicaciones:
- Android: `google-services.json` → `android/app/google-services.json`.
- iOS: `GoogleService-Info.plist` → `ios/App/App/GoogleService-Info.plist`.

No crear estos archivos a mano ni reutilizar archivos de otra aplicación Firebase. No incluir credenciales privadas en el repositorio público.

En Firebase Authentication → Sign-in method, habilitar Google, Microsoft y Facebook y configurar las credenciales de cada proveedor. Confirmar que los dominios de autenticación estén autorizados.

## Google

- Registrar el cliente OAuth Android para `co.zoovio.pet` y añadir la huella SHA-1 del certificado de depuración y, antes de distribuir, la huella del certificado de firma de Play.
- Confirmar el cliente OAuth web del mismo proyecto Firebase. El SDK nativo devuelve el ID token y el Firebase JS SDK establece la sesión utilizada por la aplicación.
- Confirmar que la aplicación Firebase iOS está registrada con el bundle ID correcto.

## Microsoft

- Registrar la aplicación en Microsoft Entra ID.
- Configurar el ID de aplicación y secreto de cliente en el proveedor Microsoft de Firebase Authentication.
- Definir el tenant permitido (`common` solo si la política de acceso lo permite) y verificar la URL de retorno indicada por Firebase.

## Facebook

- Crear/configurar la app en Meta for Developers y habilitar Facebook Login para Android e iOS.
- Configurar App ID y App Secret en Firebase Authentication → Facebook, junto con la URL de retorno que muestra Firebase.
- Registrar package name, clase de actividad y datos de plataforma requeridos por Meta. Para iOS registrar el URL scheme `fb<APP_ID>` y las claves que indique la versión del SDK.
- Revisar modo Live, permisos de correo y usuarios de prueba en Meta antes de permitir cuentas externas.

## Validación obligatoria

La CI valida TypeScript, compilación Android, shell y controles de rol con emuladores. No puede certificar OAuth nativo real sin los archivos Firebase, clientes OAuth, configuración Meta/Entra y una prueba en dispositivos Android/iOS.

No activar producción, no publicar en tiendas ni incorporar secretos privados al repositorio. Si falta la configuración nativa, el proveedor debe devolver un error visible y no crear una sesión incompleta.

## App Check nativo (fase de integración)

El proyecto integra `@capacitor-firebase/app-check` 9.x, compatible con Capacitor 9. La inicialización se ejecuta antes de montar React y antes de que la aplicación cree listeners de Firestore/Storage:

- Android: Play Integrity.
- iOS: App Attest.
- Web: reCAPTCHA v3 cuando existe `VITE_FIREBASE_APPCHECK_SITE_KEY`.
- Emuladores: App Check se omite únicamente cuando `VITE_ZOOVIO_EMULATORS=1` o `VITE_ZOOVIO_PREVIEW_SAFE=1`.

La app iOS instala `FirebaseAppCheckPlugin.installProviderFactory()` antes de `FirebaseApp.configure()`, y Capacitor usa Swift Package Manager para el plugin.

**Configuración externa todavía obligatoria antes de validar en un dispositivo:**

- Registrar la app Android `co.zoovio.pet` y la app iOS con el Bundle ID del proyecto Xcode en Firebase.
- Añadir los archivos oficiales `google-services.json` y `GoogleService-Info.plist` en sus rutas nativas locales/secretas. No crear archivos ficticios ni reutilizar los de otra app.
- Activar Play Integrity en App Check para Android y App Attest para iOS.
- Mantener App Check en modo monitorización hasta validar métricas y tráfico; no activar enforcement global sin confirmar que todos los clientes web actuales tienen tokens válidos.
- Configurar y probar verificación del token App Check en el backend Express antes de exigirlo en endpoints propios.

La inicialización nativa usa el token del plugin como `CustomProvider` del SDK JavaScript. La validación del backend propio sigue siendo una tarea separada: el SDK no protege automáticamente los endpoints Express.

## Persistencia de sesión móvil

El SDK JavaScript de Firebase Auth utiliza un adaptador de persistencia nativo compatible con el contrato interno de Firebase Auth y respaldado por `capacitor-secure-storage-plugin` 0.15.x. La sesión se guarda mediante iOS Keychain y Android Keystore; no se usa `inMemoryPersistence` ni `localStorage` como almacén de credenciales. La app comprueba el almacén seguro antes de importar Firebase Auth y falla de forma cerrada si no puede escribir, leer y eliminar la clave de prueba. El cierre de sesión de Firebase debe eliminar el estado persistido. La app web conserva la persistencia de navegador existente.

El plugin usa almacenamiento seguro nativo; su fallback web no es seguro y no se utiliza en producción web. Android mantiene `allowBackup=false` para evitar restaurar ciphertext sin la clave del Keystore.

## Arquitectura de sesión

- Google y Facebook usan `skipNativeAuth` para obtener el token nativo sin dejar una sesión Firebase nativa paralela.
- Microsoft devuelve la credencial OAuth desde el SDK nativo; la sesión nativa temporal se cierra y la sesión principal se establece con `signInWithCredential` en el Firebase JS SDK.
- El cierre de sesión limpia Firebase JS Auth y el estado nativo del plugin.
- El control de rol, admisión, verificación de correo y reglas Firestore siguen siendo los gates existentes; autenticarse con un proveedor no concede automáticamente acceso clínico ni privilegios de clínica/tienda/admin.