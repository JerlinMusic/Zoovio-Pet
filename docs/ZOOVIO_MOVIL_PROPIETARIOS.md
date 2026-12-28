# Zoovio Pet móvil — solo propietarios (Android/iOS)

Decisión de Jerlin (2026-12-27): app móvil exclusivamente para
propietarios/usuarios. Clínicas y tiendas siguen en la versión de
escritorio actual. Mismas funciones de propietario: mascotas, historia
clínica (consulta/descarga), citas, vacunas, recordatorios, Market para
comprar, mascotas extraviadas y PetBot IA. Bien optimizada, no saturada,
estética Apple minimalista, identidad/logo/colores Zoovio.

## Vía técnica

Capacitor sobre el React/Vite existente, reutilizando Firebase, backend y
reglas. Sin reescribir en Flutter/React Native y sin sistemas paralelos.
Android primero; iOS preparado en código.

## Etapa 1 (esta rama)

- `capacitor.config.ts`: appId `co.zoovio.pet`, build local (`dist`),
  sin URL remota, splash verde de identidad, sin depuración web en Android.
- `src/lib/mobileOwnerShell.ts` + pruebas: detección de shell nativo y
  decisión solo-propietario (sin sesión → acceso propietario; propietario
  → su espacio; clínica/tienda/admin → aviso de usar escritorio).
  La seguridad real sigue en backend/reglas por rol.
- `src/mobile-owner.css`: barra inferior limpia de cinco destinos
  (Inicio, Mascotas, Citas, Market, PetBot), safe-area, reduced-motion.
  Solo se activa con `data-zoovio-shell="native-owner"`.

## Etapa 1 completada (2026-12-27)

- Dependencias Capacitor instaladas (`@capacitor/core`, `android`, `ios`,
  `splash-screen`, `status-bar`; `@capacitor/cli` en dev) y scripts
  `mobile:sync`, `mobile:android`, `mobile:ios`.
- Proyectos nativos `android/` e `ios/` generados con la CLI; iconos y
  splash verde de identidad desde `public/icon-512.png`, regenerables con
  `python3 scripts/generate-mobile-assets.py` (los PNG y el
  `gradle-wrapper.jar` no viajan por el conector de GitHub, solo texto;
  el wrapper se regenera con `gradle wrapper` o Android Studio).
- Arranque cableado: `src/main.tsx` marca `data-zoovio-shell="native-owner"`
  solo en shell nativo e importa `mobile-owner.css`; en web no cambia nada.
- `src/App.tsx` aplica `resolveMobileOwnerDecision`: sin sesión, ventana
  única de acceso; propietario, su espacio con barra inferior
  (`MobileOwnerTabBar`: Inicio, Mascotas, Citas, Market, PetBot sobre la
  navegación existente); clínica/tienda, aviso de usar escritorio.
- Validaciones locales: TypeScript correcto, unitarias 466/466, build
  correcto y `cap sync` correcto.

## Fuera de esta etapa (sin autorización de costos)

- Push real (FCM/APNs), cuentas de Google Play (25 USD una vez) y Apple
  Developer (99 USD/año), publicación en tiendas, prueba en dispositivo
  real y compilación nativa firmada. Nada de eso se afirma sin evidencia.


## Continuidad del desarrollo y protección de cuota (2026-12-28)

- PR 39 y rama `feat/movil-propietarios-capacitor` siguen siendo la única base de desarrollo móvil.
- La última ejecución completada inspeccionada (run `52200568138`, commit `a9f93b1`) aprobó TypeScript, reglas, unitarias/RBAC, build web, sincronización Capacitor, APK Android debug y emuladores; la suite Playwright de propietario terminó con 6 fallos y 3 aprobaciones. Por tanto, el login móvil y el registro/admisión todavía no están certificados.
- Los tests de autenticación incorporan el panel temporal existente `?diag=auth` para registrar el estado de Auth, perfil y pantalla cuando la navegación no aparece. No se relaja el gate de seguridad para hacer pasar pruebas.
- La cuota Hobby del proyecto Vercel llegó a 100/100 deployments en 24 horas. Solo se pausa el deployment automático de esta rama mediante `git.deploymentEnabled`; producción y otras ramas no se desactivan. La reversión está documentada en `docs/ZOOVIO_MOVIL_AUDITORIA_Y_PLAN.md`.
- Sin costos adicionales, sin publicación, sin cambios de Firebase Console ni pruebas contra datos reales.
