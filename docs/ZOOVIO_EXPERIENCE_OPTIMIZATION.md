# Zoovio Experience Optimization

## Arranque estable
Reintento automático único por pestaña ante fallos transitorios de transporte del módulo inicial o App. El marcador no incluye datos personales ni clínicos, no se persiste fuera de la sesión y se elimina al completar App. No hay reintentos automáticos sin conexión, con almacenamiento de sesión bloqueado, ante excepciones lógicas o después de iniciar una sesión. Se mantienen la revalidación de HTML y recursos ausentes como 404 de Assurance. Pruebas de bloqueo persistente, fallo transitorio de entrada y App, recargas consecutivas, espera lenta y fallo de render.

## Rendimiento
Generación de PDF bajo demanda en historial, pasaporte y resumen sanitario. Verificar reducción real del grafo inicial con el presupuesto de bundle; el PDF sigue disponible y no se cambia su contenido. El código espera la descarga del módulo antes de exportar y verifica que la identidad autenticada no haya cambiado.

## Continuidad tutor-clínica
Preparación de consulta con bloqueo síncrono del envío y del cierre durante una escritura, notas conservadas en memoria, destino preseleccionado por cita y una identidad estable de solicitud por cuenta, mascota, destino y preparación. Reintentar el mismo envío no crea otra ficha; confirmar por lectura del servidor cuando la escritura es incierta. Diferenciar la confirmación de la ficha de la entrega auxiliar por chat. No hay cola de fichas compartidas ni envío automático tras reconexión. No se amplían los permisos ni se modifica Firestore Rules. Pruebas unitarias y emulador móvil con corte de red, recuperación, doble clic y reapertura.

Se requiere la suite integral de seguridad, build, E2E y emulador antes de fusión; la disponibilidad de la infraestructura externa no se garantiza con cambios de aplicación.
