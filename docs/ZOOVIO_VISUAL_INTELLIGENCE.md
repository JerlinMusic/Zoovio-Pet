# Zoovio Visual Intelligence — alcance y garantía

Evolución incremental sobre el mismo proyecto original. No modifica reglas de Firebase,
autenticación, matriz de permisos, datos clínicos, identidad visual ni planes de infraestructura.

| Evolución | Cambio verificable |
| --- | --- |
| Visual Intelligence | Menú contextual por perfil: las rutas compartidas de la clínica llevan a su historia y seguimientos, no al portal propietario. Aviso de mensajes pendientes en Connect cuando corresponde. |
| Navigation Precision | Búsqueda sin tildes y por palabras en cualquier orden, acceso directo y repetible al catálogo también en demo. |
| Form Harmony | Campos opcionales agrupados sin ocultarlos; avisos de éxito/error cerca de la acción y recuperación de errores de confirmar/cancelar citas. |
| Accessible Experience | Despliegue con aria-expanded, aria-controls e inert, navegación por teclado, restauración de foco y respeto a movimiento reducido. |
| Performance Design | Animación CSS breve, sin librerías nuevas; geocodificación sin llamadas anónimas en demo ni repeticiones por render. |
| Experience Audit | Regresiones de navegación, catálogo, movimiento reducido y demo sin consultas reales de geocodificación; ejecución aislada de emuladores, comprobación de tipos y presupuesto del bundle. |

La CI conserva todos los controles de seguridad y calidad, los emuladores aislados y los
permisos de solo lectura. El comando de pruebas usa el cargador tsx directamente en Node. La concurrencia cancela solo ejecuciones obsoletas de una misma referencia para ahorrar minutos sin omitir la comprobación de la versión vigente.
El error histórico de TypeScript en la ruta de catálogo del piloto se corrige sin modificar los permisos. Las citas sintéticas de hoy también usan la fecha local; una regresión fija la hora de Colombia después de la medianoche UTC.

**Criterio de aceptación:** no confundir un build exitoso con una validación completa.
La validación de seguridad exige resultados unitarios y de emuladores; la de estabilidad,
los flujos de navegador y la ejecución completa de Actions. Si GitHub no inicia el runner,
se conserva el fallo visible y se registra como bloqueo de infraestructura; no se omiten
las pruebas ni se activa facturación para ocultarlo.

La auditoría también actualiza el caso de catálogo/sedes: verifica Colombia y Bogotá, Perú y Lima, España y Madrid, las zonas válidas por país y la conservación de las operaciones del catálogo. No cambia la interfaz existente.
