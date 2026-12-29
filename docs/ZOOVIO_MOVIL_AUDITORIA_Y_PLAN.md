# Zoovio Mobile — auditoría y plan de ejecución

Fecha: 27-12-2026
Rama: feat/movil-propietarios-capacitor
PR: https://github.com/JerlinMusic/Zoovio-Pet/pull/39
Base: main
Arquitectura: Capacitor sobre React/Vite existente.
Alcance: exclusivamente propietarios de mascotas.

## 1. Estado verificado

- PR abierto y en borrador; no fusionado.
- La rama tenía 8 commits y 59 archivos modificados antes de esta revisión.
- Proyectos android/ e ios/ generados.
- Capacitor 9.2.x; appId co.zoovio.pet; webDir dist.
- La configuración carga el build local y no una URL remota de producción.
- Shell móvil y barra inferior existentes: Inicio, Mascotas, Citas, Market y PetBot.
- CSS móvil contempla safe areas y movimiento reducido.
- Dependencias presentes: Capacitor core, Android, iOS, Splash Screen y Status Bar.
- Scripts presentes: mobile:sync, mobile:android, mobile:ios.
- El PR registra 466/466 pruebas unitarias, TypeScript, build y cap sync correctos en la ejecución original. No se han vuelto a ejecutar localmente en esta revisión.
- En el commit original, Vercel Preview completó; Cloudflare Workers Build falló y reportó no desplegado. El workflow security-and-quality figuró como skipped.
- No se fusionó ni se desplegó a producción.

## 2. Correcciones realizadas

- src/lib/mobileOwnerShell.ts: ahora exige sesión, perfil resuelto, ausencia de privilegio administrativo y accountType === owner. Roles vet/store/admin y perfiles desconocidos quedan fuera.
- src/lib/mobileOwnerShell.test.ts: añade regresiones para administrador, rol no resuelto y perfil ausente.
- src/App.tsx: la compuerta móvil se evalúa antes de montar la ruta pública de Market; Market dentro de la app exige decisión de propietario.
- Se añadió comentario de auditoría al PR.

Validación pendiente: estos tres cambios aún requieren ejecutar TypeScript, pruebas unitarias y build en un checkout de la rama. La compuerta visual no sustituye autorización de servidor ni reglas Firebase. Los efectos/listeners de la aplicación principal deben revisarse para asegurar que perfiles no propietarios no carguen datos de otros espacios antes de mostrar el aviso.

## 3. Matriz de paridad del propietario

La experiencia web se concentra en src/App.tsx y componentes reutilizados; no existe todavía un router móvil separado. El shell Capacitor reutiliza la aplicación empaquetada. La presencia de un componente web no equivale a una prueba nativa.

| Función | Evidencia de código | Servicio/datos | Estado móvil observado | Adaptación y aceptación |
|---|---|---|---|---|
| Login, registro y recuperación | AuthLanding.tsx, AuthRegistrationModal.tsx | Firebase Auth | UI web reutilizada; flujo nativo no verificado | Email/contraseña, recuperación, proveedores habilitados, sesión expirada; solo owner |
| Perfil | App.tsx, users/{uid} | Auth + Firestore | Datos compartidos; UI táctil no auditada | Editar perfil y reflejar cambios web↔móvil |
| Mascotas | ProgressivePetModal.tsx, PetManagementSection.tsx | Firestore pets | Tab Mascotas enlazado; CRUD nativo no verificado | Crear/editar/consultar, validación, vacío/error y sincronización |
| Pasaporte y QR | PetPassportSection.tsx, PassportPublicView.tsx | petPassports, qrAccessTokens | Componentes presentes; cámara/QR nativo no verificado | Crear/revocar tokens autorizados y abrir QR seguro |
| Historial clínico | PetTimelinePanel.tsx, App.tsx | pets/{id}/records y subcolecciones | Reutilizado; prueba nativa pendiente | Lectura íntegra, orden temporal y aislamiento por propietario |
| Vacunas y tratamientos | TreatmentsRemindersSection.tsx, CareCalendarNotificationsSection.tsx | Firestore, planes y dosis | Componentes presentes; push nativo no verificado | Consultar/actualizar tratamientos y recordatorios sin duplicados |
| Citas y reservas | BookingsServicesSection.tsx | appointments, clínicas/servicios | Tab Citas enlazado; flujo nativo pendiente | Crear, consultar, reprogramar/cancelar según permisos |
| Chat con clínica | DirectChatSection.tsx, OwnerFloatingChat.tsx | Firestore y servicios existentes | UI reutilizada; teclado/adjuntos/red móvil pendientes | Conversación autorizada, adjuntos privados y reconexión |
| Documentos | DocumentPreviewModal.tsx, DocumentPreviewAction.tsx | Firebase Storage, /api/files | Visor web reutilizado; descarga/selector nativo no verificados | Archivos autorizados, MIME y límites validados |
| PetBot IA | PetBotWidget.tsx, OwnerFloatingChat.tsx | POST /api/chat y servicios Market | Tab PetBot enlazado; prueba móvil pendiente | Token actualizado, límites, errores de red/429 y contexto propietario |
| Market comprador | MarketLivePublicStore.tsx, MarketLiveCartPanel.tsx | API Market y persistencia de pedidos | Tab Market enlazado; flujo móvil pendiente | Catálogo, carrito y pedidos autenticados; nunca portal vendedor/admin |
| Pagos | src/market/router.ts | API de cotización/pedido/pasarela | No declarar compra en vivo: preparación marca simulatedOnly=true; pagos responden 503/501 si falta adaptador | No mostrar pago confirmado sin pasarela y conciliación reales |
| Emergencias/mascotas extraviadas | LostPetEmergencySection.tsx, LostPetNetworkSection.tsx | Firestore y QR/compartir | Componentes presentes; cámara/deep links no verificados | Crear/consultar reportes permitidos y compartir enlaces seguros |
| Notificaciones | NotificationPermissionGuide.tsx, CareCalendarNotificationsSection.tsx | Notificaciones web/FCM web | No hay plugin nativo de mensajería | Permisos explícitos, FCM/APNs, foreground/background y revocación |
| Offline | caché/listeners de App.tsx, Firebase JS SDK | Firestore y almacenamiento web | APIs de navegador; persistencia nativa no certificada | Política de caché clínica y reconciliación sin persistir datos sensibles inseguramente |

## 4. Riesgos y brechas

1. Rol móvil: el gate visual se endureció, pero falta verificar que efectos/listeners no carguen datos de clínica/admin antes del rechazo. Revisar backend, Firestore y Storage sin relajar reglas.
2. Auth: src/lib/firebase.ts usa SDK JS, persistencia de navegador y popup/redirect web. No hay flujo de autenticación nativa probado.
3. App Check: hoy se configura reCAPTCHA v3 web si existe VITE_FIREBASE_APPCHECK_SITE_KEY. No se encontró Play Integrity/App Attest ni verificación App Check en Express.
4. Configuración Firebase nativa: no aparecen google-services.json ni GoogleService-Info.plist en el árbol examinado.
5. Artefactos: no aparece android/gradle/wrapper/gradle-wrapper.jar ni binarios de iconos iOS. La documentación actual indica generación local de algunos artefactos.
6. Permisos: Android solo declara INTERNET; iOS no declara textos de uso de cámara/fotos/notificaciones. Añadir solo permisos necesarios.
7. Android declara allowBackup=true: revisar exclusiones para credenciales, caché clínica y datos privados.
8. Deep links y botón atrás Android no están configurados/verificados.
9. Playwright móvil usa Chromium 390×844; no equivale a Android/iOS nativo. Xcode requiere macOS. No hay pruebas reales acreditadas.
10. Market: pedido simulado y pagos no listos para cobro real.

## 5. Plan de implementación

### Etapa A — seguridad y baseline
- Revisar el nuevo gate y todos los efectos que consultan clínicas, administración, vendedores y chats veterinarios.
- Inventariar endpoints propietarios y controles por UID/rol.
- Ejecutar npm ci, npm run lint, npm test, npm run build y npm run mobile:sync.
- Verificar regresión web y ausencia de cambios generados no deseados.
- Aceptación: solo owner accede; web de escritorio permanece igual.

### Etapa B — Firebase nativo y adaptadores
- Confirmar/registrar apps Android e iOS en Firebase solo cuando esté autorizado cambiar configuración del proyecto.
- Implementar Auth nativo compatible con la sesión consumida por la app.
- Implementar App Check Play Integrity/App Attest y verificación de tokens en Express.
- Resolver almacenamiento seguro de tokens; nunca localStorage, preferencias sin cifrar ni bundle.
- Aceptación: login/logout/expiración/revocación y App Check sin excepciones de seguridad.

### Etapa C — shell y plataforma
- Safe areas, teclado, botón atrás, deep links allowlist, enlaces externos, errores y reconexión.
- Permisos mínimos y manifiestos de privacidad.
- Aceptación: navegación consistente y enlaces no confiables rechazados.

### Etapa D — paridad por dominio
- Validar perfil/mascotas; pasaporte/QR; historial/vacunas/tratamientos; citas/chat; documentos; PetBot; Market comprador; emergencias; notificaciones.
- Reutilizar componentes/servicios; adaptar CSS/layout solo cuando el dispositivo lo exija.
- Aceptación: CRUD/lectura autorizada, estados de carga/vacío/error, sincronización web↔móvil y pruebas por dominio.

