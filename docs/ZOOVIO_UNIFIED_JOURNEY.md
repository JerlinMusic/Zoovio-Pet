# Zoovio Unified Journey — primera iteración

- El inicio del propietario muestra motivo y estado de la cita existente. No crea una nueva copia de la cita.
- La acción Abrir consulta de la agenda clínica conserva el identificador de origen, además de la mascota. Solo se muestra cuando coinciden paciente, propietario, clínica, propietario de clínica y sede autorizada, y el registro permanece abierto.
- Se ofrece reutilizar el motivo con una activación explícita únicamente si el campo está vacío; el profesional puede revisarlo. Una ficha previa se muestra solo si está enlazada por packetId, pertenece al mismo contexto y no está archivada. No se infiere una asociación a partir de nombres o fechas.
- No se finaliza la cita, modifica la ficha, transmite información adicional ni genera diagnósticos automáticamente. Se mantienen el borrador y las verificaciones existentes. La referencia de origen se limita al contexto de interfaz; no añade una relación persistente nueva en la base de datos.
- Pruebas unitarias de alcance y enlaces; Playwright de continuidad entre perfiles con datos sintéticos. Siguiente fase: correlación persistente y cierre transaccional de atención, con revisión de reglas e idempotencia antes de implementar.
