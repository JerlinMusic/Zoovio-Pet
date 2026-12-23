# Zoovio Experience Consolidation

## Alcance
Integrar sobre Intelligent Workflow (#28) las propuestas Zero Friction (#27), Proactive Care (#29), Unified Journey (#30) y Seamless Continuity (#31). No ampliar reglas de Firestore, roles, permisos, funcionalidades de pago ni acceso público. La integración no implica despliegue.

- Preparación: reutilizar el motivo de la cita con confirmación explícita; preservar borradores por paciente y selección de clínica. Capturar el paciente al abrir desde su panel o historial, sin cambiarlo automáticamente si desaparece del conjunto accesible.
- Operación: priorizar acciones de seguimiento basadas en datos existentes y autorizados, sin inferencia clínica.
- Consulta: conservar cita y motivo de origen; separar borradores y contexto al cambiar de paciente.
- Cierre rápido: vincular evento clínico a una identidad estable y cerrar la cita mediante una transacción; evitar duplicados y conservar suscripciones existentes del propietario. No equivale al cierre SOAP completo.
- Mantener navegación previa y no generar notificaciones externas automáticamente.

## Puerta de calidad
Ejecutar en la misma revisión: verificación TypeScript/build, pruebas unitarias, reglas y flujos de Firebase Emulator, Playwright escritorio/móvil y regresión de experiencia integrada. No fusionar ni publicar si falla una comprobación o permanece pendiente. Controles clave: identidad paciente/propietario/clínica/sede, aislamiento de borradores, actualización concurrente, duplicados, ausencia de desbordamiento móvil y conservación de flujos aprobados. Revisar regresiones de los escenarios anteriores.

Las cuatro propuestas originales permanecen abiertas para trazabilidad hasta que la rama consolidada supere el control conjunto. La validación funcional de un entorno demo no sustituye la de permisos y persistencia real.
