# Zoovio Adaptive Workspace

Principio: sofisticación sin complejidad; la interfaz se adapta al tutor y al veterinario sin alterar la fuente de verdad clínica.

- Tutor: resumen y citas de la mascota elegida, con recuentos explícitos para otras mascotas; alertas globales conservadas y el día de la mascota antes de favoritos. No desaparecen los avisos prioritarios ni el QR de emergencia.
- Veterinario: agenda y triaje de toda la clínica antes de seguimiento operativo; los grupos de seguimiento autorizados del paciente activo se muestran primero, sin alterar prioridades clínicas ni permisos.
- Consulta: modo concentración existente más compacto; contexto del paciente, alergias autorizadas, rol y herramientas se mantienen siempre accesibles. Activar/desactivar presentación no borra la cita de origen ni el borrador. Cambiar de paciente mantiene el aislamiento actual.
- Interfaz: encabezados alineados, formularios consistentes, estados seleccionados, movimiento de 1 px al pasar el cursor por pestañas/módulos (solo dispositivos con cursor preciso), transición de destino breve y no bloqueante. Respeta preferencias de movimiento reducido y foco de teclado, sin alterar dimensiones.
- No se añaden dependencias, servicios, automatismos clínicos ni cambios de autenticación, reglas, persistencia o notificaciones.
- Validación: pruebas de contexto por mascota, movimiento reducido, continuidad de cita y cambio de paciente. CI integral y verificación del despliegue antes de declarar completada la evolución.
