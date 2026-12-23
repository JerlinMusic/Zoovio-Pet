# Rendimiento móvil y diagnóstico operativo

## Medición sintética

1. Ejecuta `npm ci` y `npm run build` con la versión de Node indicada por el proyecto.
2. Inicia `NODE_ENV=production PORT=3000 npm start` en un entorno de pruebas local.
3. En otra terminal ejecuta `ZOOVIO_MOBILE_PERFORMANCE=1 npm run test:e2e -- --project=mobile-chromium mobile-profile-performance.spec.ts`.
4. Compara `ZOOVIO_MOBILE_PERFORMANCE` entre dos revisiones, en el mismo equipo. Revisa primero carga de la pantalla inicial, luego entrada a la demo y cambio de mascota.

El informe adjunto incluye las tres muestras y la mediana por acción. Son datos sintéticos en Chromium, con caché fría, red limitada y CPU ralentizada. No es una medición de un teléfono físico, sesiones reales, Firebase o arranques en Render. No usar credenciales ni datos de clientes para esta prueba. Los tiempos se registran sin un límite rígido porque dependen del equipo; si hay una regresión repetible, perfilar antes de cambiar el código.

## Eventos operativos

Los registros técnicos del servidor usan exclusivamente identificadores fijos de operación, estado HTTP y códigos derivados del estado. Los logs de demora usan bandas de latencia. No se incluyen URL, parámetros, usuarios, identificadores de mascota, archivos, nombres ni notas clínicas. Se instrumentan operaciones del servidor de archivos, consultas y exportación, además de las rutas existentes de chat/PetBot. La agenda que escribe directamente en Firebase no pasa por este servidor; no se reportan eventos de esas transacciones aquí.
