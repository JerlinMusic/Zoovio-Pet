# Zoovio Pilot Validation — estabilización controlada
## Corrección de fricción observada
El acceso al siguiente cuidado llevaba al resumen general del expediente; no al registro indicado. Abrir el historial del paciente y situar la entrada original seleccionada en primer lugar, con fecha de control y aclaración de que no es una reserva. No duplicar datos ni usar búsquedas remotas. Resolver por identidad del registro y paciente autorizado, fecha y verificación actual; si cambia o desaparece, mostrar historial actualizado sin afirmar que existe la indicación. Al cambiar paciente, perfil o módulo se descarta el contexto de navegación. No se cambian permisos, reglas, clínicas ni datos reales.
## Validación y observación
- Tutor: identificar y localizar el próximo cuidado; distinguir una fecha clínica de una cita confirmada; cambiar de mascota sin arrastrar el contexto.
- Veterinario: recuperar borrador local del mismo paciente; completar consulta ficticia y confirmar revisión explícita; comprobar continuidad con el tutor y ausencia de duplicación.
- Pruebas de regresión: compilación, reglas, unitarias, emuladores y E2E escritorio/móvil. La automatización valida comportamiento, no demuestra facilidad de uso humano.
- Observador: usar el panel existente, registrar intentos y asistencia real, errores y tiempo, exportar CSV anónimo antes de salir. No registrar datos personales o clínicos.
- Clasificar bloqueos de acceso, pérdida o cruce de datos, publicaciones no autorizadas y fallos de arranque como impedimentos del piloto; priorizar después fricciones reproducidas. Congelar nuevas funcionalidades y rediseños estructurales.
- Integrar solo con pruebas verdes, comprobar Render activo y la versión original de Google AI Studio sincronizada, validar arranque y flujo corregido.
No se habilita el registro público ni se activa el piloto con participantes reales.
