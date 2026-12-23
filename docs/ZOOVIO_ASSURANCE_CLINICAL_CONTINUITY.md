# Experience Assurance — fase 2: continuidad clínica

El registro rápido conserva el borrador en memoria mientras la misma sesión está activa. Si se interrumpe la conexión, el guardado clínico queda explícitamente bloqueado, sin cola silenciosa. El usuario puede guardar después de reconectar. Cambiar cuenta, clínica o sede cierra y limpia el borrador; las reglas de Firestore siguen siendo autoridad.

Un bloqueo síncrono evita doble envío y evita cerrar el diálogo durante la escritura. La identidad del registro nuevo se reserva al abrir el formulario y se reutiliza en el reintento; las citas siguen usando su identificador determinista y su transacción. Para un registro no vinculado a cita, el peso autorizado y el registro se guardan en un único lote, evitando un éxito parcial. Un fallo no confirmado muestra un aviso dentro del formulario y evita imprimir datos personales en el diagnóstico de esta operación. No hay persistencia adicional en almacenamiento local, ni autoenvío tras reconexión.

Validación: pruebas unitarias de alcance, conectividad y envío único; extensión de escenario móvil Firebase Emulator para cortar conexión, confirmar ausencia de escritura, preservar notas, reconectar y verificar cierre e historial sin duplicar. No fusionar ni desplegar sin CI integral de las fases 1 y 2 y de #32.
