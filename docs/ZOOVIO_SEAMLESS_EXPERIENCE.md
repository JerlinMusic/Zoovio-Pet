# Zoovio Seamless Experience

Refinamiento posterior a Native Experience: continuidad entre búsqueda, notificaciones y el espacio de trabajo sin nuevos módulos, servicios, permisos ni cambios en datos clínicos.

- Búsqueda: cabecera y estado de resultados siempre visibles; lista con desplazamiento independiente y control con flechas, Inicio y Fin desde resultados.
- Diálogos: foco inicial, cierre por Escape, retorno al control de origen sin alterar el desplazamiento y bloqueo del fondo coordinado para diálogos que usan el hook compartido.
- Notificaciones: reutilización del mismo control de foco y teclado en lugar de una implementación duplicada.
- Pruebas de regresión: navegación de búsqueda, retorno de foco, posición de página y restauración del bloqueo de desplazamiento.

No se modifica Firebase, autenticación, reglas de acceso, clínica, identidad visual ni planes de infraestructura. Validar TypeScript, build, pruebas unitarias y Playwright antes de promover.