### Etapa E — offline, archivos y push
- Definir datos offline mínimos y política de caché clínica.
- Adaptar selector, cámara/QR, descargas y push solo con plugins justificados.
- Aceptación: permisos denegados manejados, archivos validados, sin push duplicado ni datos sensibles inseguros.

### Etapa F — release candidate
- Android emulador/dispositivo; iOS simulador/dispositivo cuando haya Mac y cuenta apropiada.
- Auditoría de dependencias, privacidad, accesibilidad, rendimiento y regresión web.
- Preparar materiales de tiendas. No comprar ni publicar sin autorización.

## 6. Dependencias y criterio

Ya presentes: @capacitor/core, @capacitor/android, @capacitor/ios, @capacitor/splash-screen, @capacitor/status-bar y @capacitor/cli.

Candidatas aún no instaladas:
- Firebase Authentication Capacitor 9: solo tras validar el flujo nativo y su integración con el SDK JS/Firestore.
- Firebase App Check Capacitor 9: Play Integrity/App Attest; requiere inicialización nativa temprana y verificación en backend.
- Firebase Messaging Capacitor 9: solo al implementar push y configurar APNs/FCM.
- Capacitor App: ciclo de vida, botón atrás y deep links si la solución actual no cubre esos eventos.
- Camera / Filesystem / File Picker: solo si las APIs WebView fallan en pruebas nativas.
- Almacenamiento seguro: seleccionar plugin mantenido compatible con Capacitor 9 e integrarlo con Auth; Preferences no es sustituto de almacenamiento seguro.

No instalar dependencias hasta revisar licencia, mantenimiento, compatibilidad, configuración nativa y efecto en package-lock.

## 7. Comandos de desarrollo

Requisitos: Node/npm compatibles; Android Studio, Android SDK y JDK compatibles con Gradle/AGP; macOS + Xcode para compilar iOS.

En la rama:
    git checkout feat/movil-propietarios-capacitor
    git pull --ff-only
    npm ci
    npm run lint
    npm test
    npm run build
    npm run mobile:sync

Android:
    npm run mobile:android
Luego, en Android Studio, sincronizar Gradle y ejecutar en emulador/dispositivo.

iOS en macOS:
    npm run mobile:ios
Luego, en Xcode, resolver paquetes Swift y ejecutar en simulador/dispositivo.

Build de prueba: Android Studio puede generar APK local sin publicar. iOS Simulator se construye desde Xcode; dispositivo físico requiere firma configurada. No usar EAS Submit ni publicar sin revisar costos y autorización.

## 8. Publicación bloqueada hasta autorización

- Google Play Console: el PR estima USD 25 de registro único; confirmar precio vigente antes de contratar.
- Apple Developer Program: el PR estima USD 99/año; confirmar precio vigente, moneda e impuestos.
- No comprar cuentas, certificados, suscripciones, servicios ni herramientas.
- No generar/enviar builds firmados a tiendas, enviar a revisión ni publicar.
- Preparar política de privacidad, fichas, capturas, clasificación por edades, declaraciones de datos, permisos, soporte y versionado cuando el producto esté validado.


---

## 9. Bloque 2 — aislamiento de listeners y seguridad de sesión (27-12-2026)

### Cambios implementados en la rama

- `src/lib/mobileOwnerShell.ts`
  - Añade `canInitializeOwnerData`: en nativo exige usuario autenticado, correo verificado, perfil y verificación de privilegio resueltos, ausencia de rol admin y `accountType === 'owner'`.
  - Añade `canInitializeNonOwnerData`: el shell nativo nunca habilita listeners no propietarios. La web conserva la política previa.
- `src/App.tsx`
  - Resuelve plataforma y política de acceso antes de crear los listeners de mascotas y demás datos del propietario.
  - En nativo omite la suscripción a `vetRegistrations`; utiliza únicamente el perfil del propio usuario y una consulta puntual a `admins/{uid}` para descartar privilegios administrativos cuando el perfil podría ser owner. Si falla la comprobación, deniega acceso.
  - Los listeners de mascotas, documentos, historial, pasaportes, citas, tratamientos, chat, archivos, colaboradores, mascotas extraviadas y datos propios solo arrancan tras autorización owner.
  - Omite membresías/invitaciones de clínicas, roster, clínica vinculada, registros veterinarios, servicios de vendedor, operaciones de clínica, citas/medicación/chat veterinarios y datos compartidos por grants. `hasVetAccessListeners` queda deshabilitado en nativo.
  - No consulta clínicas propias por `ownerId` desde el móvil; conserva únicamente el directorio público de clínicas/servicios requerido por el propietario para descubrir y reservar.
  - La compuerta precede a enlaces públicos de pasaporte, mascotas extraviadas y Market; la ruta de acción de cuenta se conserva antes de la compuerta para permitir verificación/recuperación.
  - No precarga el portal veterinario en móvil.
  - Evita hidratar datos de invitado/rol desde localStorage en el shell móvil.
  - Deshabilita temporalmente el outbox offline y la caché mixta del navegador en nativo hasta contar con almacenamiento seguro y una caché segregada por propietario.
- `src/lib/firebase.ts`
  - En Capacitor usa `inMemoryPersistence` para Firebase Auth y `memoryLocalCache()` para Firestore; no guarda credenciales ni datos clínicos en persistencia web no cifrada.
  - No inicializa reCAPTCHA web como sustituto de App Check nativo.
  - Si no puede inicializar Auth en memoria en nativo, falla de forma cerrada y no recurre a `getAuth()` con persistencia web.
- `src/lib/mobileOwnerShell.test.ts`
  - Añade pruebas de política por rol, ausencia de sesión, correo no verificado, perfil no resuelto, rol desconocido y preservación del comportamiento web.
  - Añade verificaciones estáticas de que el gate está cableado antes de listeners, que los listeners veterinarios están aislados, que los deep links no saltan el gate y que el almacenamiento nativo es en memoria.

### Lectura de los listeners y servicios

El único bootstrap previo a conocer el rol es la autenticación y la lectura del documento de perfil del propio UID. Para descartar un administrador que declare `accountType=owner`, se consulta puntualmente `admins/{uid}`; no se inicia un listener ni se cargan datos administrativos. El error de esa consulta bloquea el acceso.

El directorio público `clinics where isActive == true` y `clinicServices where isActive == true` permanece disponible después de validar al propietario, porque es información de descubrimiento necesaria para citas. No se inicializan clínicas propias, membresías, roster ni paneles clínicos.

### Auth nativo, persistencia y App Check — decisión documentada

No se instaló ningún plugin adicional en este bloque.

- **`@capacitor-firebase/authentication` 9.x**: la documentación declara soporte activo para Capacitor 9 y uso de Firebase nativo. El proyecto del plugin es Apache-2.0. El plugin es de terceros y advierte que SDK nativos asociados pueden inicializarse y recopilar datos. Su sesión nativa no debe asumirse como sesión automática del Firebase JS SDK que ya utiliza Zoovio. Para mantener la misma fuente de verdad se requiere un puente de identidad seguro (validación del ID token nativo y emisión controlada de custom token en backend, o una integración de datos nativa completa). No se instala hasta diseñar y probar ese puente.
- **`@capacitor-firebase/app-check` 9.x**: la documentación declara soporte activo para Capacitor 9; usa Play Integrity en Android y App Attest en iOS, y es Apache-2.0. Exige registrar las aplicaciones nativas Firebase, configurar App Attest/Swift Package Manager en iOS, inicializar App Check antes de otras llamadas Firebase y verificar tokens en backend. No se instala ni se activa enforcement sin la configuración nativa autorizada y pruebas aisladas.
- **Almacenamiento seguro**: `@aparajita/capacitor-secure-storage@9.0.0` declara compatibilidad con Capacitor 9+, iOS 16+ y Android API 26+, licencia MIT y cero dependencias directas. Sin embargo, su publicación es muy reciente (3 días al 28-12-2026) y todavía no tiene historial suficiente para adoptarlo sin pruebas. Además, ofrece key/value seguro pero no implementa por sí solo la interfaz de persistencia de Firebase JS Auth. No se instala todavía; se mantiene Auth en memoria. `Preferences`/localStorage no se consideran almacenamiento seguro.
- **Estado provisional seguro**: la sesión nativa es solo en memoria; al cerrar el proceso puede requerirse volver a iniciar sesión. Firestore usa caché en memoria. Offline persistente queda pendiente.
- **Bloqueo de release**: App Check nativo todavía no está inicializado y los flujos sociales nativos no están certificados. No publicar la app hasta resolver ambos y verificar el token de App Check también en Express. No se debilitó ninguna regla Firebase ni se activó/desactivó enforcement de producción.

Referencias técnicas:
- https://github.com/capawesome-team/capacitor-firebase
- https://github.com/capawesome-team/capacitor-firebase/tree/main/packages/authentication
- https://github.com/capawesome-team/capacitor-firebase/tree/main/packages/app-check
- https://github.com/aparajita/capacitor-secure-storage

### CI y lockfile

