# Zoovio PET móvil — Fase 2: consolidación y preparación de release

Fecha de corte: 28-12-2026  
Repositorio: `JerlinMusic/Zoovio-Pet`  
Rama de trabajo: `feat/mobile-release-readiness`  
Base: `main` — `87f19638d23c120dd780ab240cc9c3af7ab3cc03`  
Alcance: aplicación Capacitor Android/iOS exclusiva para propietarios.

## Principios que no se negocian

- Una sola aplicación y una sola fuente de verdad: Firebase y backend existentes.
- No duplicar perfiles, mascotas, historiales, clínicas, pedidos ni servicios.
- El cliente móvil no habilita paneles de clínica, tienda o administración.
- Los gates de acceso de servidor y Firestore/Storage siguen siendo la autoridad; ocultar UI no es seguridad.
- No incluir secretos, archivos nativos de Firebase, certificados o claves de firma en el repositorio público.
- No activar facturación, contratar servicios, comprar cuentas de tienda ni publicar sin autorización expresa.

## Estado de partida verificado

- PR #39 está fusionado; la rama móvil original ya forma parte de `main`.
- Android e iOS tienen proyectos Capacitor 9.2.x con app ID `co.zoovio.pet`.
- La app usa build local `dist`; no carga la web de producción remota dentro del WebView.
- El shell propietario y la barra inferior existen: Inicio, Mascotas, Citas, Market y PetBot.
- En el commit `87f1963`, CI aprobó auditoría de dependencias, TypeScript, reglas, unit/RBAC, build web, Capacitor sync, Android debug APK y emuladores Auth/Firestore/Storage. La suite E2E completa todavía estaba en ejecución al iniciar esta fase; no declarar aprobadas las pruebas móviles hasta su conclusión.
- Vercel publicó el commit `87f1963` en producción. Render continúa en un despliegue anterior; no se ha confirmado un deploy nuevo de ese commit.
- El repositorio no contiene `android/app/google-services.json` ni `ios/App/App/GoogleService-Info.plist`. La autenticación social nativa, App Check y push real no se pueden certificar sin registrar y configurar ambas aplicaciones Firebase.
- CI compila Android debug, pero no firma APK/AAB de release. iOS no se compila en el runner Linux; requiere macOS/Xcode.
- El Market móvil debe seguir etiquetando con honestidad los flujos simulados; no presentar un pago como confirmado sin pasarela y conciliación reales.

## Frente 1 — Autenticación y seguridad móvil

### Implementado en esta rama

- Cambiar Firebase JS Auth nativo a un adaptador de persistencia que almacena el estado serializado en Keychain (iOS) y Android Keystore mediante `capacitor-secure-storage-plugin`; la app valida el almacenamiento antes de inicializar Auth.
- Integrar `@capacitor-firebase/app-check` 9.x con Play Integrity (Android), App Attest (iOS) y un CustomProvider para el SDK Firebase JavaScript.
- Inicializar App Check antes de montar React y antes de que la aplicación empiece a escuchar Firestore/Storage.
- Instalar la factoría nativa de App Check en el AppDelegate de iOS y configurar la opción SwiftPM requerida.

### Validación pendiente

- Ejecutar login, registro, verificación, recuperación, cierre de sesión, expiración y revocación en Android/iOS reales.
- Probar reanudación tras matar el proceso y reiniciar el dispositivo.
- La persistencia nativa ya cuenta con adaptador Keychain/Keystore y pruebas unitarias del contrato de almacenamiento. Falta certificar restauración real tras cierre forzado/reinicio en dispositivos Android e iOS y comprobar compatibilidad al actualizar Firebase Auth; hasta entonces se considera implementada en código, no certificada en dispositivo.
- Verificar la configuración App Check real en Firebase y backend. La inicialización cliente por sí sola no protege los endpoints Express.
- Revisar cada listener/endpoint para asegurar que una sesión no propietaria no consulta datos antes de ser rechazada.

## Frente 2 — Paridad funcional del propietario

Validar en el contenedor nativo, no solo por presencia de componentes web:

