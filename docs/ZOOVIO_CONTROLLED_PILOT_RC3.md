# Zoovio Controlled Pilot — RC3
## Alcance
Congelar funcionalidades, mantener los seis módulos y el plan gratuito. RC3 es preparación y observación con datos ficticios; **no activa participantes, no registra públicamente, no cambia permisos reales ni publica documentos legales**.

## Seguridad
- Inscripción por correo normalizado, transacciones Firestore contra el índice vigente; bloquear duplicados, referencias inválidas y cambios de estado desactualizados. La revocación es terminal para la inscripción actual; una nueva invitación explícita puede generarse por el administrador.
- Métricas voluntarias solo con consentimiento confirmado por el servidor, misma cuenta y conexión; ningún evento opcional de la demo. La retroalimentación solicitada por el usuario se guarda independientemente del consentimiento de analítica.
- Borradores clínicos de la clínica sintética solo en memoria. Al salir o reiniciar, se eliminan; al cambiar paciente, se conserva el aislamiento. No se modifica el almacenamiento de borradores reales.
- Las reglas de Firebase existentes no se modifican; se añaden pruebas negativas de pausa, revocación y acceso ajeno.

## Estabilidad y fluidez
- Bloqueos síncronos para operaciones de cohorte y retroalimentación; avisos explícitos ante errores sin confirmar falsamente una escritura.
- Cancelación de mediciones al ocultar pestaña, cambiar perfil, reiniciar o cancelar; no se inventan resultados. CSV anónimo y temporal, máximo 200 intentos por sesión. La exportación contiene solo tarea, resultado y contadores.
- Se amplían los recorridos de preparación de consulta y agenda; no se añaden módulos ni dependencias.

## Puerta de piloto real (no autorización automática)
1. Compilación, lint, unitarias, emuladores aislados y E2E escritorio/móvil deben pasar en la misma revisión.
2. Verificar recepción real de correo de Firebase Auth y estado del caso de soporte. No habilitar registro abierto.
3. Probar con cuentas autorizadas de prueba: aislamiento clínico, acceso parcial y revocación, adjuntos, cierre concurrente de atención y desconexión.
4. Registrar observaciones reales: éxito sin ayuda, tiempo mediano, errores y etapas en que se solicita asistencia; no confundir intentos con personas. Meta orientativa 90% de éxito independiente, no certificada con una muestra pequeña.
5. Detener incorporación ante filtración, permiso indebido, corrupción/pérdida, cierre duplicado, fallo de arranque o bloqueo crítico. Conservar evidencia anónima y revisar antes de retomar.
6. Verificar SHA en GitHub, build y salud Render, producción Vercel y sincronización del proyecto original AI Studio. Ausencia de CI o emuladores es bloqueo para certificar el piloto real, no evidencia de aprobación.