- Se modificó `.github/workflows/firebase-rules-ci.yml` para ejecutar también PR en borrador. El repositorio es público y utiliza únicamente runners estándar `ubuntu-latest`; no se habilitaron runners grandes, servicios externos ni publicación.
- La primera ejecución real `52191099071` llegó a instalación y falló antes de TypeScript: `bun install --frozen-lockfile` detectó que `package.json` ya incluía `@capacitor/cli`, pero `bun.lock` no estaba actualizado. Los demás pasos fueron omitidos por dependencia.
- Se dejó temporalmente `bun install` y un artefacto `zoovio-bun-lockfile` con retención de un día para regenerar y recuperar el lockfile exacto. Tras incorporarlo al PR se debe restaurar `bun install --frozen-lockfile` y exigir una ejecución completa exitosa.
- No se ha podido ejecutar un checkout local en este entorno. No se declaran ejecutados localmente lint, typecheck, tests, build, `cap sync`, Gradle ni Xcode.
- No se modificaron Firestore Rules, Storage Rules, datos reales, Firebase Console ni producción.

### Pendientes de aceptación del bloque

1. Recuperar y commitear el `bun.lock` regenerado; restaurar instalación frozen.
2. Repetir el workflow completo y corregir cualquier error real de TypeScript/tests/build.
3. Confirmar que los tests nuevos pasan en Node/Bun.
4. Verificar que los listeners de propietario funcionan en emuladores con datos sintéticos y que perfiles no propietarios no disparan consultas.
5. Implementar el puente Auth nativo y App Check nativo antes de release.
6. Probar Android Gradle y Xcode en entornos compatibles; no se han probado aquí.


---

## 10. Bloque 3 — regresión de roles, OAuth y verificación CI (28-12-2026)

### Auditoría adicional de inicialización

- El bootstrap previo a conocer el rol queda limitado a Firebase Auth, la lectura del documento `users/{uid}` del propio UID y la comprobación puntual `admins/{uid}` necesaria para descartar una cuenta administrativa que declare perfil owner. No se instala un listener administrativo ni se consultan colecciones administrativas.
- En móvil, los listeners de clínicas propias, membresías/invitaciones, registros veterinarios, roster, operaciones clínicas, servicios privados de clínicas, citas/planes/chats veterinarios y grants de acceso compartido permanecen detrás de `mobileNonOwnerDataAccessAllowed` o `hasVetAccessListeners`, que son falsos en el shell nativo.
- El propietario conserva solo las consultas de directorio público de clínicas y servicios activos para descubrir clínicas y solicitar citas; no se consulta `clinics where ownerId == uid` desde móvil.
- La ruta de OAuth redirect de navegador ahora se omite en el shell nativo. La pantalla móvil sigue limitando el acceso a correo/contraseña mientras los proveedores nativos no estén integrados.
- El flujo web de los demás roles no cambia: `canInitializeOwnerData` permite la ruta web y las condiciones de clínica/veterinario conservan su comportamiento de escritorio.

### Pruebas de regresión añadidas

- `tests/mobile-emulator/owner.spec.ts`: el viaje principal de propietario ahora entra mediante `?vista=movil`, por lo que prueba el gate y el shell de propietario en el viewport móvil; la sesión de clínica de la prueba continúa usando la versión web.
- `tests/mobile-emulator/owner-shell-role-isolation.spec.ts`: cuentas sintéticas en emuladores para administrador, clínica/veterinario, tienda, perfil desconocido y perfil ausente; verifica que se muestra el rechazo y que el tráfico Firestore no contiene colecciones de roles ajenos. Incluye usuario sin sesión.
- `src/lib/mobileOwnerShell.test.ts`: amplía las comprobaciones estáticas de listeners de membresías, invitaciones, clínicas propias, operaciones veterinarias, chats y OAuth.
- Estas pruebas no modifican ni consultan datos reales; usan el proyecto sintético `demo-zoovio-mobile` y emuladores locales de CI.

### Compatibilidad nativa y dependencias

- Capacitor 9 requiere Node.js 24+. El workflow de calidad se actualizó a Node 24 y añadió `npx cap sync` para sincronizar Android/iOS después del build. La ejecución CI actual debe completar antes de certificar este paso.
- `@capacitor-firebase/authentication@9.0.0`: Apache-2.0 y soporte Capacitor >=9. Es un plugin no oficial de Firebase/Google y sus docs advierten que los SDK de terceros asociados pueden inicializarse y recopilar datos. Su opción `skipNativeAuth` no admite correo/contraseña; por tanto no resuelve el requisito de compartir automáticamente una misma sesión con el Firebase JS SDK que usa Firestore. No se instala hasta diseñar un puente de identidad con tokens verificables o migrar de forma integral los accesos Firebase.
- `@capacitor-firebase/app-check@9.0.0`: Apache-2.0, soporte activo Capacitor 9, Play Integrity/App Attest y `getToken()` para backend. Requiere apps Android/iOS registradas en Firebase, configuración nativa y App Attest/SPM, inicialización antes de Firebase y verificación del token en Express. No se instala ni activa enforcement porque faltan los archivos/configuración nativa y la validación server-side.
- `@aparajita/capacitor-secure-storage@9.0.0`: MIT, Capacitor 9+, cero dependencias directas; publicado 3 días antes de esta evaluación. No se adopta aún por su novedad y porque hace falta un adaptador seguro y probado para Firebase JS Auth.
- No se contrataron cuentas, servicios, SDK de pago ni suscripciones. No se modificó Firebase Console.

### Coste y despliegues de prueba

- La conexión de Vercel consultada devuelve el equipo `jerlinmurillomoreno-7594` en plan **Hobby** y el proyecto `zooviopetcolombia` vinculado al repositorio.
- Hobby cuesta USD 0 e incluye Git previews; si se agotan sus límites, Vercel pausa/bloquea la función hasta que se restablezca el uso, en vez de facturar consumo on-demand en ese plan. Se mantiene la restricción de no habilitar Pro, add-ons, máquinas de build de pago ni recursos extra.
- La documentación de Vercel también indica que Hobby es para uso personal/no comercial. Mientras Zoovio siga en desarrollo y piloto sin explotación comercial, los previews se mantienen dentro del plan actual; antes de uso comercial habrá que revisar elegibilidad y no cambiar a un plan pago sin autorización.
- Se desactivó el auto-build de Cloudflare exclusivamente para la rama móvil; no se tocó el Worker ni el entorno de producción.
- Vercel Preview es únicamente validación visual/técnica. El build marca `VERCEL_ENV=preview`, cambia Firebase al proyecto sintético `demo-zoovio-mobile` y apunta Auth/Firestore/Storage a emuladores locales; las rutas `/api` no se reescriben a Render ni a producción. Sin emuladores locales disponibles, las funciones que requieren backend no operan. No cambia dominios de producción ni ejecuta migraciones.
- Si Vercel muestra una cuota agotada, un recurso de pago, una solicitud de upgrade o un cargo potencial, se detienen los commits/previews y se informa antes de continuar.

### Verificaciones y límites

- En la ejecución CI anterior, TypeScript, lint de reglas, unitarias/RBAC/ABAC, build web y Auth/Firestore/Storage Emulator suite completaron correctamente; el E2E general se omitió intencionalmente en PR draft y el test específico de propietario seguía ejecutándose al momento de la revisión.
- La siguiente ejecución CI usa Node 24, ejecuta `npx cap sync` y los tests específicos de shell móvil. Sus resultados deben leerse desde el run asociado al último commit; no se declaran aquí como exitosos antes de que termine.
- La compilación Android usa Gradle 9.8.2 instalado directamente en el runner; el wrapper JAR no es necesario en CI aunque siga ausente del repositorio. Xcode/iOS no puede compilarse en el runner Linux. No se han probado dispositivos físicos.
- El workflow evita E2E legacy que puede llamar servicios externos en pushes de esta rama; ejecuta el flujo móvil aislado contra emuladores. No se habilitaron runners de pago ni se fusionó el PR.
- PR #39 sigue abierto y en borrador. No merge a main, producción, cambios de datos reales ni publicación en tiendas.

## Login y admisión móvil del propietario