- Perfil y CRUD de mascotas.
- Pasaporte digital, QR, creación, permisos, expiración y revocación.
- Expediente, historial clínico, vacunas, tratamientos y documentos.
- Citas: solicitar, consultar, cancelar/reprogramar cuando esté permitido y confirmar desde clínica.
- Chat: mensajes, adjuntos, cámara/selector, notas de voz y reconexión.
- Notificaciones dentro de la app y alertas locales.
- PetBot IA: contexto del propietario, token, límites, cuota, errores 429 y conectividad.
- Market comprador: catálogo, carrito y pedidos. No exponer workspace de vendedor/admin y no afirmar pagos reales donde la pasarela no esté activa.
- Emergencias y mascotas extraviadas, con enlaces/QR de alcance limitado.

Criterio de aceptación: cada dominio demuestra lectura/escritura autorizada, estados vacío/carga/error, aislamiento entre dos propietarios y sincronización web↔móvil sin duplicados.

## Frente 3 — Experiencia nativa

- Validar safe areas, teclado, scroll, barra inferior y botón atrás Android.
- Definir allowlist de deep links y apertura segura de enlaces externos.
- Medir arranque, memoria, tamaño del bundle y respuesta de interacción en dispositivos reales.
- Política offline: cachear solo lo imprescindible, separar datos por UID, no mostrar datos de un usuario anterior y no confirmar acciones que no se sincronizaron.
- Evaluar el almacenamiento del journal offline y adjuntos; cifrar en reposo antes de ampliar la caché clínica.
- Integrar push nativo solo con FCM/APNs configurados y probar primer plano, segundo plano, cierre y revocación.

## Frente 4 — Validación integral

- CI debe completar TypeScript, lint de reglas, pruebas unitarias/RBAC, build, `cap sync`, APK debug, emuladores Auth/Firestore/Storage, E2E completa y suites específicas de autenticación/aislamiento móvil.
- Añadir escenarios negativos: UID ajeno, rol vet/store/admin, perfil incompleto, correo no verificado, token revocado, App Check ausente y pérdida de red.
- Playwright 390×844 es una prueba de viewport, no certificación de un dispositivo.
- Android: emulador API soportada y dispositivo físico con build de prueba.
- iOS: simulador y dispositivo desde Xcode en macOS. No afirmar compatibilidad iOS certificada solo por `cap sync`.

## Frente 5 — Preparación de publicación

- Establecer versionado coherente Android/iOS y notas de versión.
- Preparar APK de QA y AAB release; firmar solo con keystore y secretos protegidos fuera del repo.
- Configurar Bundle ID, App Attest entitlement, perfiles y firma de iOS desde Xcode.
- Verificar iconos/splash, permisos mínimos, deep links, política de privacidad, soporte, clasificación por edades y declaraciones de datos.
- Resolver `PRIVACY_POLICY_VERSION` actualmente provisional antes de publicar.
- Crear fichas de Google Play y App Store, capturas reales y descripción.
- No enviar a revisión ni publicar hasta completar las validaciones y autorización de Jerlin.

## Bloqueos externos identificados

1. Archivos oficiales Firebase Android/iOS y registro de las dos apps en el proyecto existente `quantum-house-43rp2`.
2. Configuración de proveedores OAuth nativos Google, Microsoft y Facebook; SHA-1 de firma Android y URL schemes/callbacks de iOS.
3. App Check habilitado por app, Play Integrity y App Attest, con fase de monitorización antes de enforcement.
4. APNs key/certificate y FCM configurados para notificaciones push reales.
5. Keystore Android y certificado/provisioning profile iOS para artefactos firmados.
6. Mac/Xcode y dispositivos reales para certificación iOS.
7. Política de privacidad publicada y versión legal final.
8. Cuentas de desarrollador de tiendas: no se contratarán ni se pagarán sin autorización.

## Orden de ejecución

1. Cerrar CI actual y resolver fallos reales de E2E.
2. Validar el cambio de persistencia y App Check en emuladores/build nativo.
3. Aislar listeners/servicios por rol y completar las pruebas negativas.
4. Ejecutar la matriz funcional de propietario por dominios.
5. Completar navegación, offline, archivos y notificaciones nativas.
6. Certificar Android e iOS en dispositivos.
7. Generar artefactos firmados de QA y preparar los materiales de tienda.
8. Liberar únicamente cuando los criterios anteriores estén demostrados.

## Regla de reporte

Cada hito debe indicar commit, workflow, pruebas y resultado exacto. Separar siempre:
- implementado en código;
- compilado;
- probado en emulador;
- probado en dispositivo real;
- listo para firma;
- publicado en tienda.

No convertir una etapa en otra por inferencia.
