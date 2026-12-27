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

## Pendiente para completar la etapa 1

1. Instalar dependencias Capacitor (`@capacitor/core`, `@capacitor/cli`,
   `@capacitor/android`, `@capacitor/ios`, splash/status-bar) y scripts
   `mobile:sync`, `mobile:android`, `mobile:ios` en `package.json`.
2. Generar proyectos nativos `android/` e `ios/` con la CLI de Capacitor
   y fijar iconos/splash desde `public/icon-512.png` (identidad actual).
3. Cablear en el arranque: marcar `data-zoovio-shell`, importar
   `mobile-owner.css`, montar la barra inferior y aplicar
   `resolveMobileOwnerDecision` sobre la ventana única de acceso.
4. Validaciones locales: TypeScript, unitarias, build.

## Fuera de esta etapa (sin autorización de costos)

- Push real (FCM/APNs), cuentas de Google Play (25 USD una vez) y Apple
  Developer (99 USD/año), publicación en tiendas, prueba en dispositivo
  real. Nada de eso se afirma sin evidencia.
