# Zoovio Pilot Readiness — estabilización controlada

## Alcance
- Refinar la jerarquía de acciones, avisos con texto explícito, superficies opacas y lectura en claro/oscuro.
- Una acción principal por etapa de consulta; el borrador local sigue separado de la publicación clínica y exige revisión explícita antes de finalizar.
- Conservar logotipo, paleta, huellas, navegación, permisos, datos y plan de infraestructura. Sin registro público nuevo ni activación del piloto.
- No incorporar funciones que no resuelvan una fricción comprobada de usabilidad, seguridad o rendimiento.

## Criterios de aceptación técnica
- TypeScript, lint de reglas, pruebas unitarias/seguridad, emuladores, build, presupuesto de bundle inicial, E2E escritorio/móvil y flujo móvil con Firebase aislado.
- Probar recarga, aislamiento entre cuentas/pacientes, persistencia del borrador, consentimiento de revisión y continuidad tutor/clínica.
- Solo integrar a main tras validación completa. Confirmar Render activo para ese commit y comprobar el arranque y los flujos afectados.
- Sincronizar el proyecto original de Google AI Studio con main y verificar su vista previa. No duplicar proyectos. No marcar ninguna entrega completa si falta verificar un entorno.

## Observación del piloto (sin datos reales)
- Tutor: desde el resumen de Luna Demo, identificar el siguiente cuidado y abrir su indicación en el expediente; distinguir control clínico de cita reservada.
- Profesional: completar una consulta ficticia en la demo aislada, revisar antes de publicar y comprobar el contexto del paciente.
- Observador: usar el panel existente de evaluación, marcar resultado real (sin ayuda/con ayuda/no completada), activaciones, tiempo y errores. Exportar CSV anónimo antes de salir; no registrar nombres, información clínica ni identificadores. No interpretar muestras pequeñas como prueba de cumplimiento.
- Priorizar incidencias de acceso, pérdida de datos, publicación ambigua, alertas inaccesibles y pasos que bloqueen tareas. Congelar cambios cosméticos estructurales hasta recoger evidencia.

La activación del piloto y el acceso público requieren una decisión separada del responsable.