- Se conserva Firebase JS Auth como única autenticación. Correo/contraseña, verificación, recuperación y cierre de sesión reutilizan los flujos existentes.
- En móvil, el registro y la admisión de invitación fuerzan el rol `owner`; no se muestran selectores de clínica/tienda ni el flujo institucional de clínica. Google/Microsoft siguen deshabilitados solo en el shell móvil hasta una integración nativa validada.
- Una identidad verificada sin perfil solo puede llegar al paso de admisión de invitación propietario después de resolver el perfil y comprobar que no tiene grant administrativo. El perfil se crea con el batch atómico existente solo tras validar invitación; no hay workspace antes.
- El bootstrap móvil solo escribe `users/{uid}/private/info` y llama a `/api/sql/sync-user` después de consultar el perfil propio desde servidor, confirmar `accountType === owner` y descartar `admins/{uid}`. Los demás roles y perfiles ausentes/desconocidos no realizan esas escrituras ni sincronización. El bootstrap web mantiene su comportamiento previo.
- Suite separada `npm run test:mobile-owner`: login correcto/incorrecto, recuperación, logout, revocación de refresh token, registro y admisión owner, perfil ausente y suite de aislamiento de listeners. Todas las pruebas usan Auth/Firestore/Storage Emulator con proyecto sintético; no acceden a Firebase de producción.
- La suite responsive general se mantiene separada; sus pruebas de clínica/veterinario en viewport móvil verifican el portal web y no se contabilizan como paridad de la app nativa.
- Persistencia nativa: Firebase JS Auth permanece en `inMemoryPersistence`. El login funciona durante la ejecución de la app, pero la sesión no sobrevive al cierre/reinicio. No se copia refresh token a Preferences/localStorage. Se documenta como pendiente bloqueante hasta una solución Keychain/Android Keystore con integración soportada y pruebas nativas.
- App Check nativo requiere registrar las apps Android/iOS y configurar Play Integrity/App Attest en Firebase Console y verificar el token en backend. No hay configuración nativa ni enforcement configurado; no se activa a medias ni se relajan reglas.
- CI usa Node 24, sincroniza Capacitor y compila APK debug en runner Ubuntu estándar gratuito del repositorio público. El setup-android instala solo command-line tools (sin el paquete obsoleto tools) y los paquetes API/build-tools explícitos. iOS se sincroniza desde Linux; la compilación requiere macOS/Xcode. No se publica ni se envía a revisión.


### Resultado de la primera compilación Android

- La primera ejecución superó TypeScript, lint, unitarias, build aislado y `npx cap sync`.
- La instalación Android falló antes de Gradle: `android-actions/setup-android@v3` invocó el paquete obsoleto `sdkmanager tools`, que ya no existe en el SDK preinstalado del runner. No llegó a compilar APK.
- Se reemplazó esa acción por el `sdkmanager` ya instalado en el runner y canal estable (`--channel=0`), instalando únicamente `platforms;android-36` y `build-tools;36.0.0`. Si esos paquetes no están disponibles en canal estable, la compilación se detendrá sin aceptar paquetes preview.
- El build CI ahora establece `VERCEL_ENV=preview`: el bundle sincronizado a Android usa `demo-zoovio-mobile` y endpoints de emulador local, nunca el Firebase productivo. La compilación APK, si llega a completarse, será una compilación técnica aislada y no una APK de distribución.


## Navegación atrás del propietario

- El shell móvil registra el destino actual en el historial del WebView. Al cambiar entre Inicio, Mascotas, Citas, Market y PetBot, cada destino se conserva como entrada de navegación.
- El evento `popstate` restaura la pestaña anterior. En Android, el botón físico Atrás usa el historial del WebView cuando existe; en iOS, el gesto de navegación atrás utiliza la misma pila. Al regresar a la entrada inicial se vuelve a Inicio sin añadir otra entrada, dejando que el siguiente Atrás cierre/minimice la app según el sistema.
- El comportamiento solo está activo en Capacitor o en la vista previa explícita `?vista=movil`; la navegación web de escritorio no se modifica.
- La suite `owner-auth.spec.ts` comprueba la secuencia Mascotas → Citas → Atrás → Mascotas → Atrás → Inicio en el shell móvil. La prueba de hardware físico sigue pendiente hasta disponer de dispositivos/emuladores Android e iOS reales.


### Ajuste a SDK Android estable

- La instalación del canal estable confirmó que `platforms;android-37` no está disponible. No se acepta la licencia preview ni se instala un SDK de pre-lanzamiento.
- Se fija `compileSdkVersion=37` porque `androidx.core:core-ktx:1.19.1` exige compilar con API 37 o superior; `targetSdkVersion` permanece en 36 para cumplir la política estable de Google Play sin declarar compatibilidad con Android 17 preview. El runner instala plataforma/build-tools 37 desde el canal preview solo para compilar el APK Debug. Esto no es certificación de release ni se publica o distribuye. Fuente oficial: Google Play Console, requisitos de nivel de API objetivo.
- El build Android Debug continúa siendo solo una comprobación técnica aislada; no se firma, publica ni distribuye.


### Ajuste de compatibilidad AndroidX para API 36

- La primera compilación con API 36 llegó a Gradle, pero falló en `checkDebugAarMetadata`: `androidx.core:core-ktx:1.19.1` y `androidx.core:core:1.19.1` exigen `compileSdk 37`.
- No se acepta SDK Preview ni se eleva el compileSdk a 37. Se fija `androidxCoreVersion=1.18.0`, que requiere API 36, manteniendo `targetSdk=36` y el requisito de Google Play. El cambio se limita a la versión de AndroidX Core; el resto de dependencias queda igual.
- La siguiente compilación verificará esta combinación con AGP 9.4.1 / Gradle 9.8.2 y SDK estable 36. Si otra dependencia exige API 37, se detiene y se documenta, sin aceptar licencias preview.


### Reconciliación final del toolchain Android

- Se revierte el intento intermedio de compilar con `platforms;android-37` del canal preview. No se acepta ni se usa SDK preview.
- Configuración de compilación fijada a `minSdkVersion=24`, `compileSdkVersion=36`, `targetSdkVersion=36`, AndroidX Core `1.18.0`, SDK Platform `android-36` y Build Tools `36.0.0`, todos del canal estable.
- La versión `androidx.core:1.19.1` fue la dependencia que exigió API 37 en el primer intento; se reemplazó por `1.18.0` para mantener compatibilidad con API 36 y conservar soporte para dispositivos desde API 24.
- El workflow usa explícitamente `sdkmanager --channel=0`; si el SDK estable no resuelve otra dependencia, se documentará y se detendrá, sin instalar previews.


### Corrección de recursos de splash Android

- La primera compilación con SDK estable 36 y Gradle 9.8.2 llegó a `processDebugResources`, pero falló porque el tema de lanzamiento referenciaba `@drawable/splash`, recurso ausente.
- Se añade `drawable/splash.xml` como layer-list y `drawable-nodpi/zoovio_splash_logo.png`, reutilizando el icono existente `public/icon-512.png` (marca de huella Zoovio) centrado sobre fondo blanco. No se rediseña ni sustituye el logotipo.
- La siguiente ejecución vuelve a compilar el APK debug; aún no se declara compilación Android exitosa.


### Android splash, icono y copia de datos

- Se reutiliza el isotipo existente `public/assets/zoovio-isotipo-transparent.png` como recurso nativo de splash; no se redibuja el logo.
- Los iconos adaptativos Android deben apuntar al recurso existente `@drawable/zoovio_splash_logo`, no al recurso genérico `@mipmap/ic_launcher_foreground` que no existe en el proyecto.
- Se desactiva `android:allowBackup` para evitar respaldar datos de la app mientras la persistencia clínica móvil no está certificada.


## 10. Bloque 3 — auditoría del CI actual y decisión de Auth/App Check (27-12-2026)

### Estado actual de rama y CI
- SHA revisado: a9f93b1a8bb6a220129caf88229a89378a57d575.
- PR #39: abierto, borrador, 82 commits y 73 archivos cambiados en la consulta.
- Workflow: `.github/workflows/firebase-rules-ci.yml`; ahora escucha `push` en `feat/movil-propietarios-capacitor` y ejecuta suites de calidad aunque el PR sea borrador. El E2E legado completo se difiere en pushes, pero la suite focalizada owner mobile sí se ejecuta.
- Ejecución observada: GitHub Actions run 52200568138, job 161421268267.
- Éxitos comprobados: bun install/lockfile, auditoría de dependencias high/critical, TypeScript, lint Firestore, pruebas unitarias/RBAC/negativas, build web, cap sync Android/iOS, instalación SDK Android API 36, compilación Android debug APK y suite de Auth/Firestore/Storage Emulator.
- E2E legado completo: omitido por condición explícita para push/PR draft.
- Suite focalizada Playwright owner mobile: FALLÓ. El log registra 6 pruebas fallidas y 3 aprobadas. Las fallidas esperan la navegación móvil del propietario después de login, la pantalla de admisión después de verificar correo, o el estado de sesión; no se debe presentar la autenticación móvil como validada. Las pruebas de aislamiento de roles están incluidas en el mismo comando, pero se requiere revisar el reporte individual para atribuir los 3 éxitos; no se afirma aquí que toda la suite de roles pasó.
- No se ejecutó Xcode/iOS. Android debug APK sí se compiló en el runner Linux.

### Hallazgo que bloquea cerrar Auth
El flujo móvil actualmente usa Firebase JS Auth con `inMemoryPersistence` en el runtime Capacitor y Firestore `memoryLocalCache()`. Esto evita persistir tokens/datos clínicos en el almacenamiento web, pero la sesión no sobrevive al cierre completo de la app. Es una decisión segura temporal, no una implementación final de persistencia segura nativa.
El test CI confirma que la ruta de login/registro móvil no está pasando de forma consistente a workspace/admisión. No se cambiará el gate de seguridad para hacer pasar las pruebas; primero debe corregirse el fixture/flujo y determinarse por qué las pruebas esperan navegación pero no la encuentran.

