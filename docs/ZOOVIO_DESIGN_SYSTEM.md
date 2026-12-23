# Zoovio Design System v1.0

## Purpose
One consistent web experience across Zoovio Pet, Health, Connect, Vet, PetBot IA and Admin. No additional module, network provider, billing or access model. Preserve the institutional Fredoka wordmark and teal/violet identity.

## Foundations
- Shared presentation entry point: src/premium-ui.css, loaded after legacy index.css. Use existing semantic surface tokens (--bg-page, --bg-card, --bg-subtle, --bg-hero), text, border, focus and accent tokens; never encode clinical status with a color alone.
- Brand palette: #006E65 teal, #39205D violet, #00A99A turquoise, #F5F7F8 light surface, #172C31 primary text. Dark mode overrides semantic values, not individual records.
- Spacing scale: 4, 8, 12, 16, 24, 32px; controls radius 12px, panels 18px. Use system font for information and Fredoka for the wordmark/hero identity.
- Use existing pp-btn (primary), pp-btn alt (secondary), pp-label/pp-input/pp-select, card, status chips, and accessible modal hook. Clear active states, labels, focus, and keyboard support; respect reduced motion.
- zds-* components: personalized dashboard, health facts, grouped search, day/week/month calendar, notification filters, document dialog, patient context, clinical steps and review, PetBot dock.
- On small screens, calendar and cards adapt to narrow columns; the clinical context becomes nonsticky and the chatbot remains an overlay. No horizontal overflow.

## Behavior and safety
- Personalization stores only layout preferences per account/device; safety-critical summaries and extravío warnings remain visible. No clinical data is added to UI preferences.
- Search is local to already-authorized data; clinical results draw only from the clinic directory and existing appointment scope. It never searches the entire database. Clinical documents remain subject to existing access rules.
- Calendar displays stored events; it does not generate new medication administration schedules or clinical recommendations. Notification filters never mark alerts as read or alter source records.
- Document preview accepts safe raster images/PDF, with a sandboxed PDF viewer; unsupported files retain the original authorized download path. Never bypass Storage or signed-URL authorization.
- Consultation templates initialize only structure/title, never diagnosis or therapy. Review and explicit confirmation precede final publication; the existing permission and duplicate checks remain. Local draft status reports storage failures. A patient-specific component key prevents accidental cross-patient reuse.
- PetBot presentation changes only layout; no additional API calls or quota changes.

## Quality gate
Typecheck, security rules lint, unit and negative authorization tests, emulator suite, production build, Playwright desktop/mobile; isolated pilot data only for UI verification. Maintain plan Free and disabled production auto-deploy. 

## v1.1 · Madurez y calidad de producto

- La bienvenida usa Fredoka, igual que la marca. El resumen del propietario ofrece una vista diaria con citas registradas, alertas prioritarias y acceso al calendario en una acción.
- El flujo clínico protege la recuperación del borrador local antes de permitir una nueva edición; no interpreta alergias vacías como ausencia de alergias. La validación del título dirige al paso pertinente.
- PetBot conserva las preguntas fallidas, permite recuperarlas y enlaza a tareas existentes sin IA. Después de 429 espera 60 segundos en el cliente, sin reenviar automáticamente ni prometer disponibilidad.
- La consola administrativa se carga bajo demanda. No se agregan módulos, servicios de pago, permisos ni escrituras de telemetría.

### Criterios de aceptación para piloto (metas, no resultados medidos)

| Tarea | Meta | Medición |
|---|---|---|
| Abrir calendario desde inicio | 1 acción | E2E desktop/móvil |
| Encontrar próxima cita | 90% de participantes sin ayuda | Prueba observada con tutores |
| Retomar consulta interrumpida | Sin pérdida ni cruce de borrador | Prueba con pacientes sintéticos y permisos |
| Registrar consulta | 90% de profesionales sin ayuda; comparar tiempo con línea base | Piloto supervisado, sin datos identificables en informe |
| Recuperar pregunta fallida | Sin reintento automático; texto recuperable | Interceptar 429 en entorno de prueba |
| Carga inicial | Medir antes/después en mismo dispositivo y red | LCP, INP, tamaño de JavaScript inicial |

Registrar éxito, tiempo, acciones, errores y necesidad de ayuda por tarea; no recolectar texto clínico como métrica. Las metas de usuario requieren observación real, no pueden declararse aprobadas por compilación.

## v1.2 · Bienvenida y consistencia visual previa al piloto

