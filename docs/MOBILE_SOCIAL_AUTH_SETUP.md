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

## Arquitectura de sesión

- Google y Facebook usan `skipNativeAuth` para obtener el token nativo sin dejar una sesión Firebase nativa paralela.
- Microsoft devuelve la credencial OAuth desde el SDK nativo; la sesión nativa temporal se cierra y la sesión principal se establece con `signInWithCredential` en el Firebase JS SDK.
- El cierre de sesión limpia Firebase JS Auth y el estado nativo del plugin.
- El control de rol, admisión, verificación de correo y reglas Firestore siguen siendo los gates existentes; autenticarse con un proveedor no concede automáticamente acceso clínico ni privilegios de clínica/tienda/admin.