### Revisión de plugins candidatos
- `@capacitor-firebase/app-check` 9.0.0: licencia Apache-2.0, compatibilidad declarada con Capacitor >=9 y soporte activo según su README/npm. Usa Play Integrity en Android y App Attest en iOS; requiere configuración Firebase por plataforma, capability/entitlement App Attest en iOS y un debug token registrado para pruebas en emuladores. Es tercero/no oficial; no se instala en este bloque porque la configuración de proyecto y la validación de cuotas/proveedores deben completarse primero.
- `@capacitor-firebase/authentication`: plugin tercero/no oficial con SDK nativos de proveedores; su documentación advierte que el login nativo ocurre primero en la capa nativa y requiere pasos adicionales para propagar/compartir la sesión con Firebase JS SDK/Firestore. No se instala sin diseñar y probar esa sincronización; evitar dos sesiones de identidad divergentes.
- Alternativa inmediata: mantener Firebase JS Auth con memoria en runtime y sin persistencia local en Capacitor. Es segura contra persistencia web accidental, pero exige reautenticación tras reinicio y no cumple aún el requisito de sesión persistente.
- Almacenamiento seguro nativo: no instalar un plugin sin revisión adicional de repositorio, mantenimiento, licencia, Capacitor 9, iOS Keychain/Android Keystore, cifrado/backup y tratamiento de refresh tokens. No usar Preferences/localStorage como sustituto.
- App Check oficial: Firebase documenta Play Integrity (Android) y App Attest/DeviceCheck (Apple), así como verificación de tokens para backends propios. La cuota estándar documentada de Play Integrity es 10.000 llamadas/día; hay que comprobar consumo y límites del proyecto antes de activar. No se activó enforcement ni se cambió configuración de producción.
- No se modificó Firebase Console, App Check enforcement, reglas ni datos reales.

### Decisión
No instalar plugins de Auth/App Check/secure storage en forma especulativa. No activar enforcement, no introducir persistencia local en webview y no degradar controles. Mantener bloqueada la persistencia nativa hasta terminar revisión del plugin seguro y aprobar la configuración Firebase por plataforma. Continuar mientras tanto con correcciones de flujo y pruebas aisladas sin afectar producción.

### Referencias técnicas
- Firebase App Check: https://firebase.google.com/docs/app-check
- Capawesome App Check plugin y compatibilidad Capacitor 9: https://github.com/capawesome-team/capacitor-firebase/tree/main/packages/app-check
- Capawesome Authentication plugin y sincronización de sesión nativa/web: https://github.com/capawesome-team/capacitor-firebase/tree/main/packages/authentication


### 11. Control temporal de cuota de previews Vercel

- Consulta real del proyecto Hobby `zooviopetcolombia` en la ventana móvil de 24 horas: **100 deployments creados de 100 permitidos**. Distribución: `feat/movil-propietarios-capacitor` 82, `main` 7 y `fix/integracion-ventana-ci` 11. La consulta fue a nivel del proyecto, no solo de la rama.
- No se cambia a Pro, no se compra cuota, no se ejecuta deployment manual y no se toca producción.
- Se desactiva únicamente el deployment Git automático de `feat/movil-propietarios-capacitor` mediante `git.deploymentEnabled` en `vercel.json`. Las ramas no especificadas mantienen el valor predeterminado `true`; `main` y las demás ramas conservan su comportamiento.
- No se usa `ignoreCommand`: Vercel documenta que los builds cancelados por ese mecanismo siguen contando para las cuotas. `git.deploymentEnabled` impide crear el deployment de la rama y es la alternativa adecuada para esta pausa.
- GitHub Actions, las pruebas unitarias, la compilación Android y los emuladores Firebase siguen funcionando. La rama se prueba mediante CI, nunca contra producción.
- Reversión: cambiar `git.deploymentEnabled["feat/movil-propietarios-capacitor"]` a `true` o retirar solo esa entrada del objeto. Hacerlo cuando la ventana de 24 horas vuelva a tener margen; el siguiente push retomará los previews de esta rama.
- Documentación oficial: `https://vercel.com/docs/project-configuration/git-configuration` y `https://vercel.com/docs/builds/managing-builds`.



## 12. Diagnóstico de demora en CI móvil y ajuste del harness (28-12-2026)