- Conservar estructura, contenidos y fuentes de acceso. El título Fredoka se adapta al ancho real de su columna; a resoluciones habituales se mantiene en una línea y a tamaños excepcionalmente pequeños se permite el salto para accesibilidad.
- Jerarquía de acceso: cabecera neutra, marca corporativa, bloque de presentación sin cajas redundantes, tarjeta de autenticación con campos y selección de rol diferenciados, proveedores externos discretos, demo en superficie secundaria.
- Mantener contraste claro/oscuro, foco visible, áreas táctiles de 44 px y adaptación a móvil. Ningún cambio de autenticación o registro.
- Revisar densidad de acciones en agenda, etapas clínicas y panel del piloto; mantener textos legibles sin truncamiento. En la siguiente revisión visual con participantes medir: claridad de rol, comprensión de estados vacíos, navegación con teclado, visibilidad de acciones primarias y legibilidad de historiales largos.


## v3.0 · Experience & Interaction — primera iteración

**Principio rector:** Un buen software veterinario no debe exigirle al profesional que aprenda a manejar el sistema durante una consulta. El sistema debe acompañar naturalmente su forma de trabajar.

- Etapas de consulta: al avanzar o retroceder, el encabezado recibe foco y se desplaza a una posición legible sin animación forzada; los datos del formulario se conservan. El guardado comunica su estado. La revisión, permisos y firma existentes siguen siendo obligatorios.
- Preparación de consulta: checklist bajo demanda con progreso visible, acción principal diferenciada y confirmación antes de limpiar notas. No se cambia el destinatario ni el contenido compartido.
- Búsqueda de historial: nombre accesible explícito, contextual a la mascota activa.
- Evaluación próxima: observar tiempo, errores, pérdida de contexto y necesidad de ayuda en consultas reales antes de declarar mejoras de productividad.

## Clinical Flow · Continuidad del paciente

- Desde agenda, triaje y hospitalización, la acción contextual conserva la identidad del paciente; si no está disponible, se dirige al directorio en lugar de sustituir silenciosamente por otro.
- La revisión de consulta permite regresar directamente a la sección que requiere corrección, conservando el borrador y las verificaciones de finalización existentes.
- Registro: inicialización y consentimiento usan transacciones de Firestore para resolver escrituras concurrentes sin reemplazar el perfil ni su fecha de creación. No se altera la política de acceso ni se habilita registro público.


## Adaptive Workspace · Prioridad contextual

- El inicio del tutor organiza las alertas prioritarias, citas y tratamientos registrados de la mascota seleccionada; mensajes globales se identifican como tales. No infiere horarios de medicación ni estados médicos.
- Las alertas de otra mascota seleccionan primero su perfil autorizado antes de navegar; si no está disponible, se abre el calendario sin sustituir su identidad.
- La agenda clínica ofrece Hoy, Pendientes y Todas, con recuentos derivados de citas existentes y fecha local. Pendientes incluye solicitudes, espera, atención y citas anteriores no cerradas; no es un algoritmo de triaje ni altera estados.
- No hay nuevos módulos, escrituras, telemetría ni llamadas a APIs. Las acciones conducen a los flujos existentes.

## Effortless Experience · Acción siguiente sin pasos innecesarios

- La próxima cita se determina por mascota y fecha operativa local, sin descartar citas vigentes por cambio de día UTC. El resumen y la agenda usan el mismo contexto.
- Cuando un filtro de agenda queda vacío, se ofrece una acción directa para revisar pendientes o todas las citas disponibles, sin cambiar automáticamente el filtro ni el estado clínico.
- Las confirmaciones de citas se serializan desde el panel para evitar acciones simultáneas y respuestas ambiguas. Se mantienen validaciones y autorización existentes.
- Validación: selección de citas con datos sintéticos, inmutabilidad, separación de pacientes y navegación de agenda con Playwright. Las métricas de tiempo y facilidad requieren piloto observado.

## Experience Validation · Medición objetiva

- La suite existente registra métricas sintéticas por tarea y proyecto Playwright en líneas `ZOOVIO_UX_METRIC` y adjuntos JSON: acciones explícitas, presupuesto, duración, éxito, errores de página y servidor. Estos datos son exclusivamente de la demo y no se transmiten desde producción.
- Presupuesto máximo: calendario del tutor (1 acción), cambio de mascota manteniendo contexto (1), recuperación de agenda veterinaria desde filtro vacío (1). Verificar destino y ausencia de desbordamiento. Los tiempos incluyen esperas de automatización; no representan tiempo humano ni tienen umbral dependiente de CI.
- Piloto observado: usar la evaluación anónima existente en demo, sin capacitación previa ni telemetría, con tutores y veterinarios voluntarios. Registrar éxito sin ayuda, tiempo y activaciones, sin nombres ni contenido clínico; comparar medianas por tarea/dispositivo con la línea base antes de afirmar reducción. Objetivo: al menos 90% de éxito sin ayuda; no confundir pruebas de scripts con resultados humanos.
