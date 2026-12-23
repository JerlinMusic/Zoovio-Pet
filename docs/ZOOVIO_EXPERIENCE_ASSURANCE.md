# Zoovio Experience Assurance — recuperación de inicio (fase 1)

Ante el incidente de vista previa de AI Studio, donde el build terminó pero el módulo App.tsx no se entregó y una versión anterior devolvió "Rate exceeded", esta fase añade una capa de recuperación sin tocar permisos, datos, reglas, API o infraestructura.

- HTML ofrece un estado accesible y enlace de recarga aunque falle el script de entrada.
- La carga inmediata de App se controla con una importación que captura fallos de red o de inicialización.
- Una barrera React recupera errores fatales de renderizado. La recarga es manual, no automática; no afirma que una escritura previa se haya confirmado.
- El diagnóstico detallado se limita al modo de desarrollo; no se envía telemetría externa.
- La medición del tamaño inicial incluye el módulo App importado inmediatamente para impedir una mejora artificial de la métrica.

Pruebas Playwright (escritorio y móvil): bloqueo del módulo de entrada, fallo de importación y fallo de render; recuperación tras retirar la interrupción. Requiere los resultados reales de CI antes de fusión. La fase no reemplaza la resolución de límites del proxy de AI Studio, no integra las modificaciones push no sincronizadas de AI Studio y no altera el plan Free.

Dependencias: #32 (consolidación) y #33 (Assurance). Pendientes: validar persistencia, reintentos idempotentes, estados de sincronización y rendimiento con la suite completa. No desplegar ni activar registro público.