- Workflow observado: [52203054920](https://github.com/JerlinMusic/Zoovio-Pet/actions/runs/52203054920), commit `fa06e90ae925a62862f9de246ef498cc4cb583e6`, PR #39. A las 01:50:57 UTC, el job `security-and-quality` seguía activo y el paso 22 llevaba 13 min 04 s sin transición; el mismo paso en la ejecución anterior 52200568138 terminó en 4 min 48 s.
- Todos los pasos previos del run 52203054920 terminaron: TypeScript, reglas Firestore, unitarias/RBAC, build web aislado, Capacitor sync, APK Android Debug, suite Auth/Firestore/Storage y Chromium. El E2E legado se omitió por condición del PR draft.
- El endpoint de logs del job devolvió `BlobNotFound` mientras el job seguía activo. No hay evidencia suficiente para atribuir la demora a Playwright, Firebase Auth/Firestore Emulator o al APK; tampoco se puede afirmar una causa raíz del fallo funcional de admisión.
- Se identificó una ineficiencia demostrable en `tests/global-warmup.ts`: recorría 406 archivos TS/TSX/CSS y los solicitaba a Vite en lotes de 8, con hasta 120 s por solicitud. El calentamiento completo podía consumir muchos minutos antes de finalizar los tests.
- Decisión segura y gratuita: reducir el warmup a `src/main.tsx`, dejando que Vite y el navegador resuelvan imports estáticos y módulos diferidos según las rutas realmente probadas; limitar la solicitud inicial a 60 s. Se agrega un timeout explícito de 20 min al paso focalizado para que una futura ejecución no quede consumiendo el runner hasta el límite global de 45 min.
- El siguiente push en esta misma rama activa la política de concurrencia existente (`cancel-in-progress: true`) y reemplaza la ejecución antigua por una nueva. No se crea otra rama/PR, no se usa Vercel, no se accede a producción ni a datos reales.
- Estado funcional: autenticación/admisión de propietario sigue **sin certificar** hasta que los diagnósticos de la nueva ejecución identifiquen por qué no aparece el workspace. Las pruebas de CRUD de mascotas y aislamiento siguen pendientes de resultado final.


## 13. Corrección de carrera Auth → perfil → admisión (28-12-2026)

- Workflow 52205239280 terminó en `failure` porque el paso 22 alcanzó el timeout explícito de 20 min. El log confirma que Firebase Emulator inició correctamente y Playwright lanzó `Running 9 tests using 1 worker`; no se imprimió el resultado de ningún test. En la limpieza quedaron procesos de Playwright, Chromium, Vite y Java (emuladores). El APK Debug ya había compilado antes del paso 22. Por tanto, la demora está dentro de la ejecución de Playwright/flujo de navegador, no en Gradle ni en el arranque inicial de Firebase Emulator. No se obtuvo una traza por test de esa ejecución.
- Causa funcional identificada en el código: el callback `onAuthStateChanged` actualiza sincrónicamente `lastAuthUidRef.current` con el UID del evento, pero los callbacks de `onSnapshot(users/{uid})` y la verificación móvil de `admins/{uid}` usaban `isCurrentAccount(uid, auth.currentUser?.uid)`. Esa función rechaza `currentUid=null`; durante la transición de Auth, el primer snapshot del perfil podía descartarse aunque el evento de Auth ya hubiera autenticado esa cuenta. Al descartarlo no se establece `userDocLoaded`, la comprobación de rol no progresa y el shell permanece en carga/perfil, impidiendo tanto el workspace como la admisión tras verificar correo.
- Corrección implementada: nuevo helper `isCurrentAuthEventAccount`. Solo acepta `currentUser=null` si el último evento de Auth conserva exactamente el UID esperado; rechaza siempre UID de evento nulo (logout), evento de otra cuenta y UID actual distinto. Se usa en las comprobaciones asíncronas de App para la shell móvil; la web conserva la validación estricta previa.
- Regresión unitaria añadida para UID coincidente, `currentUser` transitoriamente nulo, logout, evento obsoleto y cambio de cuenta. No se relajan reglas Firestore ni el gate de propietario.
- Diagnóstico CI mejorado: reporter `line`, sin retries automáticos durante esta fase, 60 s por test y 15 min de límite global de Playwright, además del límite de 20 min del paso GitHub Actions. Esto debe mostrar el test activo y fallar con evidencia acotada en lugar de dejar el runner silencioso.
- Estado: corrección de código y pruebas unitarias añadidas; pendiente de confirmar en la siguiente ejecución de emuladores. CRUD mascotas, navegación y roles no se declaran certificados hasta tener ese resultado.


## 14. Evidencia de ejecución y corrección de falsos negativos de pruebas móviles (28-12-2026)

- La ejecución posterior al ajuste del harness es [workflow 52226291060](https://github.com/JerlinMusic/Zoovio-Pet/actions/runs/52226291060), sobre commit `1f455883b7f2797e9953b5032e3e08dd041f844b`. Terminó en 1 min 25 s para la suite móvil: **10 pruebas pasaron y 2 fallaron**. Los pasos previos también pasaron: typecheck, lint Firestore, unitarias/RBAC, build web aislado, sync Capacitor, APK Android Debug y Auth/Firestore/Storage Emulator.
- Quedaron verificadas por emulador: navegación inicial del propietario, creación de mascota, actualización del nombre/perfil del propietario con sincronización Auth/Firestore, login, recuperación de contraseña, cierre de sesión, deshabilitación/revocación de cuenta, registro exclusivo de propietario, aislamiento de admin/clínica/tienda/perfil desconocido y acceso sin sesión. La creación de mascota validó que el peso clínico no se habilita al propietario.
- Las dos fallas restantes son falsos negativos de selectores del test, no evidencia de un defecto de persistencia:
  - Historial clínico: el test buscaba el mensaje de solo lectura dentro de `#expedientePanelTimeline`, un panel legado distinto. La cronología realmente probada está embebida en Zoovio Health (`.timeline-embedded`). Se cambia la aserción a la etiqueta visible de solo lectura y se conserva la verificación de que el propietario no tiene el botón de registrar evento clínico.
  - Pasaporte QR: `page.locator('.quick-summary-status')` seleccionaba el primer párrafo homónimo de un diálogo de resumen oculto, cuyo texto está vacío. Se limita el selector al estado dentro de `.passport-section` y se espera el mensaje asíncrono del generador. El resultado de la escritura QR debe confirmarse en la siguiente ejecución; no se declara todavía certificado.
- El atasco anterior del harness quedó explicado por la superposición del panel diagnóstico de acceso, cuyos descendientes interceptaban clics de Playwright. La traza del primer run registró expresamente que `aside[aria-label="Diagnóstico temporal de acceso"]` interceptaba el puntero en el envío de recuperación; el test agotó 120 s. La rama actual ya ejecuta login/registro/recuperación/logout y aislamiento sin ese bloqueo. El warmup reducido también evita calentar cientos de módulos no necesarios.
- Corrección de pruebas enviada en commit `c5b4ce32ff384a38996fef2fc2246a6414db13d1`: selector de solo lectura corregido, estado QR limitado al pasaporte y nueva regresión de actualización de ficha de mascota que verifica que el propietario no modifica el peso y que el registro clínico existente permanece intacto.
- Alcance de gestión de mascotas: el propietario puede registrar, consultar, editar la ficha base y actualizar estado/completitud. No se incorpora borrado físico de mascotas en este bloque: los expedientes clínicos y auditorías deben conservar continuidad; cualquier retiro debe usar el estado de perfil previsto, no eliminar el documento padre.
- Siguiente validación: workflow de la cabeza posterior al commit anterior. Se exige resultado verde de la suite completa (incluyendo QR y actualización de mascota) antes de declarar certificados pasaporte/historial. No producción, no datos reales, no merge, no publicación ni preview Vercel.


## 15. Corrección del presupuesto de expresiones de reglas QR y verificación CRUD (28-12-2026)

- Workflow [52232349802](https://github.com/JerlinMusic/Zoovio-Pet/actions/runs/52232349802) ejecutó 13 pruebas: **11 pasaron y 2 fallaron**. La actualización de mascota sí persistió; el test falló por usar `getByText(... exact: true)` cuando el mismo nombre aparece legítimamente en seis nodos de la interfaz. Se cambia a localizar el encabezado único del perfil activo.
- La falla QR sí era de producto/seguridad: Firestore devolvió `PERMISSION_DENIED` y el detalle fue `Unable to evaluate the expression as the maximum of 1000 expressions to evaluate has been reached`, en las dos reglas `allow create` de `qrAccessTokens`.
- Causa raíz: la validación de QR público usaba `data.keys().hasOnly([...])` con 31 nombres de campo, además de ejecutar un segundo validador completo de tokens. El motor agotaba el presupuesto de evaluación antes de autorizar la escritura, aunque el usuario, mascota y payload eran válidos.
- Corrección aplicada en `firestore.rules` (commit `770af1a`): para el payload de emergencia público se exige cardinalidad exacta de 29 claves; las 29 claves obligatorias se acceden y validan en `qrIsMinimumEmergency`, `qrIsValidNewEmergency` y `qrCanCreateEmergency`, por lo que un campo ausente falla al evaluarse y una clave adicional rompe la cardinalidad. `scanCount` y `lastScannedAtIso` quedan excluidos en nuevos tokens. La validación completa para QR clínico queda separada y limitada a niveles `cuidador` y `veterinario`; no se relaja verificación de correo, propiedad de la mascota, expiración, revocación ni minimización de datos públicos.
- Commit `4d6fb4a` corrige el selector único del test de actualización. La ejecución siguiente debe demostrar: actualización de mascota, peso intacto, subregistro clínico intacto, creación y revocación de QR, privacidad del payload público y todas las pruebas de Auth/roles.
- Estado actual: no se declara QR certificado hasta que la siguiente suite de emuladores pase. Los cambios se mantienen en PR #39 y usan solo emuladores y cuentas sintéticas.


## 16. Cierre de bloque: paridad del propietario, QR privado y emuladores (28-12-2026)

**Ejecución de referencia:** [workflow 52238203020](https://github.com/JerlinMusic/Zoovio-Pet/actions/runs/52238203020), commit `ab1410b5c462315ef1185edab7e961a7a6428732`, rama `feat/movil-propietarios-capacitor`, PR #39.

Resultados verificados:
- TypeScript, auditoría de dependencias, lint de reglas Firestore y suite unitaria/RBAC: aprobados; **494/494** pruebas.
- Build web aislado, sincronización Capacitor Android/iOS y APK Android Debug: aprobados.
- Auth + Firestore + Storage Emulator: **36/36** pruebas aprobadas.
- Suite móvil Playwright con Firebase Emulators: **13/13** pruebas aprobadas en 45.5 s; incluye login, registro de propietario, recuperación, logout, cuenta deshabilitada, roles ajenos, ausencia de sesión, panel, perfil, alta/edición de mascotas, historial de solo lectura, QR y revocación.

### Decisión de seguridad QR

La validación inicial del QR excedía el límite de 1.000 expresiones de Firestore. Se redujo el documento persistido de un token público de 29 a **20 campos**: no se guardan siquiera como cadenas vacías microchip, peso, raza, sexo, fecha de nacimiento, medicamentos, vacunas ni resúmenes clínicos. El adaptador de lectura completa los valores vacíos que necesita la UI; el nivel cuidador/veterinario conserva su esquema clínico separado. La creación pública utiliza una validación acotada y la revocación solo modifica `revoked` y `updatedAt`.

Se encontró además un riesgo distinto: Firestore no puede ocultar campos de un documento en una lectura directa. Permitir `get` anónimo sobre `qrAccessTokens` habría expuesto también `ownerId` y `petId`, aunque la vista React los ocultara. Por eso la lectura directa quedó restringida al propietario. Las vistas públicas y las de destinatarios autenticados usan `/api/pet/qr-passport/:tokenId`, que aplica `toPublicLimitedQrPassport` o `toAuthorizedQrPassport` y omite identificadores internos. Las pruebas Firestore ahora niegan lecturas directas a anónimos y a otros usuarios verificados, y niegan insertar campos clínicos adicionales en un token público.

### Estado de paridad del propietario

- **Mascotas:** alta, consulta y edición de ficha base verificadas. La edición conserva peso y subregistro clínico; el peso permanece reservado a la clínica. No hay borrado físico de mascotas en este bloque para proteger la continuidad clínica; el retiro debe usar estado/archivo.
- **Perfil y panel:** navegación del propietario, accesos rápidos, indicadores y actualización de nombre sincronizada entre Firebase Auth y Firestore verificados. Sigue pendiente ampliar pruebas de todos los campos editables del perfil y estados de completitud.
- **Pasaporte QR:** emisión, esquema mínimo, visibilidad pública, revocación y lectura mediante endpoint seguro verificadas.
- **Historial clínico:** registros visibles y controles de edición clínica bloqueados para propietario verificados.

La suite E2E general heredada continúa omitida por configuración durante iteración de esta rama; no se confunde con la suite móvil específica que sí pasó. No se ejecutó preview Vercel, no se tocó producción ni `main`, no hubo merge, datos reales ni publicación. El piloto sigue en draft.

**Siguiente bloque:** completar perfil del propietario (contacto, datos de emergencia y completitud), revisar paridad del panel y luego ampliar historial clínico/pasaporte con permisos de destinatarios y pruebas del endpoint público. Mantener la misma rama y PR #39.


## 17. Perfil del propietario: campos de identidad protegidos (28-12-2026)

- La prueba de perfil ahora verifica explícitamente que el correo de acceso y el teléfono asociado se muestran como solo lectura, y que el propietario solo puede editar el nombre visible desde este formulario. El teléfono requiere el flujo de verificación de identidad; no se habilitó una edición insegura sin OTP.
- Validación posterior: [workflow 52239017309](https://github.com/JerlinMusic/Zoovio-Pet/actions/runs/52239017309), commit `18a4d01d0b6bb901a40afb9379ede90b724dccb7`: TypeScript, reglas, 494 unitarias/RBAC, build, sync Capacitor, APK, 36/36 emuladores y **13/13** pruebas móviles aprobadas.
- El panel del propietario mantiene navegación móvil, accesos rápidos e indicadores; el test de perfil confirma que el nombre visible se sincroniza con Firebase Auth y Firestore. No se habilita cambio de correo/teléfono desde el formulario: el cambio de teléfono requiere un flujo de reautenticación/OTP que se desarrollará por separado.


## 15. Paridad perfil y panel del propietario (28-12-2026)

- Se mantiene el componente único `OwnerProfileModal` y la fuente de verdad Firebase Auth + `users/{uid}`; no se crea perfil paralelo ni colección nueva.
- El resumen de cuenta muestra nombre visible, avatar disponible, tipo de cuenta, estado de verificación del correo y fecha de creación cuando está disponible. Correo y teléfono siguen siendo de solo lectura: sus cambios requieren el flujo de verificación de identidad existente.
- Se ajusta el modal para pantallas móviles estrechas, áreas seguras y acciones táctiles accesibles.
- El guardado valida sesión y `accountType === 'owner'`, actualiza Auth y Firestore y revierte el nombre de Auth si Firestore rechaza la escritura. Se corrigió además la normalización de espacios repetidos: el patrón anterior estaba doblemente escapado y conservaba espacios interiores múltiples.
- Prueba ampliada: resumen de cuenta visible, correo/teléfono de solo lectura y normalización de nombre con espacios múltiples. La primera ejecución sobre `66488737fa30256e6bf15f4005198ab43a02ea6e` pasó 12 de 13 pruebas; el fallo fue precisamente la normalización defectuosa. La corrección está en commits `2631e2930ab4d8513b18c84abc143539a5378cdf` y `7c81cec60f1769ea1dfbf108e3ee6a1fe00c8f79`; la nueva ejecución debe certificarla.
- En la misma ejecución fallida pasaron creación y edición de mascotas, historial clínico de solo lectura, QR limitado y revocación, login, recuperación, logout, registro de propietario y aislamiento de roles. No se certifica aún el bloque completo hasta repetir el test del perfil en la cabeza actual.
- El panel principal continúa usando la navegación y resumen existentes (inicio, mascotas, citas, Market y PetBot); no se introduce un dashboard duplicado. Siguiente dominio clínico: pasaporte QR, historial, vacunas y documentos, manteniendo permisos de lectura para propietarios y escritura clínica bajo profesionales autorizados.
- Sin producción, datos reales, previews de Vercel, costos, merge ni publicación.


## 18. Integración de autenticación social nativa y paridad clínica documental (28-12-2026)

- Se incorpora `@capacitor-firebase/authentication` 9.x, compatible con Capacitor 9, con proveedores nativos Google, Microsoft y Facebook configurados en `capacitor.config.ts`.
- Google y Facebook usan `skipNativeAuth` y sus tokens nativos se intercambian por credenciales del Firebase JavaScript SDK mediante `signInWithCredential`. Microsoft usa el flujo nativo Firebase; se extraen los tokens OAuth, se cierra la sesión nativa temporal y se crea la sesión de aplicación en Firebase JS Auth. Firestore y Storage siguen usando la única sesión web de la aplicación.
- El cierre de sesión limpia la sesión JS y el estado nativo. La app iOS configura Firebase solo si está instalado el archivo nativo correspondiente. Los package traits de iOS incluyen los SDK opcionales Google y Facebook.
- La pantalla móvil del propietario ya muestra Google, Microsoft y Facebook; Facebook deja de estar deshabilitado. La suite E2E exige que los tres botones sean visibles. Se mantiene la admisión owner-only, verificación de correo y RBAC existentes.
- Se amplía la prueba de historial con una vacuna clínica y un documento PDF sintético. El propietario debe poder verlos, abrir/descargar el adjunto y no debe poder editar el expediente ni registrar eventos clínicos.
- Bloqueo externo aún necesario para probar proveedores reales: registrar/descargar `google-services.json` y `GoogleService-Info.plist` desde el proyecto `quantum-house-43rp2`, habilitar Google/Microsoft/Facebook en Firebase Authentication y completar clientes/credenciales de Google, Microsoft Entra ID y Meta. No se crean archivos nativos ficticios ni se publican secretos.
- Documento operativo: `docs/MOBILE_SOCIAL_AUTH_SETUP.md`.
- La CI debe volver a validar la cabeza actual tras la integración. La visibilidad de los botones no se considera prueba de autenticación nativa real; esta requiere dispositivos y configuración OAuth de cada proveedor.


## 19. Auditoría de sincronización Google AI Studio ↔ rama móvil (28-12-2026)

**Referencias verificadas**
- PR #39: abierto, sin merge; rama `feat/movil-propietarios-capacitor`, cabeza observada `1d846dd4e31a11b4cc49ee28a817c619b65e7ba5`.
- `main` observado en `8145713d3b1a27d52845e4bcc1c2704cd83dc24e`.
- Comparación entre ambas cabezas: divergencia; la rama móvil contiene 19 commits no presentes en `main`, y `main` contiene 180 commits no presentes en la rama móvil. No es seguro hacer una sincronización masiva ni reemplazar archivos completos.
- Commit reciente de main `8145713`: mejoras del Centro de ayuda y dos recursos visuales. `src/components/pilot/HelpCenterModal.tsx` tiene el mismo blob SHA en main y en la rama móvil: ya está sincronizado.
- Commit `d9c8b92`: cambios de consola y permisos de equipo administrativo; no se copian a la app móvil owner-only sin revisar su alcance de roles.
- Commit `2d4c2b2` (#38): integra cambios de autenticación Facebook, reglas, Market, pruebas E2E y experiencia de carga. La rama móvil ya contiene Facebook habilitado y una integración nativa Capacitor más específica; se conserva esa implementación en vez de sobrescribirla con el flujo web de main.
- Archivos con divergencia que requieren integración selectiva: `src/App.tsx`, `src/components/AuthLanding.tsx`, `src/lib/firebase.ts`, `firestore.rules`, `src/components/BookingsServicesSection.tsx`, `src/market/marketApi.ts`, `src/index.css` y `vercel.json`. En particular, la rama conserva la pausa de deployments automáticos de Vercel para esta rama; no quitarla.
- Main incorpora `src/market/clientFirestoreStore.ts` y cambios extensos del SDK Market. No se copian de forma aislada porque deben revisarse junto con API, reglas, inventario, pedidos y los flujos de comprador/proveedor para evitar duplicación o pérdida de aislamiento.

**CI observada**
- Push de main en `8145713`: workflow `52271615739`, falló en el conjunto Auth/Firestore/Storage Emulator.
- Los cuatro fallos reportados pertenecen a `tests/emulator/market.rules.emulator.test.ts` (casos de catálogo privado, aislamiento de carrito/pedidos, separación de clínica/Market AI y least privilege de recompensas/suscripciones/logística). El error observado fue `Expected request to fail, but it succeeded`: no se sincronizan reglas que actualmente permiten escrituras que las pruebas esperan denegar.
- Push observado de la cabeza del PR: workflow `52272337283`, cancelado; no constituye una validación aprobada.

**Decisión de integración**
- Ya sincronizado: Centro de ayuda y disponibilidad/configuración de Facebook en la capa web; la implementación nativa móvil se conserva.
- Retenido por seguridad: cambios recientes de `firestore.rules` y Market hasta resolver los cuatro fallos del emulador y auditar permisos de comprador/proveedor/administrador.
- Retenido por solapamiento: cambios en App/Auth/Bookings y CSS; integrar por bloques pequeños con diff y pruebas, no reemplazo de archivos.
- No se hizo merge, no se modificó `main`, no se publicó, no se ejecutó preview de Vercel y no se usaron datos reales.
- Siguiente paso: corregir en la fuente principal los cuatro casos de reglas Market, luego comparar y portar únicamente los cambios compatibles a esta rama, ejecutar Auth/Firestore/Storage Emulator y Playwright móvil, y actualizar PR #39 con resultados.


## 20. Auditoría de continuidad y endurecimiento móvil aislado (28-12-2026)

### Estado real del entorno de ejecución
- Este entorno de AI Studio **no contiene `.git` ni `java`**, por lo que no puede crear ramas, abrir Pull Requests, ejecutar Gradle ni levantar Firebase Emulators localmente. Esas verificaciones continúan delegadas a GitHub Actions (`ubuntu-latest` con Java 21, Node 24 y Gradle 9.8.2).
- `node_modules/@capacitor-firebase/authentication` sí está instalado; el proyecto Firebase sigue siendo `quantum-house-43rp2`.
- `vercel.json` mantiene desactivado únicamente el deployment automático de `feat/movil-propietarios-capacitor` para proteger la cuota Hobby.

### Hallazgos de seguridad y compatibilidad
1. **Reglas de Zoovio Market (`firestore.rules`, líneas 3884–4042):** en el árbol actual las lecturas crudas de `market_products`, `market_services`, `market_inventory`, `market_promotions`, `market_providers` y `market_audit_logs` ya están restringidas a `isAdminOrProvider()` / `isAdmin()` / `isMarketOwner()`, alineadas con `tests/emulator/market.rules.emulator.test.ts` (`npm run lint:rules` pasa sin errores).
2. **Desajuste pendiente en Market cliente:** `src/market/clientFirestoreStore.ts` consulta `market_products` directamente como comprador (`clientFetchMarketProducts`), lo que las reglas actuales deniegan a compradores (`isMarketCatalogReadable()`). Además, en `firestore.rules` línea 3942 la regla de actualización de `reservedStock` en `market_inventory` permite a cualquier usuario verificado modificar `reservedStock` sin validar pedido/propiedad. Ambos puntos deben corregirse y probarse junto con Firebase Emulators antes de certificar el flujo de compra en vivo (manteniendo intacto escritorio).
3. **Permisos nativos faltantes en iOS:** `ios/App/App/Info.plist` carecía de `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription` y `NSMicrophoneUsageDescription` pese a que el chat propietario móvil adjunta fotos, usa cámara y graba notas de voz.
4. **Modo oscuro incompleto en shell móvil:** `src/mobile-owner.css` no tenía estilos `html.dark` para `.zoovio-mobile-tabbar`, `.zoovio-mobile-desktop-notice`, el marco `?vista=movil` ni `.owner-profile-summary`.
5. **Carrera en historial atrás móvil:** `handlePopState` en `src/App.tsx` no marcaba `suppressMobileOwnerHistoryPushRef.current = true` al restaurar una pestaña válida diferente a `inicio`.

### Cambios aplicados (estrictamente aislados a móvil; escritorio protegido)
- `src/mobile-owner.css`: estilos `html.dark` exclusivamente para `.zoovio-mobile-tabbar`, `.zoovio-mobile-desktop-notice`, `html.dark[data-zoovio-preview="movil"]` y `.owner-profile-summary`, sin afectar estilos de escritorio.
- `ios/App/App/Info.plist`: añadidas descripciones mínimas en español para cámara, fototeca y micrófono.
- `src/App.tsx`: protección de 1 línea dentro de `handlePopState` (solo activo cuando `mobileOwnerShellActive === true`) para evitar entradas duplicadas en el historial al regresar de pestaña.
- `src/lib/mobileOwnerShell.test.ts`: 3 nuevas pruebas de regresión que verifican el modo oscuro móvil, las claves de privacidad de iOS y la supresión de push en `popstate`.

### Distinción de estado
- **Implementado y probado localmente:** compilación Vite + verificación de bundle, `tsc --noEmit`, `eslint firestore.rules` y suite unitaria/RBAC/móvil (`npm test`).
- **Pendiente de ejecutar en GitHub Actions / entorno nativo:** `npx cap sync`, APK Android Debug con Gradle, Auth/Firestore/Storage Emulators (`tests/emulator/*.emulator.test.ts`), Playwright móvil (`npm run test:mobile-owner`) y suite E2E completa de regresión de escritorio.
- **No modificado ni desplegado:** `main`, Firebase Console, reglas de producción, Render, Vercel ni tiendas.


## 21. Reconciliación PR #39, carrera de autenticación y endurecimiento de Zoovio Market (28-12-2026)

### Fase 1 — Estado de reconciliación frente a `main` (`0baa703e3eb6db393c4878bff816e16b7e304a04`)
- Este contenedor de AI Studio **no tiene `.git`**, por lo que no puede ejecutar `git diff`, `git log`, ni confirmar en línea si los 5 archivos modificados en la iteración anterior ya están fusionados en `main` (`JerlinMusic/Zoovio-Pet`, PR #39, CI #363 `52406606322`).
- Los 5 archivos locales preservados intactos son:
  1. `src/mobile-owner.css` — estilos `html.dark` aislados al shell móvil.
  2. `ios/App/App/Info.plist` — `NSCameraUsageDescription`, `NSPhotoLibraryUsageDescription`, `NSMicrophoneUsageDescription` en español.
  3. `src/App.tsx` — `suppressMobileOwnerHistoryPushRef.current = true` en `handlePopState` (solo activo en móvil).
  4. `src/lib/mobileOwnerShell.test.ts` — 3 pruebas de regresión de shell móvil.
  5. `docs/ZOOVIO_MOVIL_AUDITORIA_Y_PLAN.md` — Sección 20 y esta Sección 21.
- Para integrarlos de forma segura **en la rama `feat/movil-propietarios-capacitor`** (nunca directo en `main`):
  ```bash
  git fetch origin
  git checkout feat/movil-propietarios-capacitor
  git pull --ff-only origin feat/movil-propietarios-capacitor
  git diff --stat origin/main..HEAD
  # Copiar/aplicar los archivos listados arriba, revisar diff antes de confirmar
  git add src/mobile-owner.css ios/App/App/Info.plist src/App.tsx src/lib/mobileOwnerShell.test.ts docs/ZOOVIO_MOVIL_AUDITORIA_Y_PLAN.md tests/mobile-emulator/owner-auth.spec.ts src/components/AuthLanding.tsx firestore.rules src/market/clientFirestoreStore.ts tests/emulator/market.rules.emulator.test.ts src/market/publicCatalogRules.test.ts
  git commit -m "fix(mobile,market): estabiliza carrera auth, proyección pública y reglas reservedStock"
  git push origin feat/movil-propietarios-capacitor
  ```

### Fase 2 — Bloqueo de `owner-only authentication and role isolation`
- **Defecto real verificado en `tests/mobile-emulator/owner-auth.spec.ts` (líneas 431–437):** tras verificar el correo vía emulador y ejecutar `page.reload()`, la prueba consultaba `isVisible()` una sola vez para `#pilotAdmissionTitle` y `'Ya verifiqué mi correo'` mientras Firebase aún restauraba la sesión (`loading`). Ambos devolvían `false`, la pantalla caía en verificación pendiente y nunca pulsaba `'Ya verifiqué mi correo'`. Se corrigió esperando `pilotAdmission.or(refreshVerification).first()` antes de evaluar el clic, sin relajar ninguna puerta de admisión ni verificación.
- **Limpieza puntual en `src/components/AuthLanding.tsx` (líneas 162–163):** se eliminó la condición duplicada `ENABLED_AUTH_PROVIDERS.facebook ||`.
- **Nota honesta:** los logs remotos de GitHub Actions #363 (`52406606322`) no son accesibles desde este entorno; es necesario volver a ejecutar la CI en GitHub para confirmar que no exista otro fallo adicional en emulador.

### Fase 3 — Corrección de los dos hallazgos de Zoovio Market (sin debilitar reglas)
1. **Proyección pública de catálogo (`market_public_products`):**
   - `firestore.rules` añade `match /market_public_products/{productId}` con lectura solo para `isAdmin() || (isVerifiedUser() && existing().publicationStatus == 'publicado')`, lista blanca estricta `mOnly([...])` sin `providerId`, `ownerUid`, `reviewedByUid` ni `reviewNotes`, validación con `isOwnPubStore` + `getAfter(/market_products/{productId})` y `allow delete: if false`.
   - `src/market/clientFirestoreStore.ts` exporta `MARKET_PUBLIC_PRODUCTS_COLLECTION = 'market_public_products'`, sincroniza la proyección desde las escrituras de proveedor y administrador (`create`, `update`, `stock`, `photo`, `publication`, `decide`, `moderate`, `adjustInventory`) y enruta `clientFetchMarketProducts`, `clientFetchMarketProductDetail`, `buildQuoteForCart`, `clientAddMarketCartItem` y validación de `clientCheckoutMarketCart` por `market_public_products` (`publicStoreId` y `availableStock`).
   - Nota de arquitectura: en el flujo de checkout directo por Client SDK (`clientCheckoutMarketCart`), el comprador no lee ni escribe `market_inventory` privado. El enrutamiento de subpedidos que requiera resolver `publicStoreId -> providerUid` debe realizarse mediante el backend con Admin SDK para no exponer UIDs de vendedores al cliente.
2. **Endurecimiento de `reservedStock` en `market_inventory`:**
   - Se eliminó la rama abierta `|| (isVerifiedUser() && incoming().stock == existing().stock && diffOnly(['reservedStock','updatedAtIso']))` en `firestore.rules`. Ahora solo `isAdmin()` o el proveedor aprobado dueño (`existing().providerId == request.auth.uid && isApprovedMktProv(request.auth.uid)`) pueden leer o modificar `market_inventory`.
   - `clientCheckoutMarketCart` y `clientCancelBuyerMarketOrder` ya no leen ni mutan `market_inventory` privado como comprador.
3. **Pruebas añadidas:**
   - `tests/emulator/market.rules.emulator.test.ts`: pruebas positivas y negativas para `market_public_products` (lectura pública publicada vs borrador/anónimo, rechazo de `reviewedByUid`/`reviewNotes`, bloqueo de auto-destacado) y para `market_inventory` (rechazo de `reservedStock`/`stock` por comprador o proveedor tercero; aceptación para dueño aprobado y admin dentro de `reservedStock <= stock`).
   - `src/market/publicCatalogRules.test.ts`: pruebas estáticas ejecutables en `npm test` para el contrato de reglas, rutas del cliente y espera en `owner-auth.spec.ts`.

### Estado y límites de verificación
- **No se desplegó ni modificó** `main`, Firebase real (`quantum-house-43rp2`), Vercel (`feat/movil-propietarios-capacitor` sigue pausado) ni Render.
- **Recordatorio:** revisar y ejecutar `tests/emulator/market.rules.emulator.test.ts` y `tests/mobile-emulator/owner-auth.spec.ts` en Firebase Emulators (GitHub Actions) antes de cualquier despliegue de reglas.
