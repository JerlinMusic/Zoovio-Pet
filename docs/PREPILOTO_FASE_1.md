# Pulido previo al piloto: primera fase
Esta fase no abre el piloto ni altera reglas, credenciales, planes o datos reales.
- Agenda, filtros y confirmación: comprobar el día y la hora correctos sin abrir cada detalle, quitar solo un filtro, conservar una cita desde la confirmación.
- Historial y chat: comprobar los conteos según la mascota, el foco al cargar un bloque y al cerrar el detalle, el destinatario y texto independiente al cambiar de hilo, y que los resultados anteriores no se puedan seleccionar mientras se procesa otra consulta.
- QR: la vista previa de campos no modifica quién puede abrir el enlace. El cambio de acceso requiere su propia validación y transición (PR #113).
- Avisos: el desencadenante local no duplica el aviso de mañana y el de 24 h. Confirmar el comportamiento entre dispositivos y con envío remoto antes de evaluarlo como garantía del sistema.
- Simulacro: identificar versión sin incluir secretos y simular desalineación o reversión sin tocar registros (ver VERIFICACION_DESPLIEGUE.md).

No se considera terminado por publicar una parte: faltan recorridos con cuentas ficticias de tutor y clínica en emulador integrado, prueba del teclado y los tiempos en un teléfono físico, y verificar idempotencia, agenda por servicio y QR ampliado con las reglas y permisos del producto.
