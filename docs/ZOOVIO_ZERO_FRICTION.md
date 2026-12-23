# Zoovio Zero Friction — primera iteración

- La preparación de consulta puede reutilizar con una sola acción el motivo de la próxima cita vigente de la mascota seleccionada. El usuario puede modificarlo; no se sobrescribe una nota ya diligenciada.
- Solo se preselecciona la clínica cuyo identificador coincide con la cita activa y con un registro disponible del directorio. Sin coincidencia se exige selección expresa; no se elige la primera clínica ni una coincidencia aproximada.
- La selección no se sustituye al editar notas o actualizar el directorio; si la clínica desaparece o se inactiva se impide el envío hasta elegir otra. No se comparte información automáticamente.
- Se conserva el borrador por mascota y las validaciones existentes de autenticación y permisos.
- Validación: pruebas unitarias de aislamiento entre mascotas, citas cerradas y clínicas inactivas; prueba Playwright de reutilización, edición y bloqueo de envío sin destinatario. Pruebas sintéticas, no equivalen a mediciones humanas.
