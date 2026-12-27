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
