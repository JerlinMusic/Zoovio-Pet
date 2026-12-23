# Zoovio Precision & Assurance
Prepiloto: no nuevos módulos, cambios de marca, permisos ampliados ni servicios pagos.

## Seguridad y trazabilidad
- Verificación de sede real (lista/descarga/eliminación) y de identidad/expiración del grant.
- Descarga clínica autenticada sin nuevas URL portadoras; modo firmado anterior retorna el stream compatible. URLs emitidas antes de esta versión solo caducan por su TTL; una copia descargada no se puede recuperar.
- Revalidación antes de entregar datos, respuestas privadas no-store. Propietario actual y alcance explícito.
- Revocación y auditoría en una transacción, bloqueo de doble envío de grants. No se modifican reglas activas.
- Bloqueo de vistas clínicas compartidas sin conexión/autorización confirmada, limpieza de vistas al cambiar contexto.

## Fluidez y visual
- Carga diferida del visor, búsqueda diferida sin cambiar filtros ni paciente, cierre antes de pintar al cambiar contexto.
- Formularios cancelan envío nativo aun al duplicar acción.
- Foco modal contenido, cabecera de documento adaptable, texto largo, scroll interno y alturas estables, respeta movimiento reducido. Sin animación de grandes contenedores.
- No se cambia la paleta, tipografía de marca ni navegación.

## Puerta de piloto
Verificar suites, reglas en emulador, permisos y revocación en dos sesiones reales autorizadas, entregabilidad Firebase y latencia medible. No habilitar registro público hasta superar estas comprobaciones.
