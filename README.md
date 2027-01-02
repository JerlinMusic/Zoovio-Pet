# Zoovio PET

**Tu plataforma privada de salud animal y coordinación veterinaria.**

Zoovio PET centraliza información de mascotas y facilita la coordinación entre propietarios, profesionales veterinarios y clínicas. Su principio de diseño es sofisticación sin complejidad, con prioridad en seguridad, estabilidad y fluidez.

## Módulos oficiales

- **Zoovio Pet:** perfiles, expediente, documentos y seguimiento.
- **Zoovio Market:** directorio, catálogo y flujos comerciales existentes.
- **PetBot IA:** asistencia informativa y preventiva; no sustituye el criterio veterinario.
- **Zoovio Vet:** herramientas de atención y coordinación clínica.
- **Zoovio Admin:** administración, gobernanza y soporte operativo.

Las capacidades de salud, comunicación, interoperabilidad y operación son transversales, no módulos adicionales.

## Arquitectura y servicios

- Frontend: React, TypeScript y Vite.
- Backend: Node.js, Express y TypeScript.
- Identidad y datos: Firebase Authentication, Firestore y Storage.
- IA: Gemini desde backend, según configuración y cuota.
- Aplicación móvil: Capacitor; el alcance operativo principal sigue siendo web.
- Integraciones existentes: GitHub, Render y Vercel.

Repositorio oficial: https://github.com/JerlinMusic/Zoovio-Pet

## Requisitos

- Node.js 24.12 o superior (ver `engines` en `package.json`).
- Bun compatible con el lockfile.
- Java 21 y Firebase CLI 15.38.0 para emuladores.
- Chromium para Playwright E2E.

## Desarrollo local

```bash
bun install --frozen-lockfile
cp .env.example .env
npm run dev
```

Completa solo las variables necesarias. Nunca copies credenciales reales a `.env.example`, al frontend ni al repositorio. Usa proyectos sintéticos y emuladores para pruebas; no conectes pruebas a producción.

## Validaciones

```bash
bun audit --audit-level=high
npm run lint
npm run lint:rules
npm test
npm run build
```

Suites de emuladores y navegador:

```bash
firebase emulators:exec --project zoovio-vet-rules-ci-test --only auth,firestore,storage "node --import tsx --test --test-concurrency=1 tests/emulator/*.emulator.test.ts"
npx playwright install chromium
npm run test:e2e
```

Ejecuta secuencialmente las suites que comparten el proyecto de emulación de Storage. Las pruebas automatizadas no sustituyen la validación autenticada ni la aprobación clínica profesional.

## Configuración y seguridad

- `.env.example` es un inventario de nombres, no un almacén de secretos.
- Las variables `VITE_*` se incorporan al cliente y nunca deben contener secretos.
- Las credenciales administrativas Firebase deben permanecer en el entorno servidor.
- No despliegues reglas Firebase ni ejecutes migraciones de producción como parte de pruebas automatizadas.
- PetBot IA ofrece apoyo informativo; diagnóstico, prescripción y decisiones clínicas corresponden al profesional veterinario.

## Despliegue y recuperación

Consulta `docs/STAGING_AND_DEPLOYMENT.md`. Los servicios conectados se publican según sus políticas actuales. Un estado READY del proveedor no equivale por sí solo a validación funcional: comprueba SHA, salud y flujos esenciales.

El sello SHA-256 de exportaciones detecta alteraciones del contenido sellado; no demuestra que exista una copia automatizada ni que pueda restaurarse. La restauración debe ensayarse en un entorno aislado.

## Documentación

- `docs/OPERATIONAL_MATURITY_ASSURANCE.md`
- `docs/ZOOVIO_PILOT_OPERATIONAL_READINESS.md`
- `docs/PILOTO_EXCELENCIA_OPERATIVA.md`
- `docs/STAGING_AND_DEPLOYMENT.md`

## Principio de evolución

No incorporar módulos, proveedores, infraestructura o dependencias por defecto. Reutilizar y validar las capacidades existentes; corregir brechas demostradas con cambios pequeños, reversibles y cubiertos por pruebas.
